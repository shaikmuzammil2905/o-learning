import { dbAll, dbGet, dbRun } from './db.js';

export interface AccountDeletionOutcome {
  ok: boolean;
  status: number;
  error?: string;
  message?: string;
}

/**
 * Archive payments & enrollments into deleted_accounts and anonymize the user row
 * while keeping historical foreign keys intact.
 */
export async function performSelfAccountDeletion(
  userId: number,
  reason = 'User requested account deletion via profile page'
): Promise<AccountDeletionOutcome> {
  const user = (await dbGet('SELECT * FROM users WHERE id = ?', [userId])) as
    | { id: number; full_name: string; email: string; mobile: string; referral_code: string; role: string }
    | undefined;

  if (!user) {
    return { ok: false, status: 404, error: 'User not found.' };
  }
  if (user.role === 'admin') {
    return { ok: false, status: 400, error: 'Admin accounts cannot be deleted through student portal.' };
  }

  const cleanReason = String(reason || 'User requested account deletion via profile page').slice(0, 500);

  const payments = (await dbAll(
    'SELECT id, order_ref, item_type, item_id, item_title, amount, discount_amount, final_amount, method, status, gateway_txn_id, created_at FROM payments WHERE student_id = ? ORDER BY created_at DESC',
    [userId]
  )) as Array<{ final_amount: number; status: string }>;

  const totalPayments = payments
    .filter((p) => p.status === 'successful')
    .reduce((sum, p) => sum + Number(p.final_amount || 0), 0);

  const enrollmentsCountRow = await dbGet<{ c: number }>(
    'SELECT COUNT(*) as c FROM enrollments WHERE student_id = ?',
    [userId]
  );
  const enrollmentsCount = Number(enrollmentsCountRow?.c || 0);

  await dbRun(
    `INSERT INTO deleted_accounts (
      original_user_id, full_name, email, mobile, referral_code, role,
      total_payments_received, payments_snapshot_json, enrollments_count,
      deletion_reason, deleted_by, deleted_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'user', NOW())`,
    [
      userId,
      user.full_name,
      user.email,
      user.mobile || '',
      user.referral_code || '',
      user.role || 'student',
      totalPayments,
      JSON.stringify(payments),
      enrollmentsCount,
      cleanReason,
    ]
  );

  const timestamp = Date.now();
  const anonymizedEmail = `deleted_${userId}_${timestamp}@deleted.invalid`;
  const anonymizedMobile = `DEL_${userId}_${timestamp}`.slice(0, 20);
  const anonymizedName = `${user.full_name} (Deleted Account)`;

  await dbRun(
    `UPDATE users
     SET full_name = ?,
         email = ?,
         mobile = ?,
         password_hash = 'DELETED_ACCOUNT',
         avatar_url = NULL,
         google_id = NULL,
         is_active = 0,
         deleted_at = NOW(),
         deletion_reason = ?
     WHERE id = ?`,
    [anonymizedName, anonymizedEmail, anonymizedMobile, cleanReason, userId]
  );

  await dbRun('DELETE FROM notifications WHERE user_id = ?', [userId]);
  await dbRun('DELETE FROM email_otps WHERE email = ?', [user.email]);
  await dbRun('DELETE FROM device_tokens WHERE user_id = ?', [userId]).catch(() => {});

  return {
    ok: true,
    status: 200,
    message: 'Your account has been deleted successfully. You will be logged out.',
  };
}
