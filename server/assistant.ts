import { GoogleGenAI } from '@google/genai';
import {
  ACADEMY_CONFIG,
  SLOTS,
  formatSlotLabel,
  getOfferForDate,
  isWeekendDate,
  makeSlotKey,
} from '../src/lib/constants';
import { StoredBooking, StoredSlot, StoredUser } from './store';

export interface AssistantMessage {
  role: 'user' | 'assistant';
  content: string;
}

export class AssistantError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.name = 'AssistantError';
    this.status = status;
  }
}

let cachedClient: GoogleGenAI | null = null;
let cachedAudioClient: GoogleGenAI | null = null;
let cachedApiKey = '';

export type AssistantVoiceId = 'Charon' | 'Fenrir';

export function isGeminiConfigured(): boolean {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  return Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!isGeminiConfigured()) {
    throw new AssistantError(
      'The AI assistant needs a Gemini API key configured in Settings > Secrets (or GEMINI_API_KEY in Render Environment Variables).',
      503
    );
  }
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedAudioClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedApiKey = apiKey;
  }
  return cachedClient;
}

function getAudioGeminiClient(): GoogleGenAI {
  getGeminiClient();
  if (!cachedAudioClient) {
    throw new AssistantError('Voice engine is not initialized.', 503);
  }
  return cachedAudioClient;
}

function getIndiaTodayDate(): Date {
  const now = new Date();
  const istStr = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  return new Date(`${istStr}T00:00:00`);
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDayName(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function buildTargetDates(latestUserMessage: string): string[] {
  const base = getIndiaTodayDate();
  const dates: string[] = [];
  for (let i = 0; i < 7; i++) {
    const next = new Date(base);
    next.setDate(base.getDate() + i);
    dates.push(toIsoDate(next));
  }

  // Also include any explicit YYYY-MM-DD dates mentioned by the user (max 3 extra)
  const matches = latestUserMessage.match(/\b20\d{2}-\d{2}-\d{2}\b/g) || [];
  let added = 0;
  for (const m of matches) {
    if (!dates.includes(m) && added < 3) {
      const parsed = new Date(`${m}T00:00:00`);
      if (!Number.isNaN(parsed.getTime())) {
        dates.push(m);
        added++;
      }
    }
  }
  return dates;
}

function buildAvailabilitySnapshot(dates: string[], slots: StoredSlot[]): string {
  const takenMap = new Map<string, StoredSlot>();
  for (const s of slots) {
    takenMap.set(s.slotKey, s);
  }

  const lines: string[] = [];
  for (const dateStr of dates) {
    const weekend = isWeekendDate(dateStr);
    const offer = getOfferForDate(dateStr);
    const slotDefs = [...SLOTS[weekend ? 'weekend' : 'weekday'].am, ...SLOTS[weekend ? 'weekend' : 'weekday'].pm];
    const offerText = offer.percent > 0 ? ` | Offer: ${offer.label} (${offer.percent}% off)` : ' | No special offer';
    lines.push(`- ${dateStr} (${formatDayName(dateStr)}, ${weekend ? 'Weekend' : 'Weekday'}${offerText}):`);

    for (const def of slotDefs) {
      const label = formatSlotLabel(def.hour, def.hours);
      const freeCourts: number[] = [];
      const pendingCourts: number[] = [];
      const bookedCourts: number[] = [];

      for (let court = 1; court <= 6; court++) {
        const key = makeSlotKey(dateStr, court, def.hour);
        const rec = takenMap.get(key);
        if (!rec) {
          freeCourts.push(court);
        } else if (rec.status === 'pending') {
          pendingCourts.push(court);
        } else {
          bookedCourts.push(court);
        }
      }

      const parts: string[] = [];
      parts.push(freeCourts.length ? `Free: C${freeCourts.join(', C')}` : 'Free: NONE');
      if (pendingCourts.length) parts.push(`Pending approval: C${pendingCourts.join(', C')}`);
      if (bookedCourts.length) parts.push(`Booked: C${bookedCourts.join(', C')}`);
      const multNote = def.multiplier > 1 ? ` [${def.hours}h session, ${def.multiplier}x base price]` : '';
      lines.push(`  • ${label}${multNote} → ${parts.join(' | ')}`);
    }
  }
  return lines.join('\n');
}

function buildMemberBookingsSnapshot(bookings: StoredBooking[]): string {
  if (bookings.length === 0) {
    return 'This member has not submitted any bookings or membership requests yet.';
  }
  return bookings.slice(0, 15).map((b) => {
    const receipt = b.receiptNumber ? ` | Receipt: ${b.receiptNumber}` : '';
    const note = b.adminNote ? ` | Admin note: "${b.adminNote}"` : '';
    const pay = b.paymentMethod === 'UPI' ? `UPI${b.utr ? ` (UTR ending ${b.utr.slice(-4)})` : ''}` : 'Cash on arrival';
    return `- [${b.status.toUpperCase()}] ${b.title} — ${b.summary} | ₹${b.amount} | ${pay}${receipt}${note} | Ref: ${b.id}`;
  }).join('\n');
}

function buildSystemInstruction(
  user: StoredUser,
  userBookings: StoredBooking[],
  allSlots: StoredSlot[],
  latestUserMessage: string
): string {
  const ratesText = Object.entries(ACADEMY_CONFIG.rates)
    .map(([category, [am, pm]]) => `  • ${category}: ₹${am} morning (AM) / ₹${pm} evening (PM)`)
    .join('\n');

  const personalText = ACADEMY_CONFIG.personal
    .map((p) => `  • ${p.label}: ₹${p.price}${p.eligibleForOffer ? ' (eligible for weekend/occasion offers)' : ''}`)
    .join('\n');

  const plansText = ACADEMY_CONFIG.plans
    .map(
      (p) =>
        `  • ${p.name}: ₹${p.price}/month — ${p.features.join('; ')}${
          p.needId ? ' [Requires Association ID & State level or higher]' : ''
        }`
    )
    .join('\n');

  const occasionsText = Object.entries(ACADEMY_CONFIG.occasions)
    .map(([md, label]) => `${label} (${md})`)
    .join(', ');

  const targetDates = buildTargetDates(latestUserMessage);
  const availability = buildAvailabilitySnapshot(targetDates, allSlots);
  const myBookings = buildMemberBookingsSnapshot(userBookings);
  const todayStr = targetDates[0];

  return `You are **Featherstrike Coach AI**, the friendly, knowledgeable assistant inside **${ACADEMY_CONFIG.name}**.
Today's date (India time, IST) is ${todayStr} (${formatDayName(todayStr)}).

Your job:
1. Help members with **anything** about Featherstrike Badminton Academy — live court slot availability, booking prices & discounts, personal coaching, academy plans, their own booking status/receipts, payment & admin approval steps, and general badminton questions (rules, grip, footwork, rackets, warm-ups, drills, fitness).
2. Always answer using the **live academy data** provided below when asked about free/booked slots, prices, discounts, or this member's bookings. Never invent fake bookings, fake receipt numbers, or fake free slots.
3. Keep answers clear, warm, concise, and easy to scan. Use short bullet points for slot lists or plan comparisons. Avoid unnecessary filler.
4. For privacy, only discuss the currently signed-in member's own bookings below — never reveal or guess anyone else's personal details.
5. Remind members politely when helpful that you can't complete payments or approve bookings directly in chat — they can select their slot/plan on the page, pay via PhonePe UPI or Cash, and once the admin approves in the Admin Portal they immediately receive a **"Congratulations! Welcome to Featherstrike Badminton Academy!"** pop-up and printable receipt.

### Academy Facts
- Name: ${ACADEMY_CONFIG.name}
- Address: ${ACADEMY_CONFIG.address}
- Contact Phone: ${ACADEMY_CONFIG.phoneDisplay}
- Courts: 6 indoor synthetic courts (C1–C6), sessions from 5 AM daily.
- Payment: PhonePe UPI (12-digit UTR required) or Cash on arrival. Every booking goes to Admin verification before approval.
- Offers (do not combine): Weekend special = **15% off** (Sat & Sun, court bookings & single 1-hour personal session); Occasion offer = **29% off** on ${occasionsText}.

### Court Rates (per base slot)
${ratesText}
(On weekends, the 9–11 AM and 9–11 PM 2-hour slots use a 1.5× multiplier before applying the 15% Weekend special or 29% Occasion offer.)

### Personal Training Packages
${personalText}
Available coaching timings: ${ACADEMY_CONFIG.personalTimes.join(', ')}.

### Academy Membership Plans (Monthly)
${plansText}

### Currently Signed-In Member
- Name: ${user.name}
- Member ID: ${user.memberId}

### This Member's Bookings & Requests
${myBookings}

### Live Court Slot Availability (Next 7 Days + Requested Dates)
${availability}`;
}

export async function runAssistantChat(params: {
  user: StoredUser;
  userBookings: StoredBooking[];
  allSlots: StoredSlot[];
  messages: AssistantMessage[];
}): Promise<string> {
  const ai = getGeminiClient();
  const trimmed = params.messages
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim().length > 0)
    .slice(-12)
    .map((m) => ({ role: m.role, content: m.content.trim().slice(0, 1200) }));

  if (trimmed.length === 0 || trimmed[trimmed.length - 1].role !== 'user') {
    throw new AssistantError('Please enter a message to ask Featherstrike Coach AI.', 400);
  }

  const latestUserMessage = trimmed[trimmed.length - 1].content;
  const systemInstruction = buildSystemInstruction(
    params.user,
    params.userBookings,
    params.allSlots,
    latestUserMessage
  );

  // Build stateless multi-turn input array for Interactions API (store: false)
  const input =
    trimmed.length === 1
      ? latestUserMessage
      : trimmed.map((m) =>
          m.role === 'user'
            ? { type: 'user_input' as const, content: [{ type: 'text' as const, text: m.content }] }
            : { type: 'model_output' as const, content: [{ type: 'text' as const, text: m.content }] }
        );

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        throw new AssistantError('The assistant returned an empty response. Please try again.', 502);
      }
      return reply;
    } catch (err) {
      lastError = err;
      if (err instanceof AssistantError) throw err;

      const msg = err instanceof Error ? err.message : String(err);
      const lower = msg.toLowerCase();

      if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('invalid api key')) {
        throw new AssistantError(
          'Your Gemini API key appears invalid or lacks permission. Please check it in Settings > Secrets.',
          403
        );
      }
      if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
        throw new AssistantError(
          'The AI assistant is temporarily busy due to rate limits. Please wait a moment and try again.',
          429
        );
      }

      if (attempt === 0 && (lower.includes('503') || lower.includes('500') || lower.includes('unavailable') || lower.includes('timeout'))) {
        await new Promise((r) => setTimeout(r, 600));
        continue;
      }
      break;
    }
  }

  console.error('Gemini assistant error:', lastError);
  throw new AssistantError('Could not reach the AI assistant right now. Please try again shortly.', 502);
}

function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^[\s•*-]+\s*/gm, '')
    .replace(/₹\s*/g, 'rupees ')
    .replace(/\|/g, ', ')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 750);
}

export async function synthesizeAssistantSpeech(params: {
  text: string;
  voice?: AssistantVoiceId;
}): Promise<{ audioBase64: string; mimeType: string; voice: AssistantVoiceId }> {
  const voice: AssistantVoiceId = params.voice === 'Fenrir' ? 'Fenrir' : 'Charon';
  const spokenText = cleanTextForSpeech(params.text || '');
  if (!spokenText) {
    throw new AssistantError('No readable text provided for voice synthesis.', 400);
  }

  const audioAi = getAudioGeminiClient();
  const stylePrompt =
    voice === 'Fenrir'
      ? 'Very deep, dark, powerful, commanding male bass voice with cinematic gravitas. Slow, deliberate, authoritative pacing like an elite championship arena commander.'
      : 'Deep, dark, calm, velvety male baritone voice with rich low-end resonance. Composed, authoritative, and crystal-clear like a flagship luxury AI concierge.';

  try {
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: spokenText,
          annotations: [
            {
              type: 'speech_metadata',
              style: stylePrompt,
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: 'en-US',
            voice,
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      throw new AssistantError('Voice synthesizer returned no audio.', 502);
    }
    return {
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
      voice,
    };
  } catch (err) {
    if (err instanceof AssistantError) throw err;
    const msg = err instanceof Error ? err.message : String(err);
    const lower = msg.toLowerCase();
    if (lower.includes('api_key_invalid') || lower.includes('permission_denied')) {
      throw new AssistantError(
        'Voice engine key is invalid or missing permission. Check Settings > Secrets.',
        403
      );
    }
    if (lower.includes('resource_exhausted') || lower.includes('429')) {
      throw new AssistantError(
        'Voice synthesis is briefly rate limited. Please retry in a moment.',
        429
      );
    }
    console.error('Gemini TTS error:', err);
    throw new AssistantError('Could not generate voice audio right now.', 502);
  }
}

export async function synthesizeWelcomeSpeech(params: {
  name?: string;
  isSignup?: boolean;
}): Promise<{ audioBase64: string; mimeType: string; text: string }> {
  const rawName = (params.name || '').trim().split(/\s+/)[0] || '';
  const safeName = rawName.replace(/[^a-zA-Z'-]/g, '').slice(0, 24);
  const greetingName = safeName ? `, ${safeName}` : '';

  const text = params.isSignup
    ? `Welcome to Featherstrike Badminton Academy${greetingName}. Your membership is now active. Please take a moment to explore our tournament courts, personal coaching programs, and exclusive member offers. We are delighted to have you with us.`
    : `Welcome back to Featherstrike Badminton Academy${greetingName}. Please explore our live court schedules, personal coaching sessions, and latest member offers. Enjoy your time at the academy.`;

  const audioAi = getAudioGeminiClient();

  try {
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text,
          annotations: [
            {
              type: 'speech_metadata',
              style:
                'Warm, graceful, articulate, and fluent female voice with refined professional hospitality tone. Natural rhythmic phrasing, gentle welcoming smile in the voice, crystal-clear enunciation like a luxury flagship academy concierge.',
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: 'en-US',
            voice: 'Kore',
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      throw new AssistantError('Welcome voice synthesizer returned no audio.', 502);
    }

    return {
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
      text,
    };
  } catch (err) {
    if (err instanceof AssistantError) throw err;
    console.error('Gemini welcome TTS error:', err);
    throw new AssistantError('Could not generate welcome voice right now.', 502);
  }
}
