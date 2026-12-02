import { api } from './api';

const DEFAULT_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml'];
const MAX_SERVER_FALLBACK_BYTES = 15 * 1024 * 1024; // 15 MB

export interface UploadResult {
  url: string;
  provider: 's3' | 'local';
}

export interface UploadOptions {
  allowedTypes?: string[];
  maxSizeBytes?: number;
  onProgress?: (percent: number) => void;
}

const EXTENSION_MIME_FALLBACK: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  avi: 'video/x-msvideo',
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

function resolveFileMime(file: File): string {
  if (file.type) return file.type;
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  return EXTENSION_MIME_FALLBACK[ext] || 'application/octet-stream';
}

function putFileWithProgress(
  uploadUrl: string,
  file: File,
  contentType: string,
  onProgress?: (percent: number) => void
): Promise<boolean> {
  if (!onProgress || typeof XMLHttpRequest === 'undefined') {
    return fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': contentType },
      body: file,
    }).then((r) => r.ok);
  }
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    xhr.setRequestHeader('Content-Type', contentType);
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve(true);
      } else {
        resolve(false);
      }
    };
    xhr.onerror = () => resolve(false);
    xhr.send(file);
  });
}

/**
 * Upload an image, PDF, or video to AWS S3.
 * Uses a presigned S3 PUT URL first (supports large files without server payload limits),
 * and falls back to same-origin `/api/admin/upload-s3` if direct S3 PUT is blocked by CORS.
 */
export async function uploadMediaToS3(
  file: File,
  folder = 'o-learning',
  options: UploadOptions = {}
): Promise<UploadResult> {
  const { allowedTypes = DEFAULT_IMAGE_TYPES, maxSizeBytes = 5 * 1024 * 1024, onProgress } = options;
  const contentType = resolveFileMime(file);

  if (allowedTypes.length > 0 && !allowedTypes.includes(contentType)) {
    throw new Error(`Unsupported file type (${file.type || contentType || 'unknown'}).`);
  }
  if (file.size > maxSizeBytes) {
    const maxMb = Math.round(maxSizeBytes / (1024 * 1024));
    throw new Error(`File size must be ${maxMb} MB or less.`);
  }

  // 1. Try direct browser-to-S3 upload using a presigned URL from our EC2/Express backend
  try {
    const presign = await api<{
      configured: boolean;
      uploadUrl?: string;
      publicUrl?: string;
    }>('/api/admin/s3-presign', {
      method: 'POST',
      body: JSON.stringify({
        filename: file.name,
        contentType,
        folder,
      }),
    });

    if (presign.configured && presign.uploadUrl && presign.publicUrl) {
      const ok = await putFileWithProgress(presign.uploadUrl, file, contentType, onProgress);
      if (ok) {
        return { url: presign.publicUrl, provider: 's3' };
      }
    }
  } catch {
    // Fall through to server-side S3 upload
  }

  // 2. Fallback: upload via same-origin Express backend -> S3 (no browser CORS needed)
  if (file.size > MAX_SERVER_FALLBACK_BYTES) {
    throw new Error('Large file upload to S3 failed. Please ensure S3 bucket CORS allows PUT from this domain.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });

  const res = await api<{ url: string; provider?: 's3' | 'local' }>('/api/admin/upload-s3', {
    method: 'POST',
    body: JSON.stringify({
      filename: file.name,
      contentType,
      folder,
      dataUrl,
    }),
  });

  return {
    url: res.url,
    provider: res.provider || 's3',
  };
}
