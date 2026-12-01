import { initializeApp, cert, type App } from 'firebase-admin/app';
import { getMessaging, type Messaging } from 'firebase-admin/messaging';
import path from 'node:path';
import fs from 'node:fs';
import { dbAll, dbRun } from './db.js';

let messagingInstance: Messaging | null = null;

try {
  const serviceAccountPath = path.resolve(process.cwd(), 'server', 'firebase-service-account.json');
  if (fs.existsSync(serviceAccountPath)) {
    const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));
    const app: App = initializeApp({
      credential: cert(serviceAccount),
    });
    messagingInstance = getMessaging(app);
    console.log('[Firebase Admin] Successfully initialized with service account.');
  } else {
    console.warn('[Firebase Admin] firebase-service-account.json not found at', serviceAccountPath);
  }
} catch (error) {
  console.error('[Firebase Admin] Initialization error:', error);
}

export interface PushNotificationPayload {
  title: string;
  body: string;
  data?: Record<string, string>;
}

export interface PushSendResult {
  total: number;
  successCount: number;
  failureCount: number;
}

/**
 * Send push notification to a list of device tokens in chunks of 500 (Firebase Multicast limit).
 * Automatically removes unregistered/invalid tokens from the database.
 */
export async function sendPushToTokens(
  tokens: string[],
  payload: PushNotificationPayload
): Promise<PushSendResult> {
  if (!messagingInstance) {
    console.warn('[Firebase Admin] Push skipped: Firebase Messaging is not initialized.');
    return { total: tokens.length, successCount: 0, failureCount: tokens.length };
  }

  const validTokens = Array.from(new Set(tokens.filter((t) => typeof t === 'string' && t.trim().length > 0)));
  if (validTokens.length === 0) {
    return { total: 0, successCount: 0, failureCount: 0 };
  }

  let totalSuccess = 0;
  let totalFailure = 0;
  const invalidTokensToRemove: string[] = [];

  const chunkSize = 500;
  for (let i = 0; i < validTokens.length; i += chunkSize) {
    const chunk = validTokens.slice(i, i + chunkSize);

    try {
      const response = await messagingInstance.sendEachForMulticast({
        tokens: chunk,
        notification: {
          title: payload.title,
          body: payload.body,
        },
        data: payload.data || {},
        android: {
          priority: 'high',
          notification: {
            channelId: 'default',
            sound: 'default',
            icon: 'ic_launcher',
            color: '#2563eb',
          },
        },
      });

      totalSuccess += response.successCount;
      totalFailure += response.failureCount;

      response.responses.forEach((res: any, idx: number) => {
        if (!res.success && res.error) {
          const errorCode = res.error.code;
          if (
            errorCode === 'messaging/invalid-registration-token' ||
            errorCode === 'messaging/registration-token-not-registered'
          ) {
            invalidTokensToRemove.push(chunk[idx]);
          }
        }
      });
    } catch (chunkError) {
      console.error('[Firebase Admin] Multicast batch error:', chunkError);
      totalFailure += chunk.length;
    }
  }

  if (invalidTokensToRemove.length > 0) {
    for (const badToken of invalidTokensToRemove) {
      dbRun('DELETE FROM device_tokens WHERE token = ?', [badToken]).catch(() => { });
    }
    console.log(`[Firebase Admin] Cleaned up ${invalidTokensToRemove.length} inactive tokens.`);
  }

  return {
    total: validTokens.length,
    successCount: totalSuccess,
    failureCount: totalFailure,
  };
}

/**
 * Send push notification to ALL registered devices.
 */
export async function sendBroadcastNotification(
  payload: PushNotificationPayload
): Promise<PushSendResult> {
  try {
    const rows = await dbAll<{ token: string }>('SELECT token FROM device_tokens');
    const tokens = rows.map((r: { token: string }) => r.token);
    return await sendPushToTokens(tokens, payload);
  } catch (err) {
    console.error('[Firebase Admin] sendBroadcastNotification error:', err);
    return { total: 0, successCount: 0, failureCount: 0 };
  }
}
