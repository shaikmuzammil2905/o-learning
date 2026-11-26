# Referral Redemptions & Wallet Usage Implementation Plan

> Saved for later implementation.

## Overview
Enable students to self-request referral reward withdrawals (UPI / Bank Transfer) or apply their earned `users.credits` wallet balance toward purchasing a new course, with full Admin approval & payout tracking.

---

## 1. Backend: Student Redemption Endpoints (`server/routes/student.ts`)
- **`GET /api/student/referrals`**:
  - Also return `walletCredits` (`users.credits`), `pendingWithdrawals` (sum of `Pending` rows in `redemptions`), `availableBalance` (`Math.max(0, walletCredits - pendingWithdrawals)`), and `redemptions` history for the logged-in student.
- **`POST /api/student/redemptions`**:
  - Validate `amount > 0` and `amount <= availableBalance`.
  - Require `method` (`'UPI'` or `'Bank Transfer'`) and at least one payout detail:
    - UPI ID (e.g. `name@upi`), OR
    - Bank Account details (Account Holder Name, Account Number, IFSC Code).
  - Insert into `redemptions` (`user_id`, `amount`, `method`, `account_reference`, `status = 'Pending'`, `notes`).
  - Insert confirmation notification into `notifications`.

## 2. Backend & Frontend: Apply Wallet Credits at Course Checkout (`server/routes/student.ts` & `PaymentModal.tsx`)
- Allow `use_credits: true` in `POST /api/student/checkout` for `item_type === 'course'`.
- Compute `creditsApplied = Math.min(userCredits, finalAmount)` and reduce `final_amount` accordingly.
- Deduct `creditsApplied` from `users.credits` upon `POST /api/student/payments/verify` (or enroll immediately if `final_amount === 0`).
- Add an **"Apply Wallet Credits (₹X available)"** checkbox in `PaymentModal.tsx`.

## 3. Frontend: Student Redeem UI & History (`src/pages/student/ReferralsPage.tsx`)
- Display **Available Wallet Balance (₹)** and **Pending Withdrawals (₹)** summary cards.
- Add **"Redeem / Request Withdrawal"** button (`#FF7A00`) opening a modal to choose **UPI** or **Bank Account**, enter details + amount, and submit.
- Add **"My Redemption Requests"** table showing `Date`, `Amount`, `Method`, `Account Details`, `Status` (`Pending` / `Paid` / `Rejected`), and `Admin Notes`.

## 4. Admin Redemptions (`/admin/redemptions`)
- Student-submitted `Pending` requests appear immediately in `/admin/redemptions`.
- Marking a request as `Paid` / `Approved` automatically deducts `amount` from `users.credits` and sends a success notification to the student.
