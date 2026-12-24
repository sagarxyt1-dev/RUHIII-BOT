import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import QRCode from 'qrcode';
import { z } from 'zod';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Load public Firebase web config for ID token verification (no secrets)
const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
let firebaseApiKey = '';
if (fs.existsSync(firebaseConfigPath)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8'));
    firebaseApiKey = typeof parsed.apiKey === 'string' ? parsed.apiKey : '';
  } catch {
    firebaseApiKey = '';
  }
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '256kb' }));

// Baseline security headers (avoid X-Frame-Options for AI Studio iframe embedding)
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Simple sliding-window in-memory rate limiter
interface RateBucket {
  count: number;
  resetAt: number;
}

function createRateLimiter(maxRequests: number, windowMs: number) {
  const buckets = new Map<string, RateBucket>();

  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const current = buckets.get(key);

    if (!current || now >= current.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      if (buckets.size > 5000) {
        for (const [k, v] of buckets.entries()) {
          if (now >= v.resetAt) buckets.delete(k);
        }
      }
      return next();
    }

    if (current.count >= maxRequests) {
      res.status(429).json({
        error: 'Too many requests. Please wait a moment and try again.',
      });
      return;
    }

    current.count += 1;
    next();
  };
}

const apiLimiter = createRateLimiter(90, 60_000);
const notifyLimiter = createRateLimiter(20, 60_000);

interface VerifiedCaller {
  uid: string;
  email: string;
  emailVerified: boolean;
}

async function requireFirebaseAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || !firebaseApiKey) {
    res.status(401).json({ error: 'Authentication unavailable.' });
    return;
  }

  try {
    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );

    if (!verifyRes.ok) {
      res.status(401).json({ error: 'Invalid or expired session token.' });
      return;
    }

    const payload = (await verifyRes.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = payload.users?.[0];
    if (!user?.localId || !user.email || user.emailVerified !== true) {
      res.status(403).json({ error: 'Verified account required.' });
      return;
    }

    (req as Request & { caller?: VerifiedCaller }).caller = {
      uid: user.localId,
      email: user.email,
      emailVerified: true,
    };
    next();
  } catch {
    res.status(502).json({ error: 'Unable to verify session right now.' });
  }
}

// Validation schemas
const qrSchema = z.object({
  upiId: z
    .string()
    .trim()
    .min(5)
    .max(100)
    .regex(/^[a-zA-Z0-9._\-]+@[a-zA-Z0-9.\-]+$/, 'Invalid UPI ID format'),
  payeeName: z.string().trim().min(2).max(80),
  amountInr: z.number().finite().positive().max(1_000_000),
  orderCode: z
    .string()
    .trim()
    .min(4)
    .max(32)
    .regex(/^[A-Z0-9\-]+$/),
});

const notifySchema = z.object({
  chatId: z.string().trim().min(1).max(40).regex(/^-?\d+$/),
  message: z.string().trim().min(1).max(3500),
});

const broadcastSchema = z.object({
  chatIds: z.array(z.string().trim().regex(/^-?\d+$/)).min(1).max(200),
  title: z.string().trim().min(2).max(120),
  message: z.string().trim().min(2).max(2500),
});

const emailSchema = z.object({
  email: z.string().trim().email().max(254),
});

const DISPOSABLE_DOMAINS = new Set([
  'mailinator.com',
  'tempmail.com',
  'guerrillamail.com',
  '10minutemail.com',
  'yopmail.com',
]);

// Allowlisted bot & documentation files served to the Admin Dashboard
const EXPORTABLE_FILES: Record<string, string> = {
  'bot/bot.py': 'bot/bot.py',
  'bot/config.py': 'bot/config.py',
  'bot/firebase_service.py': 'bot/firebase_service.py',
  'bot/handlers.py': 'bot/handlers.py',
  'bot/keyboards.py': 'bot/keyboards.py',
  'bot/payments.py': 'bot/payments.py',
  'bot/requirements.txt': 'bot/requirements.txt',
  'bot/.env.example': 'bot/.env.example',
  'bot/Dockerfile': 'bot/Dockerfile',
  'docs/SETUP_AND_DEPLOYMENT.md': 'docs/SETUP_AND_DEPLOYMENT.md',
  'firestore.rules': 'firestore.rules',
  'firebase-blueprint.json': 'firebase-blueprint.json',
};

function sendTelegramMessage(token: string, chatId: string, text: string) {
  return fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
    }),
  });
}

// ---------------------------------------------------------
// API Routes
// ---------------------------------------------------------
app.get('/api/health', apiLimiter, (_req: Request, res: Response) => {
  res.json({
    ok: true,
    service: 'fenix-premium-store',
    telegramBotConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN),
    adminChatConfigured: Boolean(process.env.ADMIN_TELEGRAM_CHAT_ID),
  });
});

app.post('/api/validate-email', apiLimiter, (req: Request, res: Response) => {
  const parsed = emailSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ valid: false, reason: 'Please enter a valid email address.' });
    return;
  }

  const domain = parsed.data.email.split('@')[1]?.toLowerCase() || '';
  if (DISPOSABLE_DOMAINS.has(domain)) {
    res.status(400).json({
      valid: false,
      reason: 'Disposable email addresses are not accepted for subscription delivery.',
    });
    return;
  }

  res.json({ valid: true, normalized: parsed.data.email.toLowerCase() });
});

app.post('/api/upi/qr', apiLimiter, async (req: Request, res: Response) => {
  const parsed = qrSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid payment QR parameters.' });
    return;
  }

  const { upiId, payeeName, amountInr, orderCode } = parsed.data;
  const params = new URLSearchParams({
    pa: upiId,
    pn: payeeName,
    am: amountInr.toFixed(2),
    cu: 'INR',
    tn: `FENIX Order ${orderCode}`,
  });
  const upiUri = `upi://pay?${params.toString()}`;

  try {
    const dataUrl = await QRCode.toDataURL(upiUri, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 320,
      color: {
        dark: '#09090b',
        light: '#ffffff',
      },
    });
    res.json({ upiUri, qrDataUrl: dataUrl });
  } catch {
    res.status(500).json({ error: 'Failed to generate UPI QR code.' });
  }
});

app.post(
  '/api/telegram/notify',
  notifyLimiter,
  requireFirebaseAuth,
  async (req: Request, res: Response) => {
    const token = process.env.TELEGRAM_BOT_TOKEN?.trim() || '';
    if (!token) {
      res.json({
        delivered: false,
        reason: 'bot_token_not_configured',
        message: 'Queued in Firestore. Set TELEGRAM_BOT_TOKEN in server environment to enable live Telegram delivery.',
      });
      return;
    }

    const parsed = notifySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid notification payload.' });
      return;
    }

    try {
      const tgRes = await sendTelegramMessage(token, parsed.data.chatId, parsed.data.message);
      if (!tgRes.ok) {
        res.status(502).json({ delivered: false, reason: 'telegram_api_error' });
        return;
      }
      res.json({ delivered: true });
    } catch {
      res.status(502).json({ delivered: false, reason: 'network_error' });
    }
  },
);

app.post(
  '/api/telegram/broadcast',
  notifyLimiter,
  requireFirebaseAuth,
  async (req: Request, res: Response) => {
    const token = process.env.TELEGRAM_BOT_TOKEN?.trim() || '';
    const parsed = broadcastSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid broadcast payload.' });
      return;
    }

    if (!token) {
      res.json({
        delivered: false,
        sentCount: 0,
        failedCount: 0,
        reason: 'bot_token_not_configured',
      });
      return;
    }

    const text = `${parsed.data.title}\n\n${parsed.data.message}`;
    let sentCount = 0;
    let failedCount = 0;

    for (const chatId of parsed.data.chatIds) {
      try {
        const tgRes = await sendTelegramMessage(token, chatId, text);
        if (tgRes.ok) sentCount += 1;
        else failedCount += 1;
      } catch {
        failedCount += 1;
      }
    }

    res.json({ delivered: sentCount > 0, sentCount, failedCount });
  },
);

app.get('/api/bot-files', apiLimiter, requireFirebaseAuth, (_req: Request, res: Response) => {
  const files = Object.keys(EXPORTABLE_FILES).map((fileKey) => {
    const abs = path.resolve(__dirname, EXPORTABLE_FILES[fileKey]);
    const inRoot =
      abs.startsWith(__dirname + path.sep) && fs.existsSync(abs) && fs.statSync(abs).isFile();
    return {
      path: fileKey,
      size: inRoot ? fs.statSync(abs).size : 0,
      available: inRoot,
    };
  });
  res.json({ files });
});

app.get('/api/bot-files/content', apiLimiter, requireFirebaseAuth, (req: Request, res: Response) => {
  const requested = typeof req.query.path === 'string' ? req.query.path : '';
  const mapped = EXPORTABLE_FILES[requested];
  if (!mapped) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }

  const abs = path.resolve(__dirname, mapped);
  if (!abs.startsWith(__dirname + path.sep) || !fs.existsSync(abs)) {
    res.status(404).json({ error: 'File unavailable.' });
    return;
  }

  const content = fs.readFileSync(abs, 'utf-8');
  res.json({ path: requested, content });
});

// ---------------------------------------------------------
// Vite Dev Middleware / Production Static Hosting
// ---------------------------------------------------------
async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FENIX PREMIUM STORE server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
