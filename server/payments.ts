import crypto from 'crypto';

export const ALL_PLAYING_LEVELS = [
  'Beginner / Recreational',
  'District',
  'State',
  'National',
  'International',
] as const;

export const STATE_PLUS_LEVELS = ['State', 'National', 'International'] as const;

export type PlayingLevel = (typeof ALL_PLAYING_LEVELS)[number];

const COURT_RATES: Record<string, [number, number]> = {
  'General public': [300, 400],
  'Local resident': [250, 350],
  Family: [270, 360],
  'Veteran (50+)': [200, 300],
  Student: [220, 320],
};

const WEEKDAY_SLOTS: Record<number, { hours: number; multiplier: number }> = {
  8: { hours: 1, multiplier: 1 },
  9: { hours: 1, multiplier: 1 },
  20: { hours: 1, multiplier: 1 },
  21: { hours: 1, multiplier: 1 },
  22: { hours: 1, multiplier: 1 },
};

const WEEKEND_SLOTS: Record<number, { hours: number; multiplier: number }> = {
  7: { hours: 1, multiplier: 1 },
  8: { hours: 1, multiplier: 1 },
  9: { hours: 2, multiplier: 1.5 },
  20: { hours: 1, multiplier: 1 },
  21: { hours: 2, multiplier: 1.5 },
};

const PERSONAL_PACKAGES = [
  { label: 'Single session, 1 hour', price: 1000, eligibleForOffer: true },
  { label: '2 hours per week', price: 1900, eligibleForOffer: false },
  { label: '3 hours per week', price: 2700, eligibleForOffer: false },
  { label: '5 hours per week', price: 4250, eligibleForOffer: false },
];

const MEMBERSHIP_PLANS: Record<string, { price: number; needId: boolean }> = {
  'Beginner membership': { price: 1500, needId: false },
  'Intermediate membership': { price: 2200, needId: false },
  'Advanced membership': { price: 3200, needId: true },
  'Professional membership': { price: 9000, needId: true },
};

const OCCASIONS: Record<string, string> = {
  '01-01': 'New Year',
  '01-26': 'Republic Day',
  '08-15': 'Independence Day',
  '10-02': 'Gandhi Jayanti',
  '12-25': 'Christmas',
};

function isWeekendDate(dateStr: string): boolean {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const day = new Date(`${dateStr}T00:00:00`).getDay();
  return day === 0 || day === 6;
}

function getOfferForDate(dateStr?: string): { percent: number; label: string } {
  if (!dateStr || dateStr.length < 10) return { percent: 0, label: '' };
  const occasion = OCCASIONS[dateStr.slice(5)];
  if (occasion) return { percent: 29, label: `${occasion} offer` };
  if (isWeekendDate(dateStr)) return { percent: 15, label: 'Weekend special' };
  return { percent: 0, label: '' };
}

export function isValidPlayingLevel(level: string): boolean {
  return (ALL_PLAYING_LEVELS as readonly string[]).includes(level);
}

export function isStatePlusLevel(level: string): boolean {
  return (STATE_PLUS_LEVELS as readonly string[]).includes(level);
}

export function requiresStatePlus(type: string, title: string): boolean {
  if (type === 'personal') return true;
  if (type === 'membership') {
    const plan = MEMBERSHIP_PLANS[title];
    return Boolean(plan?.needId);
  }
  return false;
}

export interface ServerPriceResult {
  valid: boolean;
  error?: string;
  baseAmount: number;
  discountPercent: number;
  discountLabel?: string;
  amount: number;
}

/**
 * Authoritatively recalculates booking price on the server so clients
 * cannot tamper with payment amounts before Razorpay order creation.
 */
export function calculateServerBookingAmount(input: {
  type: string;
  title: string;
  summary: string;
  date?: string;
  court?: number;
  slotKeys: string[];
  slotHours: number[];
  category?: string;
}): ServerPriceResult {
  if (input.type === 'court') {
    if (!input.date || !/^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
      return { valid: false, error: 'Select a valid booking date.', baseAmount: 0, discountPercent: 0, amount: 0 };
    }
    if (!input.court || input.court < 1 || input.court > 6) {
      return { valid: false, error: 'Select a valid court (1–6).', baseAmount: 0, discountPercent: 0, amount: 0 };
    }
    if (!input.slotKeys.length || input.slotKeys.length !== input.slotHours.length) {
      return { valid: false, error: 'Select at least one valid court slot.', baseAmount: 0, discountPercent: 0, amount: 0 };
    }
    const rates = COURT_RATES[input.category || ''];
    if (!rates) {
      return { valid: false, error: 'Select a valid pricing category.', baseAmount: 0, discountPercent: 0, amount: 0 };
    }
    const slotMap = isWeekendDate(input.date) ? WEEKEND_SLOTS : WEEKDAY_SLOTS;
    const [morningRate, eveningRate] = rates;
    let baseTotal = 0;
    const seenHours = new Set<number>();
    for (let i = 0; i < input.slotHours.length; i++) {
      const h = input.slotHours[i];
      const def = slotMap[h];
      if (!def || seenHours.has(h)) {
        return { valid: false, error: 'One or more selected time slots are invalid.', baseAmount: 0, discountPercent: 0, amount: 0 };
      }
      if (input.court >= 5 && h >= 12) {
        return { valid: false, error: 'Courts 5 and 6 are open mornings only.', baseAmount: 0, discountPercent: 0, amount: 0 };
      }
      const expectedKey = `${input.date}_C${input.court}_H${h}`;
      if (input.slotKeys[i] !== expectedKey) {
        return { valid: false, error: 'Invalid court slot identifier.', baseAmount: 0, discountPercent: 0, amount: 0 };
      }
      seenHours.add(h);
      baseTotal += (h < 12 ? morningRate : eveningRate) * def.hours * def.multiplier;
    }
    const offer = getOfferForDate(input.date);
    const amount = Math.round(baseTotal * (1 - offer.percent / 100));
    return {
      valid: true,
      baseAmount: Math.round(baseTotal),
      discountPercent: offer.percent,
      discountLabel: offer.label || undefined,
      amount,
    };
  }

  if (input.type === 'personal') {
    const pkg = PERSONAL_PACKAGES.find((p) => input.summary.startsWith(p.label));
    if (!pkg) {
      return { valid: false, error: 'Select a valid personal training package.', baseAmount: 0, discountPercent: 0, amount: 0 };
    }
    const offer = pkg.eligibleForOffer ? getOfferForDate(input.date) : { percent: 0, label: '' };
    const amount = Math.round(pkg.price * (1 - offer.percent / 100));
    return {
      valid: true,
      baseAmount: pkg.price,
      discountPercent: offer.percent,
      discountLabel: offer.label || undefined,
      amount,
    };
  }

  if (input.type === 'membership') {
    const plan = MEMBERSHIP_PLANS[input.title];
    if (!plan) {
      return { valid: false, error: 'Select a valid academy membership plan.', baseAmount: 0, discountPercent: 0, amount: 0 };
    }
    return {
      valid: true,
      baseAmount: plan.price,
      discountPercent: 0,
      amount: plan.price,
    };
  }

  return { valid: false, error: 'Invalid booking type.', baseAmount: 0, discountPercent: 0, amount: 0 };
}

export interface RazorpayRuntimeConfig {
  enabled: boolean;
  keyId: string;
  keySecret: string;
  webhookSecret: string;
}

export function getRazorpayConfig(): RazorpayRuntimeConfig {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  return {
    enabled: keyId.length > 6 && keySecret.length > 6,
    keyId,
    keySecret,
    webhookSecret,
  };
}

function safeEqualHex(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

export function verifyRazorpaySignature(
  orderId: string,
  paymentId: string,
  signature: string,
  keySecret: string
): boolean {
  if (!orderId || !paymentId || !signature || !keySecret) return false;
  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return safeEqualHex(expected, signature);
}

export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signatureHeader: string,
  webhookSecret: string
): boolean {
  if (!rawBody || !signatureHeader || !webhookSecret) return false;
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');
  return safeEqualHex(expected, signatureHeader);
}

export interface RazorpayOrderResponse {
  id: string;
  amount: number;
  currency: string;
  receipt?: string;
  status?: string;
}

function buildBasicAuth(keyId: string, keySecret: string): string {
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64')}`;
}

export async function createRazorpayOrder(params: {
  keyId: string;
  keySecret: string;
  amountPaise: number;
  receipt: string;
  notes: Record<string, string>;
}): Promise<RazorpayOrderResponse> {
  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: buildBasicAuth(params.keyId, params.keySecret),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: params.amountPaise,
      currency: 'INR',
      receipt: params.receipt.slice(0, 40),
      payment_capture: 1,
      notes: params.notes,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Razorpay order creation failed (${res.status}): ${errText.slice(0, 200)}`);
  }

  return (await res.json()) as RazorpayOrderResponse;
}

export interface VerifiedRazorpayPayment {
  verified: boolean;
  reason?: string;
  paymentId?: string;
  method?: string;
  amountPaise?: number;
  status?: string;
}

/**
 * Queries Razorpay directly to confirm the payment truly succeeded,
 * matches the exact order ID, INR currency, and exact paise amount,
 * and is captured (auto-capturing if only authorized).
 */
export async function fetchAndVerifyRazorpayPayment(params: {
  keyId: string;
  keySecret: string;
  paymentId: string;
  expectedOrderId: string;
  expectedAmountPaise: number;
}): Promise<VerifiedRazorpayPayment> {
  const auth = buildBasicAuth(params.keyId, params.keySecret);
  const res = await fetch(
    `https://api.razorpay.com/v1/payments/${encodeURIComponent(params.paymentId)}`,
    {
      method: 'GET',
      headers: { Authorization: auth },
    }
  );

  if (!res.ok) {
    return { verified: false, reason: 'Could not verify payment with Razorpay servers.' };
  }

  let payment = (await res.json()) as {
    id?: string;
    order_id?: string;
    amount?: number;
    currency?: string;
    status?: string;
    method?: string;
  };

  if (payment.order_id !== params.expectedOrderId) {
    return { verified: false, reason: 'Payment does not match this checkout order.' };
  }
  if (payment.currency !== 'INR') {
    return { verified: false, reason: 'Invalid payment currency.' };
  }
  if (payment.amount !== params.expectedAmountPaise) {
    return { verified: false, reason: 'Paid amount does not match the booking total.' };
  }

  if (payment.status === 'authorized') {
    const capRes = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(params.paymentId)}/capture`,
      {
        method: 'POST',
        headers: {
          Authorization: auth,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: params.expectedAmountPaise,
          currency: 'INR',
        }),
      }
    );
    if (!capRes.ok) {
      return { verified: false, reason: 'Payment could not be captured by the gateway.' };
    }
    payment = (await capRes.json()) as typeof payment;
  }

  if (payment.status !== 'captured') {
    return {
      verified: false,
      reason: `Payment is not completed yet (status: ${payment.status || 'unknown'}).`,
    };
  }

  return {
    verified: true,
    paymentId: payment.id || params.paymentId,
    method: payment.method || 'upi',
    amountPaise: payment.amount,
    status: payment.status,
  };
}

export interface UtrValidationResult {
  valid: boolean;
  reason?: string;
  normalized: string;
}

/**
 * Legacy format validator retained for defensive checks.
 * Manual UTR submission is disabled for booking creation to prevent fake payments.
 */
export function validateUtrFormat(raw: string): UtrValidationResult {
  const normalized = (raw || '').replace(/\D/g, '');
  if (normalized.length !== 12) {
    return {
      valid: false,
      normalized,
      reason: 'UPI UTR / RRN must be exactly 12 digits.',
    };
  }
  if (/^00/.test(normalized)) {
    return { valid: false, normalized, reason: 'UTR cannot start with 00.' };
  }
  if (/^(\d)\1{11}$/.test(normalized)) {
    return { valid: false, normalized, reason: 'All digits cannot be the same.' };
  }
  if (
    /^(\d{2})\1{5}$/.test(normalized) ||
    /^(\d{3})\1{3}$/.test(normalized) ||
    /^(\d{4})\1{2}$/.test(normalized) ||
    /^(\d{6})\1{1}$/.test(normalized)
  ) {
    return { valid: false, normalized, reason: 'Repeating number pattern detected.' };
  }
  const uniqueDigits = new Set(normalized.split('')).size;
  if (uniqueDigits < 4) {
    return { valid: false, normalized, reason: 'Invalid transaction ID entropy.' };
  }
  return { valid: true, normalized };
}
