# FENIX PREMIUM STORE — Setup, Architecture & Deployment Guide

## 1. Shared Firebase Architecture
Both the **Web Admin Dashboard** and the **Python Telegram Bot** read and write to the exact same Firestore database:

- **Project ID**: `gen-lang-client-0131846143`
- **Firestore Database ID**: `ai-studio-5891ed89-d00a-4e75-8bdc-e9920b31a161`
- **Storage Bucket**: `gen-lang-client-0131846143.firebasestorage.app`

### Core Collections
| Collection | Purpose | Access |
|---|---|---|
| `/admins/{uid}` | RBAC administrators (`super_admin`, `manager`, `support`) | Owner & Admins |
| `/products/{productId}` | Subscription catalog, INR pricing, duration, images | Signed-in read, Manager+ write |
| `/vouchers/{voucherId}` | Authorized digital voucher codes | Manager+ only |
| `/customers/{customerId}` | Telegram/web customer profiles (PII isolated) | Owner & Support+ |
| `/orders/{orderId}` | Orders, UTR payment references, verification state | Owner & Support+ |
| `/transactions/{txId}` | Immutable payment verification ledger | Support+ read, Manager+ create |
| `/supportTickets/{ticketId}` | Customer support & Contact Admin inquiries | Owner & Support+ |
| `/announcements/{announcementId}` | Broadcasts & direct Telegram messages | Support+ |
| `/settings/store` | Processing SLA, maintenance mode, UPI ID, welcome copy | Signed-in read, Manager+ update |
| `/auditLogs/{logId}` | Append-only admin activity logs | Support+ read/create |

---

## 2. Telegram Bot Setup (@BotFather)
1. Open Telegram and message `@BotFather`.
2. Send `/newbot`, choose a display name (`FENIX PREMIUM STORE`), and set a unique username ending in `bot`.
3. Copy the bot token into `bot/.env` as `TELEGRAM_BOT_TOKEN` (never commit `.env`).
4. Message `@userinfobot` to retrieve your numeric Telegram user ID and set `ADMIN_TELEGRAM_CHAT_ID`.
5. In Firebase Console -> Project Settings -> Service Accounts, generate a private key JSON for your own self-hosted bot process and save it locally as `bot/service-account.json` (git-ignored).

### Run Locally
```bash
cd bot
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Edit .env with your token & admin chat ID
python bot.py
```

---

## 3. Admin Dashboard Setup
1. Sign in with Google using the configured owner email (`shrijalfool6@gmail.com`).
2. On first sign-in, click **Load Starter Catalog** in the Overview or Products page to populate sample premium plans and store defaults.
3. Configure your real **UPI ID**, **Payee Name**, **Processing Time (minutes)**, **Support Handle**, and **Welcome Message** in **Settings**.
4. Add team administrators under **Team & RBAC** (`super_admin`, `manager`, or `support`).
5. Optional: Set `TELEGRAM_BOT_TOKEN` and `ADMIN_TELEGRAM_CHAT_ID` in server secrets so the dashboard can push instant Telegram notifications directly without waiting for the bot watcher.

---

## 4. Deployment Options
### Python Telegram Bot
- **Docker**: `docker build -t fenix-bot ./bot && docker run -d --env-file ./bot/.env --name fenix-bot fenix-bot`
- **Railway / Render / Fly.io**: Deploy the `/bot` directory as a background worker and paste environment variables in the platform dashboard.

### Web Admin Dashboard & Express API
- Build: `npm run build`
- Start: `node server.ts`
- Ensure `TELEGRAM_BOT_TOKEN` and `ADMIN_TELEGRAM_CHAT_ID` are set as server-only environment variables.

---

## 5. Security Checklist
- Never commit `TELEGRAM_BOT_TOKEN`, `service-account.json`, or `.env`.
- Customers cannot set `paymentStatus: "verified"` or `status: "completed"` — only verified admins can confirm payments after checking funds.
- Voucher inventory (`/vouchers`) is blocked from non-admin access by Firestore Security Rules.
- Audit logs (`/auditLogs`) and transactions (`/transactions`) are append-only and immutable.
- Every Express API route is rate-limited; Telegram notification routes require a verified Firebase ID token.
- Review and harden `firestore.rules` before launching broadly to production.

---

## 6. Testing Checklist
1. Open the **Bot Preview** tab inside the Admin Dashboard or run `bot.py` locally.
2. Select a product -> tap **Generate Order** -> verify invalid/disposable emails are rejected.
3. Submit a valid email -> verify a unique `FNX-YYYY-XXXX` order appears live in **Orders**.
4. Submit a test UPI UTR -> verify payment status changes to **Awaiting Verification** (never Paid).
5. In **Orders**, verify payment -> assign an authorized voucher code -> complete the order -> confirm the transaction ledger and immutable audit log record the change.
6. Test **Maintenance Mode** in Settings and verify new order generation pauses cleanly.
