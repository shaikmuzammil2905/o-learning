import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pipeline } from 'node:stream/promises';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const execFileAsync = promisify(execFile);

const AWS_REGION = process.env.AWS_REGION || 'ap-southeast-2';
const AWS_S3_BUCKET = process.env.AWS_S3_BUCKET || 'o-learning-platform-media-2026';

let cachedClient: S3Client | null = null;

export function isS3Configured(): boolean {
  return Boolean(
    process.env.AWS_ACCESS_KEY_ID &&
      process.env.AWS_SECRET_ACCESS_KEY &&
      AWS_S3_BUCKET &&
      AWS_REGION
  );
}

function getS3Client(): S3Client {
  if (!isS3Configured()) {
    throw new Error('AWS S3 credentials are not configured on the server.');
  }
  if (!cachedClient) {
    cachedClient = new S3Client({
      region: AWS_REGION,
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
      },
    });
  }
  return cachedClient;
}

function buildObjectKey(filename: string, folder = 'uploads'): string {
  const cleanFolder = folder.replace(/^\/+|\/+$/g, '').replace(/[^a-zA-Z0-9/_-]/g, '_') || 'uploads';
  const cleanName = filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80) || 'file';
  return `${cleanFolder}/${Date.now()}-${cleanName}`;
}

export function getS3PublicUrl(key: string): string {
  return `https://${AWS_S3_BUCKET}.s3.${AWS_REGION}.amazonaws.com/${key}`;
}

/** Upload a Buffer directly to AWS S3 and return its public URL. */
export async function uploadBufferToS3(params: {
  buffer: Buffer;
  filename: string;
  contentType: string;
  folder?: string;
}): Promise<{ url: string; key: string; bucket: string }> {
  const s3 = getS3Client();
  const key = buildObjectKey(params.filename, params.folder);

  await s3.send(
    new PutObjectCommand({
      Bucket: AWS_S3_BUCKET,
      Key: key,
      Body: params.buffer,
      ContentType: params.contentType || 'application/octet-stream',
    })
  );

  return {
    url: getS3PublicUrl(key),
    key,
    bucket: AWS_S3_BUCKET,
  };
}

/** Generate a short-lived presigned PUT URL for direct browser-to-S3 uploads. */
export async function createS3PresignedUpload(params: {
  filename: string;
  contentType: string;
  folder?: string;
}): Promise<{ uploadUrl: string; publicUrl: string; key: string; bucket: string }> {
  const s3 = getS3Client();
  const key = buildObjectKey(params.filename, params.folder);

  const command = new PutObjectCommand({
    Bucket: AWS_S3_BUCKET,
    Key: key,
    ContentType: params.contentType || 'application/octet-stream',
  });

  const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 300 });

  return {
    uploadUrl,
    publicUrl: getS3PublicUrl(key),
    key,
    bucket: AWS_S3_BUCKET,
  };
}

export function formatVideoDurationText(totalSeconds: number): string {
  const safe = Math.max(1, Math.round(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function isFaststartMp4(filePath: string): boolean {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(128);
    const bytesRead = fs.readSync(fd, buf, 0, 128, 0);
    let pos = 0;
    while (pos + 8 <= bytesRead) {
      let size = buf.readUInt32BE(pos);
      const box = buf.slice(pos + 4, pos + 8).toString('ascii');
      if (size === 1 && pos + 16 <= bytesRead) {
        size = Number(buf.readBigUInt64BE(pos + 8));
      }
      if (box === 'moov') return true;
      if (box === 'mdat') return false;
      if (size < 8) break;
      pos += size;
    }
    return false;
  } finally {
    fs.closeSync(fd);
  }
}

export function extractS3KeyFromUrl(s3Url: string): string | null {
  try {
    const parsed = new URL(s3Url);
    const allowedHosts = new Set([
      `${AWS_S3_BUCKET}.s3.${AWS_REGION}.amazonaws.com`,
      `${AWS_S3_BUCKET}.s3.amazonaws.com`,
    ]);
    if (!allowedHosts.has(parsed.hostname)) return null;
    const key = decodeURIComponent(parsed.pathname.replace(/^\/+/, ''));
    return key.startsWith('o-learning/') ? key : null;
  } catch {
    return null;
  }
}

export interface OptimizeVideoResult {
  url: string;
  optimized: boolean;
  action: 'skipped' | 'faststart' | 'transcoded' | 'unavailable';
  durationSeconds?: number;
  durationText?: string;
  durationMinutes?: number;
  sizeBytes?: number;
}

/**
 * Ensures an uploaded MP4/video in S3 has its `moov` atom at the beginning (`+faststart`)
 * and uses web-streamable H.264/AAC encoding <= 2.5 Mbps so browsers start playback immediately.
 */
export async function optimizeS3VideoForStreaming(s3Url: string): Promise<OptimizeVideoResult> {
  if (!isS3Configured()) {
    return { url: s3Url, optimized: false, action: 'unavailable' };
  }
  const key = extractS3KeyFromUrl(s3Url);
  if (!key) {
    return { url: s3Url, optimized: false, action: 'skipped' };
  }

  // Prefer workspace temp directory over small tmpfs /tmp on EC2 so large videos never fill /tmp
  const tmpDir = process.env.VIDEO_TMP_DIR || path.resolve(process.cwd(), '.tmp-video');
  fs.mkdirSync(tmpDir, { recursive: true });
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const inFile = path.join(tmpDir, `${id}-in.mp4`);
  const outFile = path.join(tmpDir, `${id}-out.mp4`);

  const s3 = getS3Client();
  try {
    const obj = await s3.send(new GetObjectCommand({ Bucket: AWS_S3_BUCKET, Key: key }));
    if (!obj.Body) {
      return { url: s3Url, optimized: false, action: 'skipped' };
    }
    await pipeline(obj.Body as NodeJS.ReadableStream, fs.createWriteStream(inFile));

    let probeRaw = '';
    try {
      const { stdout } = await execFileAsync('ffprobe', [
        '-v',
        'quiet',
        '-print_format',
        'json',
        '-show_format',
        '-show_streams',
        inFile,
      ]);
      probeRaw = stdout;
    } catch {
      return { url: s3Url, optimized: false, action: 'unavailable' };
    }

    const probe = JSON.parse(probeRaw || '{}');
    const streams = Array.isArray(probe.streams) ? probe.streams : [];
    const vStream = streams.find((s: any) => s.codec_type === 'video');
    const aStream = streams.find((s: any) => s.codec_type === 'audio');
    const durationSeconds = Number(probe.format?.duration) || 0;
    const overallBitrate = Number(probe.format?.bit_rate) || 0;
    const durationText = durationSeconds > 0 ? formatVideoDurationText(durationSeconds) : undefined;
    const durationMinutes = durationSeconds > 0 ? Math.max(1, Math.round(durationSeconds / 60)) : undefined;

    const needsTranscode =
      !vStream ||
      vStream.codec_name !== 'h264' ||
      vStream.pix_fmt !== 'yuv420p' ||
      (aStream && aStream.codec_name !== 'aac') ||
      overallBitrate > 2_500_000;

    const alreadyFaststart = isFaststartMp4(inFile);
    let action: 'skipped' | 'faststart' | 'transcoded' = 'skipped';

    if (needsTranscode) {
      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-i',
          inFile,
          '-vf',
          "scale='min(1280,iw)':-2",
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-profile:v',
          'high',
          '-level',
          '4.1',
          '-pix_fmt',
          'yuv420p',
          '-crf',
          '23',
          '-maxrate',
          '1600k',
          '-bufsize',
          '3200k',
          '-c:a',
          'aac',
          '-b:a',
          '128k',
          '-movflags',
          '+faststart',
          outFile,
        ],
        { maxBuffer: 1024 * 1024 * 10 }
      );
      action = 'transcoded';
    } else if (!alreadyFaststart) {
      await execFileAsync(
        'ffmpeg',
        ['-y', '-i', inFile, '-c', 'copy', '-movflags', '+faststart', outFile],
        { maxBuffer: 1024 * 1024 * 10 }
      );
      action = 'faststart';
    }

    if (action === 'skipped' || !fs.existsSync(outFile)) {
      return {
        url: s3Url,
        optimized: false,
        action: 'skipped',
        durationSeconds,
        durationText,
        durationMinutes,
        sizeBytes: fs.statSync(inFile).size,
      };
    }

    const outSize = fs.statSync(outFile).size;
    await s3.send(
      new PutObjectCommand({
        Bucket: AWS_S3_BUCKET,
        Key: key,
        Body: fs.createReadStream(outFile),
        ContentType: 'video/mp4',
        CacheControl: 'public, max-age=31536000',
      })
    );

    return {
      url: s3Url,
      optimized: true,
      action,
      durationSeconds,
      durationText,
      durationMinutes,
      sizeBytes: outSize,
    };
  } finally {
    if (fs.existsSync(inFile)) fs.unlinkSync(inFile);
    if (fs.existsSync(outFile)) fs.unlinkSync(outFile);
  }
}
