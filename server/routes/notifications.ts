import { Router, type Request, type Response } from 'express';
import { dbAll, dbGet, dbRun } from '../db.js';
import { asyncHandler, attachOptionalUser, requireAuth, requireRole } from '../auth.js';
import { sendBroadcastNotification, sendPushToTokens } from '../firebase.js';

const router = Router();

// 1. Register or update device token (Allowed for both logged-in users and guests)
router.post(
  '/register',
  asyncHandler(async (req: Request, res: Response) => {
    attachOptionalUser(req, res, async () => {
      const { token, platform = 'android' } = req.body || {};
      if (!token || typeof token !== 'string' || token.trim().length === 0) {
        res.status(400).json({ error: 'Device token is required' });
        return;
      }

      const cleanToken = token.trim();
      const userId = req.user?.id || null;

      try {
        await dbRun(
          `INSERT INTO device_tokens (user_id, token, platform, updated_at)
           VALUES (?, ?, ?, NOW())
           ON CONFLICT (token) 
           DO UPDATE SET 
             user_id = COALESCE(EXCLUDED.user_id, device_tokens.user_id),
             platform = EXCLUDED.platform,
             updated_at = NOW()`,
          [userId, cleanToken, platform]
        );

        res.json({ success: true, message: 'Device token registered successfully' });
      } catch (err) {
        console.error('[Notification Register Error]', err);
        res.status(500).json({ error: 'Failed to register device token' });
      }
    });
  })
);

// 2. Unregister device token (e.g. on logout or app reset)
router.post(
  '/unregister',
  asyncHandler(async (req: Request, res: Response) => {
    const { token } = req.body || {};
    if (!token || typeof token !== 'string') {
      res.status(400).json({ error: 'Device token is required' });
      return;
    }

    try {
      await dbRun('DELETE FROM device_tokens WHERE token = ?', [token.trim()]);
      res.json({ success: true, message: 'Device token unregistered' });
    } catch (err) {
      console.error('[Notification Unregister Error]', err);
      res.status(500).json({ error: 'Failed to unregister device token' });
    }
  })
);

// 3. Admin: Get Registered Device Stats
router.get(
  '/stats',
  requireAuth,
  requireRole('admin'),
  asyncHandler(async (_req: Request, res: Response) => {
    try {
      const totalRow = (await dbGet('SELECT COUNT(*) as c FROM device_tokens')) as { c: number } | undefined;
      const todayRow = (await dbGet(
        "SELECT COUNT(*) as c FROM device_tokens WHERE updated_at >= NOW() - INTERVAL '24 hours'"
      )) as { c: number } | undefined;

      res.json({
        totalDevices: totalRow?.c || 0,
        activeLast24h: todayRow?.c || 0,
      });
    } catch (err) {
      console.error('[Notification Stats Error]', err);
      res.status(500).json({ error: 'Failed to fetch device stats' });
    }
  })
);

// 4. Admin: Send Broadcast Notification to All Devices
router.post(
  '/broadcast',
  requireAuth,
  requireRole('admin'),
  asyncHandler(async (req: Request, res: Response) => {
    const { title, message, target = 'all', actionUrl } = req.body || {};

    if (!title || typeof title !== 'string' || title.trim().length === 0) {
      res.status(400).json({ error: 'Title is required' });
      return;
    }
    if (!message || typeof message !== 'string' || message.trim().length === 0) {
      res.status(400).json({ error: 'Message body is required' });
      return;
    }

    const cleanTitle = title.trim();
    const cleanMessage = message.trim();
    const adminId = req.user?.id || null;

    try {
      let tokens: string[] = [];
      if (target === 'all' || !target) {
        const rows = await dbAll<{ token: string }>('SELECT token FROM device_tokens');
        tokens = rows.map((r: { token: string }) => r.token);
      } else {
        const rows = await dbAll<{ token: string }>(
          `SELECT dt.token 
           FROM device_tokens dt
           JOIN users u ON dt.user_id = u.id
           WHERE u.role = ?`,
          [target]
        );
        tokens = rows.map((r: { token: string }) => r.token);
      }

      const result = await sendPushToTokens(tokens, {
        title: cleanTitle,
        body: cleanMessage,
        data: actionUrl ? { url: actionUrl } : {},
      });

      await dbRun(
        `INSERT INTO broadcast_notifications 
         (title, message, target, sent_by, devices_count, success_count, failure_count, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, NOW())`,
        [
          cleanTitle,
          cleanMessage,
          target,
          adminId,
          result.total,
          result.successCount,
          result.failureCount,
        ]
      );

      res.json({
        success: true,
        message: `Notification broadcasted to ${result.successCount} of ${result.total} devices.`,
        devicesCount: result.total,
        successCount: result.successCount,
        failureCount: result.failureCount,
      });
    } catch (err) {
      console.error('[Notification Broadcast Error]', err);
      res.status(500).json({ error: 'Failed to send broadcast notification' });
    }
  })
);

// 5. Admin: Get Broadcast History
router.get(
  '/history',
  requireAuth,
  requireRole('admin'),
  asyncHandler(async (_req: Request, res: Response) => {
    try {
      const history = await dbAll(
        `SELECT bn.*, u.full_name as sent_by_name
         FROM broadcast_notifications bn
         LEFT JOIN users u ON bn.sent_by = u.id
         ORDER BY bn.created_at DESC
         LIMIT 50`
      );
      res.json(history);
    } catch (err) {
      console.error('[Notification History Error]', err);
      res.status(500).json({ error: 'Failed to fetch notification history' });
    }
  })
);

export default router;
