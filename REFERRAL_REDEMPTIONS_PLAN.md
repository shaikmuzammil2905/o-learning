# Referral Redemptions & Checkout Credit Plan

## Overview
Enable students to use their earned referral reward balance (`users.credits`) in two safe, Razorpay-compliant ways — **without** displaying a Wallet box or collecting bank account / UPI details on the website:

1. **Apply Referral Credit at Course Checkout**: Students can apply their available reward balance as a discount when purchasing a new course.
2. **Redeem via Admin (Offline / WhatsApp)**: Students click **Redeem** on their Refer & Earn page to submit a request; Admin contacts them via Phone/WhatsApp, settles the payout offline, and marks the request as **Redemption Done** (with confirmation).

---

## 1. Database (`server/db.ts`)
- Add `credits_used DOUBLE PRECISION NOT NULL DEFAULT 0` column to `payments` via `safeAddCol` to track referral credits applied during checkout.

## 2. Backend: Student Endpoints (`server/routes/student.ts`)
- **`GET /api/student/referrals`**:
  - Returns `availableBalance` (`users.credits - pendingRedemptions`), `pendingRedemptions`, and `redemptions` history for the logged-in student.
- **`POST /api/student/redemptions`**:
  - Validates `amount > 0` and `amount <= availableBalance`.
  - Does not collect UPI/bank details on the site; records `method = 'Offline / WhatsApp'` and `account_reference = student mobile/email`, `status = 'Pending'`.
  - Sends a confirmation notification to the student.
- **`POST /api/student/checkout` & `POST /api/student/payments/:paymentId/verify`**:
  - Supports `use_credits: true` for `item_type === 'course'`.
  - Computes `creditsApplied = Math.min(availableBalance, coursePrice)`, reduces `final_amount`, stores `credits_used`, and deducts `credits_used` from `users.credits` upon verification (or enrolls immediately if `final_amount === 0`).

## 3. Backend: Admin Endpoints (`server/routes/admin.ts`)
- **`GET /api/admin/redemptions`**:
  - Joins `u.mobile as user_mobile` alongside `user_name`, `user_email`, and `user_credits`.
- **`PATCH /api/admin/redemptions/:id`**:
  - Supports marking requests as `Paid` (displayed as **Redemption Done**), deducting `amount` from `users.credits` once and sending a `"Redemption Done!"` notification to the student.

## 4. Frontend UI
- **`src/pages/student/ReferralsPage.tsx`**:
  - Displays **Available Reward Balance** and **Redeem Reward** button/modal (no bank/UPI form, no Wallet card) plus **My Redemption Requests** status table (`Pending`, `Redemption Done`, `Rejected`).
- **`src/components/PaymentModal.tsx`**:
  - Shows **Apply Referral Credit (₹X available)** checkbox on course checkout when `availableBalance > 0`.
- **`src/pages/admin/AdminPortal.tsx` (`/admin/redemptions`)**:
  - Displays student Name, Email, **Mobile Number + direct WhatsApp chat button**, Amount + current balance, Status (**Redemption Done** for `Paid`), and **Mark Redemption Done** / **Reject** buttons with confirmation dialogs.
