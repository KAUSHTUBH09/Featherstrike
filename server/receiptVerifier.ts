import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';

export const EXPECTED_UPI_ID = (process.env.ACADEMY_UPI_ID || '7878007433.wallet@phonepe')
  .trim()
  .toLowerCase();

export const EXPECTED_UPI_PHONE = '7878007433';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BYTES = 1_500_000; // 1.5 MB decoded limit (client compresses to ~150-350 KB)

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey = '';

export function isReceiptVerifierConfigured(): boolean {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  return Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!isReceiptVerifierConfigured()) {
    throw new ReceiptVerifyError(
      'AI receipt verification is unavailable because GEMINI_API_KEY is not configured on the server.',
      503
    );
  }
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedApiKey = apiKey;
  }
  return cachedClient;
}

export class ReceiptVerifyError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = 'ReceiptVerifyError';
    this.status = status;
  }
}

export interface ParsedReceiptImage {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  ext: 'jpg' | 'png' | 'webp';
  base64Data: string;
  buffer: Buffer;
  sha256: string;
}

export function parseAndValidateReceiptImage(dataUrl: string): ParsedReceiptImage {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    throw new ReceiptVerifyError(
      'Upload a valid payment receipt screenshot (JPG, PNG, or WebP image).',
      400
    );
  }

  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    throw new ReceiptVerifyError(
      'Invalid image format. Please upload a JPG, PNG, or WebP screenshot.',
      400
    );
  }

  const rawMime = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  if (!ALLOWED_MIME_TYPES.has(rawMime)) {
    throw new ReceiptVerifyError('Only JPG, PNG, or WebP screenshots are accepted.', 400);
  }

  const base64Data = match[2];
  const buffer = Buffer.from(base64Data, 'base64');
  if (buffer.length < 4000) {
    throw new ReceiptVerifyError(
      'Screenshot file is too small or blank. Upload the full payment receipt screenshot.',
      400
    );
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new ReceiptVerifyError(
      'Screenshot file is too large (max 1.5 MB). Please upload a standard screenshot.',
      400
    );
  }

  // Verify magic bytes so renamed non-image files cannot pass
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng =
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  const isWebp =
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  if (
    (rawMime === 'image/jpeg' && !isJpeg) ||
    (rawMime === 'image/png' && !isPng) ||
    (rawMime === 'image/webp' && !isWebp)
  ) {
    throw new ReceiptVerifyError(
      'Image content does not match its file type. Upload an uncorrupted screenshot.',
      400
    );
  }

  const mimeType = rawMime as 'image/jpeg' | 'image/png' | 'image/webp';
  const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

  return { mimeType, ext, base64Data, buffer, sha256 };
}

export interface ReceiptAiAnalysis {
  isPaymentReceipt: boolean;
  status: 'success' | 'pending' | 'failed' | 'unknown';
  amountFound: number | null;
  upiIdFound: string | null;
  payeeNameFound: string | null;
  utrFound: string | null;
  dateTimeFound: string | null;
  appDetected: string | null;
  looksTampered: boolean;
  rejectionReason: string | null;
}

export interface ReceiptCheckItem {
  key: string;
  label: string;
  passed: boolean;
  detail: string;
}

export async function analyzeReceiptWithGemini(
  image: ParsedReceiptImage,
  expectedAmountINR: number
): Promise<ReceiptAiAnalysis> {
  const ai = getGeminiClient();

  const prompt = `Inspect this uploaded image carefully to verify whether it is a genuine Indian UPI payment receipt screenshot sent to "${EXPECTED_UPI_ID}" for exactly ₹${expectedAmountINR}.

Extract strictly what is visibly printed in the image. Never guess or fabricate a UPI ID, amount, or UTR number that is not clearly visible.
Check carefully for signs of digital editing or tampering (mismatched fonts, misaligned numbers, pasted text boxes, overlaid status icons, cropped fake slips, blank/non-receipt photos, or chat messages instead of an official app receipt).

Rules for status:
- "success" ONLY if the receipt clearly shows Completed / Payment Successful / Paid / Money Sent.
- "pending" if it says Processing, Pending, or Awaiting bank confirmation.
- "failed" if it says Failed, Declined, Cancelled, or Reversed.
- "unknown" otherwise.

Rules for upiIdFound:
- Extract the EXACT recipient UPI ID / VPA string visible (for example "${EXPECTED_UPI_ID}"). If only masked or not visible, return null.

Rules for utrFound:
- Extract the 12-digit UTR / UPI Ref No / RRN if clearly visible (digits only). Otherwise return null.

Return strictly valid JSON matching the schema.`;

  let rawText = '';
  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: [
        {
          type: 'image',
          mime_type: image.mimeType,
          data: image.base64Data,
        },
        {
          type: 'text',
          text: prompt,
        },
      ],
      system_instruction:
        'You are a strict Indian UPI payment receipt fraud verifier for a sports academy. Accuracy is critical: reject blurry, incomplete, edited, wrong-recipient, wrong-amount, or non-receipt images.',
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            isPaymentReceipt: { type: 'boolean' },
            status: { type: 'string', enum: ['success', 'pending', 'failed', 'unknown'] },
            amountFound: { type: ['number', 'null'] },
            upiIdFound: { type: ['string', 'null'] },
            payeeNameFound: { type: ['string', 'null'] },
            utrFound: { type: ['string', 'null'] },
            dateTimeFound: { type: ['string', 'null'] },
            appDetected: { type: ['string', 'null'] },
            looksTampered: { type: 'boolean' },
            rejectionReason: { type: ['string', 'null'] },
          },
          required: [
            'isPaymentReceipt',
            'status',
            'amountFound',
            'upiIdFound',
            'payeeNameFound',
            'utrFound',
            'dateTimeFound',
            'appDetected',
            'looksTampered',
            'rejectionReason',
          ],
        },
      },
      store: false,
    });

    rawText = (interaction.output_text || '').trim();
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'AI verification service error.';
    if (/PERMISSION_DENIED|API_KEY_INVALID|403/i.test(msg)) {
      throw new ReceiptVerifyError(
        'Receipt verification service rejected the API key. Check GEMINI_API_KEY in Settings > Secrets.',
        503
      );
    }
    if (/RESOURCE_EXHAUSTED|429/i.test(msg)) {
      throw new ReceiptVerifyError(
        'Receipt verifier is busy right now. Please wait a few seconds and retry.',
        429
      );
    }
    throw new ReceiptVerifyError(
      'Could not reach the receipt verification service. Please try again in a moment.',
      502
    );
  }

  if (!rawText) {
    throw new ReceiptVerifyError(
      'Receipt verifier returned an empty result. Please upload a clearer screenshot.',
      502
    );
  }

  try {
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned) as Partial<ReceiptAiAnalysis>;
    const normalizedStatus =
      parsed.status === 'success' || parsed.status === 'pending' || parsed.status === 'failed'
        ? parsed.status
        : 'unknown';
    const amountVal =
      typeof parsed.amountFound === 'number' && Number.isFinite(parsed.amountFound)
        ? parsed.amountFound
        : null;
    const utrDigits =
      typeof parsed.utrFound === 'string'
        ? parsed.utrFound.replace(/\D/g, '')
        : '';

    return {
      isPaymentReceipt: Boolean(parsed.isPaymentReceipt),
      status: normalizedStatus,
      amountFound: amountVal,
      upiIdFound:
        typeof parsed.upiIdFound === 'string' && parsed.upiIdFound.trim()
          ? parsed.upiIdFound.trim()
          : null,
      payeeNameFound:
        typeof parsed.payeeNameFound === 'string' && parsed.payeeNameFound.trim()
          ? parsed.payeeNameFound.trim()
          : null,
      utrFound: utrDigits.length >= 10 && utrDigits.length <= 16 ? utrDigits : null,
      dateTimeFound:
        typeof parsed.dateTimeFound === 'string' && parsed.dateTimeFound.trim()
          ? parsed.dateTimeFound.trim()
          : null,
      appDetected:
        typeof parsed.appDetected === 'string' && parsed.appDetected.trim()
          ? parsed.appDetected.trim()
          : null,
      looksTampered: Boolean(parsed.looksTampered),
      rejectionReason:
        typeof parsed.rejectionReason === 'string' && parsed.rejectionReason.trim()
          ? parsed.rejectionReason.trim()
          : null,
    };
  } catch {
    throw new ReceiptVerifyError(
      'Could not read receipt details cleanly. Please upload a sharp, uncropped screenshot.',
      502
    );
  }
}

export function evaluateReceiptChecks(params: {
  analysis: ReceiptAiAnalysis;
  expectedAmountINR: number;
  duplicateScreenshot: boolean;
  duplicateUtr: boolean;
}): { allPassed: boolean; checks: ReceiptCheckItem[]; summaryError?: string } {
  const { analysis, expectedAmountINR, duplicateScreenshot, duplicateUtr } = params;

  const foundUpiLower = (analysis.upiIdFound || '').toLowerCase().replace(/\s+/g, '');
  const expectedLower = EXPECTED_UPI_ID.toLowerCase().replace(/\s+/g, '');
  const upiExactMatch = foundUpiLower.includes(expectedLower);

  const amountExactMatch =
    analysis.amountFound !== null && Math.abs(analysis.amountFound - expectedAmountINR) < 0.01;

  const checks: ReceiptCheckItem[] = [
    {
      key: 'receipt',
      label: 'Genuine UPI payment receipt',
      passed: analysis.isPaymentReceipt,
      detail: analysis.isPaymentReceipt
        ? `Detected ${analysis.appDetected || 'UPI app'} receipt`
        : 'Image does not look like a UPI payment receipt.',
    },
    {
      key: 'status',
      label: 'Payment status is Successful',
      passed: analysis.status === 'success',
      detail:
        analysis.status === 'success'
          ? 'Marked Completed / Successful'
          : `Receipt status is "${analysis.status}" (must be Completed / Successful).`,
    },
    {
      key: 'upi_id',
      label: `Recipient UPI ID matches ${EXPECTED_UPI_ID}`,
      passed: upiExactMatch,
      detail: upiExactMatch
        ? `Found ${EXPECTED_UPI_ID}`
        : analysis.upiIdFound
        ? `Found "${analysis.upiIdFound}" instead of ${EXPECTED_UPI_ID}`
        : `UPI ID "${EXPECTED_UPI_ID}" is not visible in this screenshot. Share the full transaction details screen.`,
    },
    {
      key: 'amount',
      label: `Amount matches ₹${expectedAmountINR.toLocaleString('en-IN')}`,
      passed: amountExactMatch,
      detail: amountExactMatch
        ? `Matched ₹${expectedAmountINR.toLocaleString('en-IN')}`
        : analysis.amountFound !== null
        ? `Receipt shows ₹${analysis.amountFound.toLocaleString('en-IN')} instead of ₹${expectedAmountINR.toLocaleString('en-IN')}.`
        : 'Payment amount is not clearly visible.',
    },
    {
      key: 'authenticity',
      label: 'No signs of editing or tampering',
      passed: !analysis.looksTampered,
      detail: !analysis.looksTampered
        ? 'Layout and text appear consistent'
        : analysis.rejectionReason || 'Receipt appears edited, pasted, or altered.',
    },
    {
      key: 'unique',
      label: 'Unique receipt (never used before)',
      passed: !duplicateScreenshot && !duplicateUtr,
      detail: duplicateScreenshot
        ? 'This exact screenshot has already been used for another booking.'
        : duplicateUtr
        ? `UTR ${analysis.utrFound} has already been used for another booking.`
        : analysis.utrFound
        ? `Unique UTR ${analysis.utrFound}`
        : 'Screenshot fingerprint is unique',
    },
  ];

  const firstFailed = checks.find((c) => !c.passed);
  return {
    allPassed: !firstFailed,
    checks,
    summaryError: firstFailed ? firstFailed.detail : undefined,
  };
}

/**
 * Confinement-safe disk store for verified payment receipt proof screenshots
 * and SHA-256 anti-duplicate fingerprints (works cleanly with zero Supabase migrations).
 */
export class ReceiptProofStorage {
  private readonly baseDir: string;
  private readonly hashFilePath: string;
  private readonly knownHashes = new Set<string>();

  constructor(rootDir: string) {
    this.baseDir = path.resolve(rootDir, 'data', 'receipts');
    this.hashFilePath = path.resolve(rootDir, 'data', 'receipt-hashes.json');
    try {
      fs.mkdirSync(this.baseDir, { recursive: true });
      if (fs.existsSync(this.hashFilePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.hashFilePath, 'utf8'));
        if (Array.isArray(parsed)) {
          for (const h of parsed) {
            if (typeof h === 'string' && /^[a-f0-9]{64}$/.test(h)) {
              this.knownHashes.add(h);
            }
          }
        }
      }
    } catch {
      // Safe fallback to in-memory tracking if read-only fs
    }
  }

  hasHash(sha256: string): boolean {
    return this.knownHashes.has(sha256);
  }

  recordHash(sha256: string): void {
    this.knownHashes.add(sha256);
    try {
      fs.mkdirSync(path.dirname(this.hashFilePath), { recursive: true });
      fs.writeFileSync(this.hashFilePath, JSON.stringify(Array.from(this.knownHashes)), 'utf8');
    } catch {
      // Continue safely in memory
    }
  }

  private resolveSafeBookingPath(bookingId: string, ext: 'jpg' | 'png' | 'webp'): string {
    const safeId = bookingId.replace(/[^A-Za-z0-9_-]/g, '');
    if (!safeId || safeId !== bookingId) {
      throw new ReceiptVerifyError('Invalid booking identifier.', 400);
    }
    const target = path.resolve(this.baseDir, `${safeId}.${ext}`);
    if (!target.startsWith(this.baseDir + path.sep)) {
      throw new ReceiptVerifyError('Invalid receipt path.', 400);
    }
    return target;
  }

  saveProof(bookingId: string, image: ParsedReceiptImage): void {
    const target = this.resolveSafeBookingPath(bookingId, image.ext);
    try {
      fs.mkdirSync(this.baseDir, { recursive: true });
      fs.writeFileSync(target, image.buffer);
    } catch (err) {
      console.warn('Could not persist receipt screenshot to disk:', err);
    }
    this.recordHash(image.sha256);
  }

  findProofFile(bookingId: string): { filePath: string; mimeType: string } | null {
    const candidates: Array<{ ext: 'jpg' | 'png' | 'webp'; mimeType: string }> = [
      { ext: 'jpg', mimeType: 'image/jpeg' },
      { ext: 'png', mimeType: 'image/png' },
      { ext: 'webp', mimeType: 'image/webp' },
    ];
    for (const c of candidates) {
      try {
        const p = this.resolveSafeBookingPath(bookingId, c.ext);
        if (fs.existsSync(p)) {
          return { filePath: p, mimeType: c.mimeType };
        }
      } catch {
        return null;
      }
    }
    return null;
  }
}
