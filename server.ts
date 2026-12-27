import express from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import dotenv from 'dotenv';
import nodemailer from 'nodemailer';
import { fileURLToPath } from 'url';
import {
  createAcademyStore,
  isAdminSchemaMissingError,
  isSlotConflictError,
  StoredBooking,
  StoredReview,
  StoredSlot,
  StoredUser,
} from './server/store';
import {
  AssistantError,
  AssistantMessage,
  isGeminiConfigured,
  runAssistantChat,
} from './server/assistant';
import { runAcademyLookup } from './server/lookup';
import { validateUtrFormat } from './server/payments';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const ADMIN_APPROVAL_EMAIL = (process.env.ADMIN_APPROVAL_EMAIL || 'kaushtubhanime09@gmail.com')
  .trim()
  .toLowerCase();
const ADMIN_PORTAL_EMAIL = (process.env.ADMIN_PORTAL_EMAIL || 'kaushtubh.sharma.26ece@bmu.edu.in')
  .trim()
  .toLowerCase();
const ADMIN_EMAILS = new Set([ADMIN_APPROVAL_EMAIL, ADMIN_PORTAL_EMAIL, 'sarita.viren1983@gmail.com']);
const ADMIN_REFERENCE_PHOTO_URL = '/assets/aistudio/Screenshot_2026-12-24_at_9.46.56_PM_bab01ee6.png';

const pendingFaceTokens = new Map<string, number>();
const revokedAdminTokenHashes = new Set<string>();
const fallbackSigningSecret = crypto.randomBytes(32).toString('hex');

const store = createAcademyStore(__dirname);

function getEnvAdminPassword(): string {
  return (process.env.ADMIN_PORTAL_PASSWORD || '').trim();
}

function isEnvAdminPasswordSet(): boolean {
  return getEnvAdminPassword().length >= 6;
}

function getAdminSigningKey(): string {
  const seed =
    process.env.ADMIN_SESSION_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    getEnvAdminPassword() ||
    fallbackSigningSecret;
  return sha256(`featherstrike-admin-session:${seed}`);
}

function createSignedAdminToken(email: string, expiresAtMs: number): string {
  const payload = Buffer.from(
    JSON.stringify({ email: email.toLowerCase(), exp: expiresAtMs, n: crypto.randomBytes(12).toString('hex') }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getAdminSigningKey()).update(payload).digest('base64url');
  return `adm.${payload}.${sig}`;
}

function verifySignedAdminToken(token: string): { email: string; expiresAt: string } | null {
  if (!token || !token.startsWith('adm.')) return null;
  if (revokedAdminTokenHashes.has(sha256(token))) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getAdminSigningKey())
    .update(payload)
    .digest('base64url');
  if (!safeEqualHex(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      email?: string;
      exp?: number;
    };
    if (!parsed.email || typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) {
      return null;
    }
    return { email: parsed.email.toLowerCase(), expiresAt: new Date(parsed.exp).toISOString() };
  } catch {
    return null;
  }
}

async function resolveAdminSessionEmail(token: string): Promise<string | null> {
  if (!token) return null;
  if (revokedAdminTokenHashes.has(sha256(token))) return null;
  const signed = verifySignedAdminToken(token);
  if (signed) return signed.email;
  const session = await store.findValidAdminSession(sha256(token), new Date().toISOString());
  return session ? session.email : null;
}

async function getAuthenticatedAdminEmail(req: express.Request): Promise<string | null> {
  const adminHeader = (req.headers['x-admin-token'] as string | undefined) || '';
  const authHeader = req.headers.authorization || '';
  const token = adminHeader.trim() || (authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '');
  if (!token) return null;

  const sessionEmail = await resolveAdminSessionEmail(token);
  if (sessionEmail) return sessionEmail;

  const user = await getAuthenticatedUser(req);
  if (user && ADMIN_EMAILS.has(user.email.toLowerCase())) {
    return user.email;
  }
  return null;
}

async function createAdminSession(email: string): Promise<string> {
  const now = new Date();
  const expires = new Date(now.getTime() + 1000 * 60 * 60 * 12);
  const rawToken = createSignedAdminToken(email, expires.getTime());
  try {
    await store.createAdminSession({
      tokenHash: sha256(rawToken),
      email: email.toLowerCase(),
      createdAt: now.toISOString(),
      expiresAt: expires.toISOString(),
    });
  } catch (err) {
    console.warn('Admin session DB save skipped; signed token remains valid:', err);
  }
  return rawToken;
}

function peekFaceToken(token: string): boolean {
  const now = Date.now();
  for (const [k, exp] of pendingFaceTokens.entries()) {
    if (exp <= now) pendingFaceTokens.delete(k);
  }
  if (!token) return false;
  const exp = pendingFaceTokens.get(token);
  return Boolean(exp && exp > now);
}

function consumeFaceToken(token: string): boolean {
  const ok = peekFaceToken(token);
  if (ok) pendingFaceTokens.delete(token);
  return ok;
}

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash };
}

function safeEqualHex(a: string, b: string): boolean {
  try {
    const ba = Buffer.from(a, 'utf8');
    const bb = Buffer.from(b, 'utf8');
    if (ba.length !== bb.length) return false;
    return crypto.timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

function sha256(val: string): string {
  return crypto.createHash('sha256').update(val).digest('hex');
}

function publicProfile(user: StoredUser) {
  return {
    userId: user.userId,
    name: user.name,
    email: user.email,
    phone: user.phone,
    memberId: user.memberId,
    photoDataUrl: user.photoDataUrl,
    isAdmin: ADMIN_EMAILS.has(user.email.toLowerCase()),
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function generateMemberId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let out = 'FS-';
  for (let i = 0; i < 6; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

function generateReceiptNumber(): string {
  const year = new Date().getFullYear().toString().slice(-2);
  const rand = crypto.randomInt(100000, 999999);
  return `FSR${year}${rand}`;
}

function sanitizeBookingForUser(booking: StoredBooking, includeToken = false) {
  if (includeToken) return booking;
  const { approvalToken: _omitted, ...safe } = booking;
  return safe;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function getTransporter() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  if (!host || !user || !pass) return null;

  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });
}

function getAppBaseUrl(req: express.Request): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl && /^https?:\/\//i.test(envUrl) && !envUrl.includes('MY_APP_URL')) {
    return envUrl.replace(/\/+$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0] || req.protocol || 'http';
  const host =
    (req.headers['x-forwarded-host'] as string)?.split(',')[0] ||
    req.get('host') ||
    `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function buildApprovalEmail(booking: StoredBooking, baseUrl: string) {
  const approvalUrl = `${baseUrl}/?approve=${encodeURIComponent(booking.id)}&token=${encodeURIComponent(booking.approvalToken)}`;
  const paymentDetails =
    booking.paymentMethod === 'UPI' && booking.utr
      ? `UPI (UTR: ${booking.utr})`
      : 'Cash on arrival';

  const subject = `Approval Needed: ${booking.title} — ₹${Math.round(booking.amount)} (${booking.userName})`;
  const plainLines = [
    `New Featherstrike Badminton Academy booking awaiting your approval.`,
    ``,
    `Booking ID: ${booking.id}`,
    `Type: ${booking.title}`,
    `Details: ${booking.summary}`,
    `Amount: ₹${Math.round(booking.amount)}`,
    `Payment: ${paymentDetails}`,
    `Member: ${booking.userName} (${booking.memberId})`,
    `Email: ${booking.userEmail}`,
    `Phone: ${booking.userPhone}`,
    booking.associationId ? `Association ID: ${booking.associationId}` : null,
    booking.level ? `Highest Level: ${booking.level}` : null,
    ``,
    `Tap below to review & approve or reject:`,
    approvalUrl,
  ].filter((line): line is string => line !== null);

  const mailtoUrl = `mailto:${encodeURIComponent(ADMIN_APPROVAL_EMAIL)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(plainLines.join('\n'))}`;

  const html = `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;background:#f4f9ff;padding:24px;border-radius:16px;color:#06284a;">
      <div style="background:#06284a;color:#ffffff;padding:18px 22px;border-radius:12px;">
        <div style="color:#d8ff3e;font-weight:800;font-size:20px;letter-spacing:0.04em;text-transform:uppercase;">Featherstrike Badminton Academy</div>
        <div style="font-size:14px;opacity:0.9;margin-top:4px;">Payment &amp; Booking Approval Request</div>
      </div>
      <div style="background:#ffffff;border:1px solid #d5e7f7;border-radius:12px;padding:20px;margin-top:16px;">
        <h2 style="margin:0 0 8px;font-size:18px;color:#06284a;">${escapeHtml(booking.title)} — ₹${Math.round(booking.amount)}</h2>
        <p style="margin:0 0 14px;color:#45627d;font-size:14px;">${escapeHtml(booking.summary)}</p>
        <table style="width:100%;border-collapse:collapse;font-size:14px;">
          <tr><td style="padding:6px 0;color:#45627d;">Member</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(booking.userName)} (${escapeHtml(booking.memberId)})</td></tr>
          <tr><td style="padding:6px 0;color:#45627d;">Email</td><td style="padding:6px 0;">${escapeHtml(booking.userEmail)}</td></tr>
          <tr><td style="padding:6px 0;color:#45627d;">Phone</td><td style="padding:6px 0;">${escapeHtml(booking.userPhone)}</td></tr>
          <tr><td style="padding:6px 0;color:#45627d;">Payment</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(paymentDetails)}</td></tr>
          ${booking.associationId ? `<tr><td style="padding:6px 0;color:#45627d;">Association ID</td><td style="padding:6px 0;">${escapeHtml(booking.associationId)}</td></tr>` : ''}
          ${booking.level ? `<tr><td style="padding:6px 0;color:#45627d;">Level</td><td style="padding:6px 0;">${escapeHtml(booking.level)}</td></tr>` : ''}
        </table>
        <div style="margin-top:20px;">
          <a href="${escapeHtml(approvalUrl)}" style="display:inline-block;background:#0a6fd1;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:10px;">Review &amp; Approve Booking</a>
        </div>
        <p style="margin:14px 0 0;font-size:12px;color:#64748b;">Or copy link: ${escapeHtml(approvalUrl)}</p>
      </div>
    </div>
  `;

  return { subject, text: plainLines.join('\n'), html, approvalUrl, mailtoUrl };
}

async function getAuthenticatedUser(req: express.Request): Promise<StoredUser | null> {
  const header = req.headers.authorization || '';
  const bearer = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!bearer) return null;

  const tokenHash = sha256(bearer);
  const session = await store.findValidSession(tokenHash, new Date().toISOString());
  if (!session) return null;
  return store.findUserById(session.userId);
}

async function createSession(userId: string): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha256(rawToken);
  const now = new Date();
  const expires = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 30);

  await store.createSession({
    tokenHash,
    userId,
    createdAt: now.toISOString(),
    expiresAt: expires.toISOString(),
  });
  return rawToken;
}

function isValidEmail(val: unknown): val is string {
  return (
    typeof val === 'string' &&
    val.length >= 5 &&
    val.length <= 160 &&
    /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(val.trim())
  );
}

function asyncRoute(
  handler: (req: express.Request, res: express.Response) => Promise<void>
): express.RequestHandler {
  return (req, res, next) => {
    handler(req, res).catch((err) => {
      console.error('API Error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Server error. Please try again.' });
      } else {
        next(err);
      }
    });
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  // Render health check endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, storage: store.mode });
  });

  app.get('/api/config-status', (_req, res) => {
    res.json({
      emailConfigured: Boolean(getTransporter()),
      adminEmail: ADMIN_APPROVAL_EMAIL,
      storage: store.mode,
    });
  });

  // --- Auth & Member ID Endpoints ---
  app.post(
    '/api/auth/register',
    asyncRoute(async (req, res) => {
      const body = req.body ?? {};
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const phone = typeof body.phone === 'string' ? body.phone.replace(/\D/g, '') : '';
      const password = typeof body.password === 'string' ? body.password : '';
      const photoDataUrl = typeof body.photoDataUrl === 'string' ? body.photoDataUrl : '';

      if (name.length < 2 || name.length > 80) {
        res.status(400).json({ error: 'Enter your full name (2–80 characters).' });
        return;
      }
      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Enter a valid email address.' });
        return;
      }
      if (!/^\d{10}$/.test(phone)) {
        res.status(400).json({ error: 'Enter a valid 10-digit mobile number.' });
        return;
      }
      if (password.length < 6 || password.length > 100) {
        res.status(400).json({ error: 'Create a password with at least 6 characters.' });
        return;
      }
      if (
        photoDataUrl.length < 32 ||
        photoDataUrl.length > 90000 ||
        !/^data:image\/(jpeg|jpg|png|webp);base64,/.test(photoDataUrl)
      ) {
        res.status(400).json({
          error: 'Capture your live photo (or upload a portrait) to create your Academy ID.',
        });
        return;
      }

      const existing = await store.findUserByEmail(email);
      if (existing) {
        res.status(409).json({
          error: 'An account with this email already exists. Switch to Sign In.',
        });
        return;
      }

      const nowIso = new Date().toISOString();
      const { salt, hash } = hashPassword(password);
      const user: StoredUser = {
        userId: `U${Date.now()}${crypto.randomBytes(4).toString('hex')}`,
        name,
        email,
        phone,
        memberId: generateMemberId(),
        photoDataUrl,
        passwordSalt: salt,
        passwordHash: hash,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      await store.createUser(user);
      const token = await createSession(user.userId);
      res.status(201).json({
        token,
        profile: publicProfile(user),
      });
    })
  );

  app.post(
    '/api/auth/login',
    asyncRoute(async (req, res) => {
      const body = req.body ?? {};
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';

      if (!isValidEmail(email) || !password) {
        res.status(400).json({ error: 'Enter your registered email and password.' });
        return;
      }

      const user = await store.findUserByEmail(email);
      if (!user) {
        res.status(401).json({
          error: 'No account found for this email. Switch to Sign Up to create your Academy ID.',
        });
        return;
      }

      const { hash } = hashPassword(password, user.passwordSalt);
      if (!safeEqualHex(hash, user.passwordHash)) {
        res.status(401).json({ error: 'Incorrect password. Please try again.' });
        return;
      }

      const token = await createSession(user.userId);
      res.json({
        token,
        profile: publicProfile(user),
      });
    })
  );

  app.get(
    '/api/auth/me',
    asyncRoute(async (req, res) => {
      const user = await getAuthenticatedUser(req);
      if (!user) {
        res.status(401).json({ error: 'Not signed in.' });
        return;
      }
      res.json({ profile: publicProfile(user) });
    })
  );

  app.post(
    '/api/auth/logout',
    asyncRoute(async (req, res) => {
      const header = req.headers.authorization || '';
      const bearer = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
      if (bearer) {
        await store.deleteSession(sha256(bearer));
      }
      res.json({ ok: true });
    })
  );

  // --- Taken Court Slots (Non-PII) ---
  app.get(
    '/api/slots',
    asyncRoute(async (req, res) => {
      const date = typeof req.query.date === 'string' ? req.query.date : '';
      const rows = await store.listSlots(date || undefined);
      const slots = rows.map(({ slotKey, date: d, court, hour, status }) => ({
        slotKey,
        date: d,
        court,
        hour,
        status,
      }));
      res.json({ slots });
    })
  );

  // --- Bookings ---
  app.get(
    '/api/bookings/mine',
    asyncRoute(async (req, res) => {
      const user = await getAuthenticatedUser(req);
      if (!user) {
        res.status(401).json({ error: 'Sign in required.' });
        return;
      }
      const rows = await store.listBookingsByUser(user.userId);
      res.json({ bookings: rows.map((b) => sanitizeBookingForUser(b, false)) });
    })
  );

  app.get(
    '/api/bookings/:id',
    asyncRoute(async (req, res) => {
      const bookingId = req.params.id;
      const tokenParam = typeof req.query.token === 'string' ? req.query.token.trim() : '';
      const booking = await store.findBookingById(bookingId);
      if (!booking) {
        res.status(404).json({ error: 'Booking not found.' });
        return;
      }

      if (tokenParam && safeEqualHex(tokenParam, booking.approvalToken)) {
        res.json({ booking: sanitizeBookingForUser(booking, false) });
        return;
      }

      const user = await getAuthenticatedUser(req);
      if (!user) {
        res.status(401).json({ error: 'Unauthorized.' });
        return;
      }
      const adminEmail = await getAuthenticatedAdminEmail(req);
      if (!adminEmail && booking.userId !== user.userId) {
        res.status(403).json({ error: 'Forbidden.' });
        return;
      }
      res.json({ booking: sanitizeBookingForUser(booking, false) });
    })
  );

  // --- Dedicated Admin Portal Auth (Face Scan + Admin Email + Password) ---
  app.get(
    '/api/admin/auth/status',
    asyncRoute(async (_req, res) => {
      const envSet = isEnvAdminPasswordSet();
      const savedConfig = envSet ? null : await store.getAdminConfig();
      res.json({
        adminEmail: ADMIN_PORTAL_EMAIL,
        passwordConfigured: envSet || Boolean(savedConfig),
        referencePhotoUrl: ADMIN_REFERENCE_PHOTO_URL,
      });
    })
  );

  app.post(
    '/api/admin/face-verify',
    asyncRoute(async (req, res) => {
      const body = req.body ?? {};
      const livePhotoDataUrl = typeof body.livePhotoDataUrl === 'string' ? body.livePhotoDataUrl : '';
      const score = Number(body.matchScore);
      const brightness = Number(body.brightness);
      const variance = Number(body.variance);

      if (
        livePhotoDataUrl.length < 100 ||
        livePhotoDataUrl.length > 150000 ||
        !/^data:image\/(jpeg|jpg|png|webp);base64,/.test(livePhotoDataUrl)
      ) {
        res.status(400).json({ error: 'Please capture a clear live camera photo.' });
        return;
      }
      if (!Number.isFinite(brightness) || brightness < 25 || brightness > 235) {
        res.status(400).json({
          error: 'Lighting is too dark or overexposed. Face the light and scan again.',
        });
        return;
      }
      if (!Number.isFinite(variance) || variance < 10) {
        res.status(400).json({
          error: 'No clear face detected in frame. Center your face clearly in the scanner and retry.',
        });
        return;
      }
      if (!Number.isFinite(score) || score < 0.42) {
        res.status(401).json({
          error: 'Face scan did not sufficiently match the registered admin photo. Center your face in even lighting and try again.',
        });
        return;
      }

      const token = crypto.randomBytes(24).toString('hex');
      pendingFaceTokens.set(token, Date.now() + 5 * 60 * 1000);
      res.json({
        verified: true,
        faceVerificationToken: token,
        matchScore: Math.round(score * 100),
      });
    })
  );

  app.post(
    '/api/admin/auth/setup',
    asyncRoute(async (req, res) => {
      if (isEnvAdminPasswordSet()) {
        res.status(409).json({
          error: 'Admin password is already configured via server environment. Sign in instead.',
        });
        return;
      }
      const existingConfig = await store.getAdminConfig();
      if (existingConfig) {
        res.status(409).json({
          error: 'Admin password has already been claimed. Please sign in.',
        });
        return;
      }

      const body = req.body ?? {};
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      const faceVerificationToken =
        typeof body.faceVerificationToken === 'string' ? body.faceVerificationToken.trim() : '';

      if (!peekFaceToken(faceVerificationToken)) {
        res.status(403).json({
          error: 'Face scan verification required (or expired). Complete Step 1 again.',
        });
        return;
      }
      if (password.length < 8 || password.length > 100) {
        res.status(400).json({ error: 'Choose an admin password with at least 8 characters.' });
        return;
      }
      if (email !== ADMIN_PORTAL_EMAIL) {
        consumeFaceToken(faceVerificationToken);
        res.status(403).json({ error: 'Only the authorized admin email can set up this portal.' });
        return;
      }

      const { salt, hash } = hashPassword(password);
      try {
        await store.saveAdminConfig({
          id: 'primary',
          email: ADMIN_PORTAL_EMAIL,
          passwordSalt: salt,
          passwordHash: hash,
          updatedAt: new Date().toISOString(),
        });
      } catch (err) {
        if (isAdminSchemaMissingError(err)) {
          res.status(503).json({ error: err.message });
          return;
        }
        throw err;
      }

      consumeFaceToken(faceVerificationToken);
      const token = await createAdminSession(ADMIN_PORTAL_EMAIL);
      res.status(201).json({
        token,
        admin: {
          email: ADMIN_PORTAL_EMAIL,
          role: 'admin',
          name: 'Academy Admin',
        },
      });
    })
  );

  app.post(
    '/api/admin/auth/login',
    asyncRoute(async (req, res) => {
      const body = req.body ?? {};
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      const faceVerificationToken =
        typeof body.faceVerificationToken === 'string' ? body.faceVerificationToken.trim() : '';

      if (!peekFaceToken(faceVerificationToken)) {
        res.status(403).json({
          error: 'Face scan verification is required before signing in. Please complete Step 1 again.',
        });
        return;
      }
      if (!password) {
        res.status(400).json({ error: 'Enter your admin password.' });
        return;
      }
      if (email !== ADMIN_PORTAL_EMAIL) {
        consumeFaceToken(faceVerificationToken);
        res.status(401).json({ error: 'Unauthorized email for the Admin Portal.' });
        return;
      }

      let valid = false;
      if (isEnvAdminPasswordSet()) {
        const expected = getEnvAdminPassword();
        const { salt, hash } = hashPassword(expected);
        const attempt = hashPassword(password, salt).hash;
        valid = safeEqualHex(attempt, hash);
      } else {
        const saved = await store.getAdminConfig();
        if (!saved) {
          res.status(409).json({
            error:
              'Admin password has not been set up yet. Reload this page to set your password, or set ADMIN_PORTAL_PASSWORD in Render Environment Variables.',
          });
          return;
        }
        const attempt = hashPassword(password, saved.passwordSalt).hash;
        valid = safeEqualHex(attempt, saved.passwordHash);
      }

      consumeFaceToken(faceVerificationToken);
      if (!valid) {
        res.status(401).json({ error: 'Incorrect admin password.' });
        return;
      }

      const token = await createAdminSession(ADMIN_PORTAL_EMAIL);
      res.json({
        token,
        admin: {
          email: ADMIN_PORTAL_EMAIL,
          role: 'admin',
          name: 'Academy Admin',
        },
      });
    })
  );

  app.get(
    '/api/admin/auth/me',
    asyncRoute(async (req, res) => {
      const adminHeader = (req.headers['x-admin-token'] as string | undefined) || '';
      const authHeader = req.headers.authorization || '';
      const token = adminHeader.trim() || (authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '');
      if (!token) {
        res.status(401).json({ error: 'Not signed in as admin.' });
        return;
      }
      const sessionEmail = await resolveAdminSessionEmail(token);
      if (!sessionEmail) {
        res.status(401).json({ error: 'Admin session expired.' });
        return;
      }
      res.json({
        admin: {
          email: sessionEmail,
          role: 'admin',
          name: 'Academy Admin',
        },
      });
    })
  );

  app.post(
    '/api/admin/auth/logout',
    asyncRoute(async (req, res) => {
      const adminHeader = (req.headers['x-admin-token'] as string | undefined) || '';
      const authHeader = req.headers.authorization || '';
      const token = adminHeader.trim() || (authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '');
      if (token) {
        const hash = sha256(token);
        revokedAdminTokenHashes.add(hash);
        await store.deleteAdminSession(hash);
      }
      res.json({ ok: true });
    })
  );

  app.get(
    '/api/admin/bookings',
    asyncRoute(async (req, res) => {
      const adminEmail = await getAuthenticatedAdminEmail(req);
      if (!adminEmail) {
        res.status(403).json({ error: 'Admin access required.' });
        return;
      }
      const all = await store.listAllBookings();
      res.json({ bookings: all.map((b) => sanitizeBookingForUser(b, false)) });
    })
  );

  app.get(
    '/api/admin/members',
    asyncRoute(async (req, res) => {
      const adminEmail = await getAuthenticatedAdminEmail(req);
      if (!adminEmail) {
        res.status(403).json({ error: 'Admin access required.' });
        return;
      }
      const [users, bookings] = await Promise.all([
        store.listAllUsers(),
        store.listAllBookings(),
      ]);
      const statsMap = new Map<
        string,
        { bookingCount: number; approvedCount: number; pendingCount: number; totalSpent: number }
      >();
      bookings.forEach((b) => {
        const cur = statsMap.get(b.userId) || {
          bookingCount: 0,
          approvedCount: 0,
          pendingCount: 0,
          totalSpent: 0,
        };
        cur.bookingCount += 1;
        if (b.status === 'approved') {
          cur.approvedCount += 1;
          cur.totalSpent += b.amount;
        } else if (b.status === 'pending') {
          cur.pendingCount += 1;
        }
        statsMap.set(b.userId, cur);
      });

      const members = users.map((u) => {
        const st = statsMap.get(u.userId) || {
          bookingCount: 0,
          approvedCount: 0,
          pendingCount: 0,
          totalSpent: 0,
        };
        return {
          userId: u.userId,
          name: u.name,
          email: u.email,
          phone: u.phone,
          memberId: u.memberId,
          photoDataUrl: u.photoDataUrl,
          createdAt: u.createdAt,
          bookingCount: st.bookingCount,
          approvedCount: st.approvedCount,
          pendingCount: st.pendingCount,
          totalSpent: st.totalSpent,
        };
      });
      res.json({ members });
    })
  );

  app.get(
    '/api/admin/slots',
    asyncRoute(async (req, res) => {
      const adminEmail = await getAuthenticatedAdminEmail(req);
      if (!adminEmail) {
        res.status(403).json({ error: 'Admin access required.' });
        return;
      }
      const date = typeof req.query.date === 'string' ? req.query.date.trim() : '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        res.status(400).json({ error: 'Provide a valid date in YYYY-MM-DD format.' });
        return;
      }
      const [slots, bookings] = await Promise.all([
        store.listSlots(date),
        store.listAllBookings(),
      ]);
      const bookingMap = new Map(bookings.map((b) => [b.id, b]));
      const details = slots.map((s) => {
        const b = bookingMap.get(s.bookingId);
        return {
          slotKey: s.slotKey,
          date: s.date,
          court: s.court,
          hour: s.hour,
          status: s.status,
          bookingId: s.bookingId,
          userName: b?.userName || 'Member',
          memberId: b?.memberId || '',
          amount: b?.amount ?? 0,
        };
      });
      res.json({ slots: details });
    })
  );

  app.post(
    '/api/admin/bookings/bulk-decision',
    asyncRoute(async (req, res) => {
      const adminEmail = await getAuthenticatedAdminEmail(req);
      if (!adminEmail) {
        res.status(403).json({ error: 'Admin access required.' });
        return;
      }
      const body = req.body ?? {};
      const decision =
        body.decision === 'approve'
          ? 'approve'
          : body.decision === 'reject'
          ? 'reject'
          : null;
      const rawIds: unknown[] = Array.isArray(body.ids) ? body.ids : [];
      const ids = Array.from(
        new Set(rawIds.filter((x): x is string => typeof x === 'string' && x.trim().length > 0))
      ).slice(0, 50);
      const note = typeof body.note === 'string' ? body.note.trim().slice(0, 300) : '';

      if (!decision || ids.length === 0) {
        res.status(400).json({ error: 'Select at least one pending booking and a valid action.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const updatedList = [];
      for (const id of ids) {
        const existing = await store.findBookingById(id);
        if (!existing || existing.status !== 'pending') continue;
        const updated = await store.applyBookingDecision(id, {
          status: decision === 'approve' ? 'approved' : 'rejected',
          receiptNumber: decision === 'approve' ? generateReceiptNumber() : undefined,
          adminNote:
            decision === 'reject'
              ? note || 'Payment could not be verified.'
              : note || 'Congratulations! Welcome to Featherstrike Badminton Academy.',
          approvedBy: adminEmail,
          approvedAt: nowIso,
          updatedAt: nowIso,
        });
        if (updated) updatedList.push(sanitizeBookingForUser(updated, false));
      }

      res.json({ updatedCount: updatedList.length, bookings: updatedList });
    })
  );

  app.delete(
    '/api/admin/reviews/:id',
    asyncRoute(async (req, res) => {
      const adminEmail = await getAuthenticatedAdminEmail(req);
      if (!adminEmail) {
        res.status(403).json({ error: 'Admin access required.' });
        return;
      }
      const reviewId = req.params.id?.trim();
      if (!reviewId) {
        res.status(400).json({ error: 'Invalid review ID.' });
        return;
      }
      const deleted = await store.deleteReview(reviewId);
      if (!deleted) {
        res.status(404).json({ error: 'Review not found.' });
        return;
      }
      res.json({ ok: true, id: reviewId });
    })
  );

  app.get(
    '/api/payments/check-utr',
    asyncRoute(async (req, res) => {
      const user = await getAuthenticatedUser(req);
      if (!user) {
        res.status(401).json({ error: 'Please sign in first.' });
        return;
      }
      const raw = typeof req.query.utr === 'string' ? req.query.utr : '';
      const check = validateUtrFormat(raw);
      if (!check.valid) {
        res.json({
          valid: false,
          duplicate: false,
          reason: check.reason || 'Enter a valid 12-digit UTR from your UPI receipt.',
        });
        return;
      }
      const existingBookings = await store.listAllBookings();
      const duplicate = existingBookings.some(
        (b) =>
          b.paymentMethod === 'UPI' &&
          b.status !== 'rejected' &&
          b.utr &&
          b.utr.replace(/\D/g, '') === check.normalized
      );
      if (duplicate) {
        res.json({
          valid: false,
          duplicate: true,
          reason: 'This UTR has already been used on another booking. Each payment needs a unique UTR.',
        });
        return;
      }
      res.json({ valid: true, duplicate: false });
    })
  );

  app.post(
    '/api/bookings',
    asyncRoute(async (req, res) => {
      const user = await getAuthenticatedUser(req);
      if (!user) {
        res.status(401).json({ error: 'Please sign in first.' });
        return;
      }

      const body = req.body ?? {};
      const type = body.type;
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const summary = typeof body.summary === 'string' ? body.summary.trim() : '';
      const date = typeof body.date === 'string' ? body.date.trim() : undefined;
      const court = typeof body.court === 'number' ? body.court : undefined;
      const slotKeys: string[] = Array.isArray(body.slotKeys)
        ? body.slotKeys.filter((k: unknown) => typeof k === 'string')
        : [];
      const slotHours: number[] = Array.isArray(body.slotHours)
        ? body.slotHours.filter((h: unknown) => typeof h === 'number')
        : [];
      const category = typeof body.category === 'string' ? body.category.trim() : undefined;
      const preferredTime =
        typeof body.preferredTime === 'string' ? body.preferredTime.trim() : undefined;
      const amount = Number(body.amount);
      const baseAmount = Number(body.baseAmount);
      const discountPercent = Number(body.discountPercent || 0);
      const discountLabel =
        typeof body.discountLabel === 'string' ? body.discountLabel.trim() : undefined;
      const paymentMethod = body.paymentMethod === 'Cash' ? 'Cash' : 'UPI';
      const utr = typeof body.utr === 'string' ? body.utr.replace(/\D/g, '') : '';
      const associationId =
        typeof body.associationId === 'string' ? body.associationId.trim() : undefined;
      const level = typeof body.level === 'string' ? body.level.trim() : undefined;

      if (!['court', 'personal', 'membership'].includes(type)) {
        res.status(400).json({ error: 'Invalid booking type.' });
        return;
      }
      if (!title || title.length > 120 || !summary || summary.length > 600) {
        res.status(400).json({ error: 'Invalid booking details.' });
        return;
      }
      if (!Number.isFinite(amount) || amount < 0 || amount > 100000) {
        res.status(400).json({ error: 'Invalid booking amount.' });
        return;
      }
      if (paymentMethod === 'UPI') {
        const utrCheck = validateUtrFormat(utr);
        if (!utrCheck.valid) {
          res.status(400).json({
            error: utrCheck.reason || 'Enter the exact 12-digit UTR number from your payment app.',
          });
          return;
        }
        const existingBookings = await store.listAllBookings();
        const duplicate = existingBookings.find(
          (b) =>
            b.paymentMethod === 'UPI' &&
            b.status !== 'rejected' &&
            b.utr &&
            b.utr.replace(/\D/g, '') === utrCheck.normalized
        );
        if (duplicate) {
          res.status(409).json({
            error:
              'This UTR / Transaction ID has already been used for another booking. Please enter the unique 12-digit UTR from your latest payment.',
          });
          return;
        }
      }
      if (
        (type === 'personal' || (type === 'membership' && (associationId || level))) &&
        associationId &&
        level &&
        !['State', 'National', 'International'].includes(level)
      ) {
        res.status(400).json({ error: 'This programme requires State level or higher.' });
        return;
      }

      if (type === 'court') {
        if (!date || !court || court < 1 || court > 6 || !slotKeys.length) {
          res.status(400).json({ error: 'Select a valid court, date, and time slot.' });
          return;
        }
      }

      const nowIso = new Date().toISOString();
      const bookingId = `BK${Date.now()}${crypto.randomInt(100, 999)}`;
      const approvalToken = crypto.randomBytes(20).toString('hex');

      const booking: StoredBooking = {
        id: bookingId,
        userId: user.userId,
        userName: user.name,
        userEmail: user.email,
        userPhone: user.phone,
        memberId: user.memberId,
        userPhotoDataUrl: user.photoDataUrl,
        type,
        title,
        summary,
        date,
        court,
        slotKeys,
        slotHours,
        category,
        preferredTime,
        amount: Math.round(amount),
        baseAmount: Math.round(Number.isFinite(baseAmount) ? baseAmount : amount),
        discountPercent: Number.isFinite(discountPercent) ? discountPercent : 0,
        discountLabel,
        paymentMethod,
        utr: paymentMethod === 'UPI' ? utr : undefined,
        associationId,
        level,
        status: 'pending',
        approvalToken,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const slots: StoredSlot[] =
        type === 'court' && date && court
          ? slotKeys.map((slotKey, idx) => ({
              slotKey,
              date,
              court,
              hour: slotHours[idx] ?? 8,
              bookingId,
              userId: user.userId,
              status: 'pending',
              createdAt: nowIso,
            }))
          : [];

      try {
        await store.createBookingWithSlots(booking, slots);
      } catch (err) {
        if (isSlotConflictError(err)) {
          res.status(409).json({ error: err.message });
          return;
        }
        throw err;
      }

      const baseUrl = getAppBaseUrl(req);
      const emailPayload = buildApprovalEmail(booking, baseUrl);
      let sent = false;
      let reason: string | undefined;

      const transporter = getTransporter();
      if (!transporter) {
        reason = 'smtp_not_configured';
      } else {
        try {
          const fromAddress = process.env.SMTP_FROM?.trim() || process.env.SMTP_USER?.trim();
          await transporter.sendMail({
            from: fromAddress,
            to: ADMIN_APPROVAL_EMAIL,
            subject: emailPayload.subject,
            text: emailPayload.text,
            html: emailPayload.html,
          });
          sent = true;
        } catch (err) {
          console.error('Failed to send approval email:', err);
          reason = 'smtp_send_failed';
        }
      }

      res.status(201).json({
        booking: sanitizeBookingForUser(booking, false),
        emailResult: {
          sent,
          reason,
          adminEmail: ADMIN_APPROVAL_EMAIL,
          approvalUrl: emailPayload.approvalUrl,
          mailtoUrl: emailPayload.mailtoUrl,
        },
      });
    })
  );

  app.post(
    '/api/bookings/:id/decision',
    asyncRoute(async (req, res) => {
      const bookingId = req.params.id;
      const body = req.body ?? {};
      const decision =
        body.decision === 'approve'
          ? 'approve'
          : body.decision === 'reject'
          ? 'reject'
          : null;
      const token = typeof body.token === 'string' ? body.token.trim() : '';
      const note = typeof body.note === 'string' ? body.note.trim().slice(0, 300) : '';

      if (!decision) {
        res.status(400).json({ error: 'Invalid decision.' });
        return;
      }

      const existing = await store.findBookingById(bookingId);
      if (!existing) {
        res.status(404).json({ error: 'Booking not found.' });
        return;
      }

      const adminEmail = await getAuthenticatedAdminEmail(req);
      const isAdminSession = Boolean(adminEmail);
      const hasValidToken = Boolean(token && safeEqualHex(token, existing.approvalToken));

      if (!isAdminSession && !hasValidToken) {
        res.status(403).json({ error: 'Admin permission or valid approval link token required.' });
        return;
      }

      if (existing.status !== 'pending') {
        res.json({ booking: sanitizeBookingForUser(existing, false) });
        return;
      }

      const nowIso = new Date().toISOString();
      const updated = await store.applyBookingDecision(bookingId, {
        status: decision === 'approve' ? 'approved' : 'rejected',
        receiptNumber: decision === 'approve' ? generateReceiptNumber() : undefined,
        adminNote:
          decision === 'reject'
            ? note || 'Payment could not be verified.'
            : note || 'Congratulations! Welcome to Featherstrike Badminton Academy.',
        approvedBy: adminEmail || ADMIN_PORTAL_EMAIL,
        approvedAt: nowIso,
        updatedAt: nowIso,
      });

      if (!updated) {
        res.status(404).json({ error: 'Booking not found.' });
        return;
      }

      res.json({ booking: sanitizeBookingForUser(updated, false) });
    })
  );

  // --- Reviews ---
  app.get(
    '/api/reviews',
    asyncRoute(async (_req, res) => {
      const reviews = await store.listReviews();
      res.json({ reviews });
    })
  );

  app.post(
    '/api/reviews',
    asyncRoute(async (req, res) => {
      const user = await getAuthenticatedUser(req);
      if (!user) {
        res.status(401).json({ error: 'Sign in required.' });
        return;
      }
      const body = req.body ?? {};
      const rating = Number(body.rating);
      const text = typeof body.text === 'string' ? body.text.trim() : '';

      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        res.status(400).json({ error: 'Choose a rating between 1 and 5.' });
        return;
      }
      if (text.length < 3 || text.length > 600) {
        res.status(400).json({ error: 'Write a short review (3–600 characters).' });
        return;
      }

      const review: StoredReview = {
        id: `RV${Date.now()}${crypto.randomInt(10, 99)}`,
        userId: user.userId,
        name: user.name,
        rating,
        text,
        createdAt: new Date().toISOString(),
      };
      await store.createReview(review);
      res.status(201).json({ review });
    })
  );

  // --- AI Assistant & Live Academy Lookup ---
  app.get('/api/assistant/status', (_req, res) => {
    res.json({ mode: isGeminiConfigured() ? 'ai' : 'lookup' });
  });

  app.post(
    '/api/assistant/chat',
    asyncRoute(async (req, res) => {
      const user = await getAuthenticatedUser(req);
      if (!user) {
        res.status(401).json({ error: 'Please sign in to chat with the Featherstrike assistant.' });
        return;
      }

      const rawMessages = req.body?.messages;
      if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
        res.status(400).json({ error: 'Send a message to start chatting.' });
        return;
      }

      const messages: AssistantMessage[] = rawMessages
        .slice(-12)
        .filter((m): m is AssistantMessage =>
          Boolean(m) &&
          typeof m === 'object' &&
          (m.role === 'user' || m.role === 'assistant') &&
          typeof m.content === 'string' &&
          m.content.trim().length > 0
        )
        .map((m) => ({
          role: m.role,
          content: m.content.trim().slice(0, 1200),
        }));

      if (messages.length === 0 || messages[messages.length - 1].role !== 'user') {
        res.status(400).json({ error: 'Please enter a question for the assistant.' });
        return;
      }

      const [userBookings, allSlots] = await Promise.all([
        store.listBookingsByUser(user.userId),
        store.listSlots(),
      ]);

      // When GEMINI_API_KEY is not configured (e.g. keyless Render deployment), use direct live DB lookup mode.
      if (!isGeminiConfigured()) {
        const reply = runAcademyLookup({
          user,
          userBookings,
          allSlots,
          latestMessage: messages[messages.length - 1].content,
        });
        res.json({ reply, mode: 'lookup' });
        return;
      }

      try {
        const reply = await runAssistantChat({
          user,
          userBookings,
          allSlots,
          messages,
        });
        res.json({ reply, mode: 'ai' });
      } catch (err) {
        if (err instanceof AssistantError) {
          res.status(err.status).json({ error: err.message });
          return;
        }
        throw err;
      }
    })
  );

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const enableHmr = process.env.ENABLE_HMR === 'true' && process.env.DISABLE_HMR !== 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ...(enableHmr ? {} : { hmr: false, ws: false }),
      },
      appType: 'spa',
    });
    if (!enableHmr) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const result = await vite.transformRequest('/@vite/client');
          if (!result) return next();
          const patched = result.code.replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket disabled in middleware preview */'
          );
          res.type('application/javascript').send(patched);
        } catch (err) {
          next(err);
        }
      });
    }
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Featherstrike server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
