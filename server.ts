import express from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import dotenv from 'dotenv';
import nodemailer from 'nodemailer';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const ADMIN_APPROVAL_EMAIL = (process.env.ADMIN_APPROVAL_EMAIL || 'kaushtubhanime09@gmail.com').trim().toLowerCase();
const ADMIN_EMAILS = new Set([ADMIN_APPROVAL_EMAIL, 'sarita.viren1983@gmail.com']);

const DATA_DIR = path.resolve(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'featherstrike-db.json');

interface StoredUser {
  userId: string;
  name: string;
  email: string;
  phone: string;
  memberId: string;
  photoDataUrl: string;
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredSession {
  tokenHash: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
}

interface StoredBooking {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  userPhone: string;
  memberId: string;
  userPhotoDataUrl: string;
  type: 'court' | 'personal' | 'membership';
  title: string;
  summary: string;
  date?: string;
  court?: number;
  slotKeys: string[];
  slotHours?: number[];
  category?: string;
  preferredTime?: string;
  amount: number;
  baseAmount: number;
  discountPercent: number;
  discountLabel?: string;
  paymentMethod: 'UPI' | 'Cash';
  utr?: string;
  associationId?: string;
  level?: string;
  status: 'pending' | 'approved' | 'rejected';
  approvalToken: string;
  receiptNumber?: string;
  adminNote?: string;
  approvedBy?: string;
  approvedAt?: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredSlot {
  slotKey: string;
  date: string;
  court: number;
  hour: number;
  bookingId: string;
  userId: string;
  status: 'pending' | 'approved';
  createdAt: string;
}

interface StoredReview {
  id: string;
  userId: string;
  name: string;
  rating: number;
  text: string;
  createdAt: string;
}

interface DatabaseShape {
  users: StoredUser[];
  sessions: StoredSession[];
  bookings: StoredBooking[];
  takenSlots: StoredSlot[];
  reviews: StoredReview[];
}

function emptyDb(): DatabaseShape {
  return {
    users: [],
    sessions: [],
    bookings: [],
    takenSlots: [],
    reviews: [],
  };
}

function loadDb(): DatabaseShape {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DB_FILE)) {
      const initial = emptyDb();
      fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf8');
      return initial;
    }
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseShape>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
      takenSlots: Array.isArray(parsed.takenSlots) ? parsed.takenSlots : [],
      reviews: Array.isArray(parsed.reviews) ? parsed.reviews : [],
    };
  } catch (err) {
    console.error('Failed to load DB, initializing fresh:', err);
    return emptyDb();
  }
}

let dbState = loadDb();

function saveDb() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(dbState, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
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
  const host = (req.headers['x-forwarded-host'] as string)?.split(',')[0] || req.get('host') || `localhost:${PORT}`;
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

function getAuthenticatedUser(req: express.Request): StoredUser | null {
  const header = req.headers.authorization || '';
  const bearer = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!bearer) return null;

  const tokenHash = sha256(bearer);
  const nowMs = Date.now();
  const session = dbState.sessions.find(
    (s) => s.tokenHash === tokenHash && new Date(s.expiresAt).getTime() > nowMs
  );
  if (!session) return null;
  return dbState.users.find((u) => u.userId === session.userId) || null;
}

function createSession(userId: string): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha256(rawToken);
  const now = new Date();
  const expires = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 30);

  dbState.sessions = dbState.sessions.filter(
    (s) => new Date(s.expiresAt).getTime() > now.getTime()
  );
  dbState.sessions.push({
    tokenHash,
    userId,
    createdAt: now.toISOString(),
    expiresAt: expires.toISOString(),
  });
  saveDb();
  return rawToken;
}

function isValidEmail(val: unknown): val is string {
  return typeof val === 'string' && val.length >= 5 && val.length <= 160 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(val.trim());
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/config-status', (_req, res) => {
    res.json({
      emailConfigured: Boolean(getTransporter()),
      adminEmail: ADMIN_APPROVAL_EMAIL,
    });
  });

  // --- Auth & Member ID Endpoints ---
  app.post('/api/auth/register', (req, res) => {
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
      res.status(400).json({ error: 'Capture your live photo (or upload a portrait) to create your Academy ID.' });
      return;
    }

    const existing = dbState.users.find((u) => u.email.toLowerCase() === email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists. Switch to Sign In.' });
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

    dbState.users.push(user);
    const token = createSession(user.userId);
    res.status(201).json({
      token,
      profile: publicProfile(user),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const body = req.body ?? {};
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!isValidEmail(email) || !password) {
      res.status(400).json({ error: 'Enter your registered email and password.' });
      return;
    }

    const user = dbState.users.find((u) => u.email.toLowerCase() === email);
    if (!user) {
      res.status(401).json({ error: 'No account found for this email. Switch to Sign Up to create your Academy ID.' });
      return;
    }

    const { hash } = hashPassword(password, user.passwordSalt);
    if (!safeEqualHex(hash, user.passwordHash)) {
      res.status(401).json({ error: 'Incorrect password. Please try again.' });
      return;
    }

    const token = createSession(user.userId);
    res.json({
      token,
      profile: publicProfile(user),
    });
  });

  app.get('/api/auth/me', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Not signed in.' });
      return;
    }
    res.json({ profile: publicProfile(user) });
  });

  app.post('/api/auth/logout', (req, res) => {
    const header = req.headers.authorization || '';
    const bearer = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (bearer) {
      const tokenHash = sha256(bearer);
      dbState.sessions = dbState.sessions.filter((s) => s.tokenHash !== tokenHash);
      saveDb();
    }
    res.json({ ok: true });
  });

  // --- Taken Court Slots (Non-PII) ---
  app.get('/api/slots', (req, res) => {
    const date = typeof req.query.date === 'string' ? req.query.date : '';
    const slots = dbState.takenSlots
      .filter((s) => (!date || s.date === date) && (s.status === 'pending' || s.status === 'approved'))
      .map(({ slotKey, date: d, court, hour, status }) => ({
        slotKey,
        date: d,
        court,
        hour,
        status,
      }));
    res.json({ slots });
  });

  // --- Bookings ---
  app.get('/api/bookings/mine', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const mine = dbState.bookings
      .filter((b) => b.userId === user.userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((b) => sanitizeBookingForUser(b, false));
    res.json({ bookings: mine });
  });

  app.get('/api/bookings/:id', (req, res) => {
    const bookingId = req.params.id;
    const tokenParam = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    const booking = dbState.bookings.find((b) => b.id === bookingId);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    if (tokenParam && safeEqualHex(tokenParam, booking.approvalToken)) {
      res.json({ booking: sanitizeBookingForUser(booking, false) });
      return;
    }

    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }
    const isAdmin = ADMIN_EMAILS.has(user.email.toLowerCase());
    if (booking.userId !== user.userId && !isAdmin) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    res.json({ booking: sanitizeBookingForUser(booking, false) });
  });

  app.get('/api/admin/bookings', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user || !ADMIN_EMAILS.has(user.email.toLowerCase())) {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    const all = [...dbState.bookings]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((b) => sanitizeBookingForUser(b, false));
    res.json({ bookings: all });
  });

  app.post('/api/bookings', async (req, res) => {
    const user = getAuthenticatedUser(req);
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
    const slotKeys = Array.isArray(body.slotKeys) ? body.slotKeys.filter((k: unknown) => typeof k === 'string') : [];
    const slotHours = Array.isArray(body.slotHours) ? body.slotHours.filter((h: unknown) => typeof h === 'number') : [];
    const category = typeof body.category === 'string' ? body.category.trim() : undefined;
    const preferredTime = typeof body.preferredTime === 'string' ? body.preferredTime.trim() : undefined;
    const amount = Number(body.amount);
    const baseAmount = Number(body.baseAmount);
    const discountPercent = Number(body.discountPercent || 0);
    const discountLabel = typeof body.discountLabel === 'string' ? body.discountLabel.trim() : undefined;
    const paymentMethod = body.paymentMethod === 'Cash' ? 'Cash' : 'UPI';
    const utr = typeof body.utr === 'string' ? body.utr.replace(/\D/g, '') : '';
    const associationId = typeof body.associationId === 'string' ? body.associationId.trim() : undefined;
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
    if (paymentMethod === 'UPI' && !/^\d{12}$/.test(utr)) {
      res.status(400).json({ error: 'Enter the exact 12-digit UTR number from your payment app.' });
      return;
    }
    if ((type === 'personal' || (type === 'membership' && (associationId || level))) && associationId) {
      if (level && !['State', 'National', 'International'].includes(level)) {
        res.status(400).json({ error: 'This programme requires State level or higher.' });
        return;
      }
    }

    if (type === 'court') {
      if (!date || !court || court < 1 || court > 6 || !slotKeys.length) {
        res.status(400).json({ error: 'Select a valid court, date, and time slot.' });
        return;
      }
      const conflict = slotKeys.find((sk: string) =>
        dbState.takenSlots.some((s) => s.slotKey === sk && (s.status === 'pending' || s.status === 'approved'))
      );
      if (conflict) {
        res.status(409).json({ error: 'One of the selected court slots was just reserved by another player. Please pick another slot.' });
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

    dbState.bookings.push(booking);

    if (type === 'court' && date && court) {
      slotKeys.forEach((slotKey: string, idx: number) => {
        dbState.takenSlots.push({
          slotKey,
          date,
          court,
          hour: slotHours[idx] ?? 8,
          bookingId,
          userId: user.userId,
          status: 'pending',
          createdAt: nowIso,
        });
      });
    }

    saveDb();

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
  });

  app.post('/api/bookings/:id/decision', (req, res) => {
    const bookingId = req.params.id;
    const body = req.body ?? {};
    const decision = body.decision === 'approve' ? 'approve' : body.decision === 'reject' ? 'reject' : null;
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 300) : '';

    if (!decision) {
      res.status(400).json({ error: 'Invalid decision.' });
      return;
    }

    const booking = dbState.bookings.find((b) => b.id === bookingId);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    const user = getAuthenticatedUser(req);
    const isAdminSession = Boolean(user && ADMIN_EMAILS.has(user.email.toLowerCase()));
    const hasValidToken = Boolean(token && safeEqualHex(token, booking.approvalToken));

    if (!isAdminSession && !hasValidToken) {
      res.status(403).json({ error: 'Admin permission or valid approval link token required.' });
      return;
    }

    if (booking.status !== 'pending') {
      res.json({ booking: sanitizeBookingForUser(booking, false) });
      return;
    }

    const nowIso = new Date().toISOString();
    booking.approvedBy = isAdminSession && user ? user.email : ADMIN_APPROVAL_EMAIL;
    booking.approvedAt = nowIso;
    booking.updatedAt = nowIso;

    if (decision === 'approve') {
      booking.status = 'approved';
      booking.receiptNumber = generateReceiptNumber();
      if (note) booking.adminNote = note;
      dbState.takenSlots.forEach((s) => {
        if (s.bookingId === booking.id) {
          s.status = 'approved';
        }
      });
    } else {
      booking.status = 'rejected';
      booking.adminNote = note || 'Payment could not be verified.';
      dbState.takenSlots = dbState.takenSlots.filter((s) => s.bookingId !== booking.id);
    }

    saveDb();
    res.json({ booking: sanitizeBookingForUser(booking, false) });
  });

  // --- Reviews ---
  app.get('/api/reviews', (_req, res) => {
    const reviews = [...dbState.reviews].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ reviews });
  });

  app.post('/api/reviews', (req, res) => {
    const user = getAuthenticatedUser(req);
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
    dbState.reviews.unshift(review);
    saveDb();
    res.status(201).json({ review });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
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
