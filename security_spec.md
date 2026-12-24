# Security Specification & Payload Invariants — FENIX PREMIUM STORE

## 1. Core Data Invariants
1. **Admin RBAC Authority**: Only a verified bootstrapped owner (`shrijalfool6@gmail.com` with `email_verified == true`) or an active document in `/admins/{request.auth.uid}` can access admin collections (`vouchers`, `transactions`, `auditLogs`, `announcements`).
2. **Role Escalation Prevention**: Only `super_admin` can create, update, or deactivate administrator documents in `/admins/{uid}`. Support and Manager accounts cannot self-promote.
3. **Unpaid-by-Default Order Integrity**: Customer-created orders MUST start with `status == 'pending'`, `paymentStatus == 'unpaid'`, `deliveredCode == ''`, and `assignedVoucherId == ''`. No client may mark an order `verified`, `approved`, or `completed`.
4. **PII Isolation**: `/customers/{customerId}`, `/orders/{orderId}`, and `/supportTickets/{ticketId}` expose email/contact details strictly to the owning user (`ownerUid == request.auth.uid`) or authorized admins.
5. **Voucher Confidentiality**: `/vouchers/{voucherId}` is strictly denied to all non-admin reads and writes.
6. **Append-Only Audit Logs**: `/auditLogs/{logId}` permits admin `create` and `read` only; `update` and `delete` are unconditionally denied.
7. **Server Timestamps & Immutable Ownership**: `createdAt == request.time` on creation; `updatedAt == request.time` on updates; `ownerUid` and `createdAt` remain immutable after creation.
8. **Strict Key Allowlists & Size Bounds**: Every write validates required/allowed keys (`hasAll` + `hasOnly`), document ID regex (`^[a-zA-Z0-9_\-]+$`), string length caps, numeric ranges, and bounded arrays (`features.size() <= 8`).

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Self-Admin Promotion**: Non-admin attempts `create /admins/{uid}` with `{ role: "super_admin", active: true }`. -> Expected: `PERMISSION_DENIED`.
2. **Unverified Admin Email Spoof**: Caller with matching owner email and `email_verified: false` reads `/vouchers`. -> Expected: `PERMISSION_DENIED`.
3. **Order Paid Forgery**: Customer creates order with `paymentStatus: "verified"` and `status: "completed"`. -> Expected: `PERMISSION_DENIED`.
4. **Voucher Scraping**: Non-admin executes `list /vouchers`. -> Expected: `PERMISSION_DENIED`.
5. **Shadow Field Injection**: Customer creates order with extra ghost field `isFreeOverride: true`. -> Expected: `PERMISSION_DENIED`.
6. **PII Cross-Read**: Customer A calls `get /customers/{customerB}`. -> Expected: `PERMISSION_DENIED`.
7. **ID Poisoning**: Client writes `/products/` with a 1500-char ID or invalid characters (`../hack`). -> Expected: `PERMISSION_DENIED`.
8. **Audit Log Tampering**: Even a `super_admin` attempts `update` or `delete` on `/auditLogs/{logId}`. -> Expected: `PERMISSION_DENIED`.
9. **Owner Reassignment**: Customer updates order trying to change `ownerUid` to another UID. -> Expected: `PERMISSION_DENIED`.
10. **Negative Product Price**: Manager creates product with `priceInr: -500`. -> Expected: `PERMISSION_DENIED`.
11. **Terminal State Bypass**: Customer tries to update an order after `status == 'completed'`. -> Expected: `PERMISSION_DENIED`.
12. **Timestamp Forgery**: Client creates order with a forged past timestamp `createdAt` instead of `request.time`. -> Expected: `PERMISSION_DENIED`.
