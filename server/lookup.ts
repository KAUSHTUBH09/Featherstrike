import {
  ACADEMY_CONFIG,
  SLOTS,
  formatSlotLabel,
  getOfferForDate,
  isWeekendDate,
  makeSlotKey,
} from '../src/lib/constants';
import { StoredBooking, StoredSlot, StoredUser } from './store';

function getIndiaToday(): Date {
  const istStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  return new Date(`${istStr}T00:00:00`);
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDays(base: Date, days: number): Date {
  const next = new Date(base);
  next.setDate(base.getDate() + days);
  return next;
}

function formatDayLabel(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

const MONTH_MAP: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

const WEEKDAY_MAP: Record<string, number> = {
  sunday: 0, sun: 0,
  monday: 1, mon: 1,
  tuesday: 2, tue: 2, tues: 2,
  wednesday: 3, wed: 3,
  thursday: 4, thu: 4, thurs: 4,
  friday: 5, fri: 5,
  saturday: 6, sat: 6,
};

function parseRequestedDates(text: string): string[] {
  const q = text.toLowerCase();
  const today = getIndiaToday();
  const dates: string[] = [];

  const pushUnique = (iso: string) => {
    if (!dates.includes(iso)) dates.push(iso);
  };

  // Explicit YYYY-MM-DD
  const isoMatches = q.match(/\b20\d{2}-\d{2}-\d{2}\b/g) || [];
  for (const iso of isoMatches) {
    const parsed = new Date(`${iso}T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) pushUnique(iso);
  }

  // DD Mon or Mon DD
  const dMon = q.match(/\b(\d{1,2})\s+(jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)\b/);
  const monD = q.match(/\b(jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)\s+(\d{1,2})\b/);
  if (dMon || monD) {
    const dayNum = Number(dMon ? dMon[1] : monD![2]);
    const monthName = dMon ? dMon[2] : monD![1];
    const monthIdx = MONTH_MAP[monthName];
    if (monthIdx !== undefined && dayNum >= 1 && dayNum <= 31) {
      let year = today.getFullYear();
      let candidate = new Date(year, monthIdx, dayNum);
      if (candidate.getTime() < addDays(today, -1).getTime()) {
        candidate = new Date(year + 1, monthIdx, dayNum);
      }
      if (candidate.getMonth() === monthIdx) pushUnique(toIsoDate(candidate));
    }
  }

  if (/\bday after tomorrow\b/.test(q)) {
    pushUnique(toIsoDate(addDays(today, 2)));
  } else if (/\btomorrow\b|\btmrw\b/.test(q)) {
    pushUnique(toIsoDate(addDays(today, 1)));
  }
  if (/\btoday\b|\btonight\b|\bnow\b/.test(q)) {
    pushUnique(toIsoDate(today));
  }
  if (/\bweekend\b/.test(q)) {
    for (let i = 0; i < 7; i++) {
      const d = addDays(today, i);
      if (d.getDay() === 0 || d.getDay() === 6) pushUnique(toIsoDate(d));
    }
  }
  if (/\bnext week\b|\bthis week\b|\ball days\b|\bupcoming\b/.test(q)) {
    for (let i = 0; i < 4; i++) pushUnique(toIsoDate(addDays(today, i)));
  }

  // Named weekday (next occurrence within 7 days)
  for (const [name, targetDay] of Object.entries(WEEKDAY_MAP)) {
    if (new RegExp(`\\b${name}\\b`).test(q)) {
      const diff = (targetDay - today.getDay() + 7) % 7;
      pushUnique(toIsoDate(addDays(today, diff)));
    }
  }

  if (dates.length === 0) pushUnique(toIsoDate(today));
  return dates.slice(0, 4);
}

function formatSlotAvailability(
  dateStr: string,
  slots: StoredSlot[],
  opts: { period: 'all' | 'am' | 'pm'; courtFilter: number | null }
): string {
  const takenMap = new Map<string, StoredSlot>();
  for (const s of slots) takenMap.set(s.slotKey, s);

  const weekend = isWeekendDate(dateStr);
  const offer = getOfferForDate(dateStr);
  const daySlots = SLOTS[weekend ? 'weekend' : 'weekday'];
  const defs =
    opts.period === 'am'
      ? daySlots.am
      : opts.period === 'pm'
      ? daySlots.pm
      : [...daySlots.am, ...daySlots.pm];

  const headerParts = [
    `**${formatDayLabel(dateStr)}** (${weekend ? 'Weekend' : 'Weekday'})`,
  ];
  if (offer.percent > 0) {
    headerParts.push(`Offer: **${offer.label} (${offer.percent}% off)**`);
  }

  const lines: string[] = [headerParts.join(' · ')];
  const courts = opts.courtFilter ? [opts.courtFilter] : [1, 2, 3, 4, 5, 6];

  for (const def of defs) {
    const free: string[] = [];
    const pending: string[] = [];
    const booked: string[] = [];
    for (const c of courts) {
      const rec = takenMap.get(makeSlotKey(dateStr, c, def.hour));
      if (!rec) free.push(`C${c}`);
      else if (rec.status === 'pending') pending.push(`C${c}`);
      else booked.push(`C${c}`);
    }
    const label = formatSlotLabel(def.hour, def.hours);
    const mult = def.multiplier > 1 ? ` (${def.multiplier}x)` : '';
    const statusParts: string[] = [];
    statusParts.push(free.length ? `Free: ${free.join(', ')}` : 'Fully booked / held');
    if (pending.length) statusParts.push(`Pending: ${pending.join(', ')}`);
    if (booked.length) statusParts.push(`Booked: ${booked.join(', ')}`);
    lines.push(`- **${label}${mult}**: ${statusParts.join(' · ')}`);
  }

  return lines.join('\n');
}

function buildBookingsReply(bookings: StoredBooking[]): string {
  if (bookings.length === 0) {
    return [
      'You do not have any bookings or membership requests yet.',
      'To make one, pick a court slot, personal training package, or academy plan on the page and pay via **PhonePe UPI** or **Cash**.',
    ].join('\n');
  }

  const counts = {
    pending: bookings.filter((b) => b.status === 'pending').length,
    approved: bookings.filter((b) => b.status === 'approved').length,
    rejected: bookings.filter((b) => b.status === 'rejected').length,
  };

  const lines: string[] = [
    `**Your bookings (${bookings.length} total)** — ${counts.approved} approved · ${counts.pending} pending · ${counts.rejected} rejected`,
  ];

  for (const b of bookings.slice(0, 8)) {
    const pay =
      b.paymentMethod === 'UPI'
        ? `UPI${b.utr ? ` (UTR ending ${b.utr.slice(-4)})` : ''}`
        : 'Cash';
    const receipt = b.receiptNumber ? ` · Receipt: \`${b.receiptNumber}\`` : '';
    const note = b.adminNote ? ` · Note: "${b.adminNote}"` : '';
    lines.push(
      `- **${b.status.toUpperCase()}** — **${b.title}** (${b.summary}) · ₹${b.amount} · ${pay}${receipt}${note}`
    );
  }

  if (counts.pending > 0) {
    lines.push('Pending bookings are reviewed in the Admin Portal. As soon as approved, you will get a welcome pop-up and printable receipt.');
  }
  return lines.join('\n');
}

function buildRatesReply(query: string): string {
  const q = query.toLowerCase();
  const specificEntries = Object.entries(ACADEMY_CONFIG.rates).filter(([cat]) =>
    q.includes(cat.toLowerCase().split(' ')[0])
  );
  const rows = specificEntries.length > 0 ? specificEntries : Object.entries(ACADEMY_CONFIG.rates);

  const lines: string[] = ['**Court rates (per base slot)**'];
  for (const [cat, [am, pm]] of rows) {
    lines.push(`- **${cat}**: ₹${am} morning (AM) · ₹${pm} evening (PM)`);
  }
  lines.push('- Weekend **9 AM – 11 AM** and **9 PM – 11 PM** 2-hour slots use a **1.5× multiplier** before applying offers.');
  lines.push('- Weekend special: **15% off** (Sat & Sun). Occasion offer: **29% off** on select holidays.');
  return lines.join('\n');
}

function buildOffersReply(): string {
  const occasions = Object.entries(ACADEMY_CONFIG.occasions)
    .map(([md, label]) => `${label} (${md})`)
    .join(', ');
  return [
    '**Current Featherstrike Offers**',
    '- **Weekend special — 15% off**: Every Saturday & Sunday on court bookings and single 1-hour personal training sessions.',
    `- **Occasion offer — Flat 29% off**: ${occasions}.`,
    '- Offers apply to the actual slot price and cannot be combined.',
  ].join('\n');
}

function buildPersonalReply(): string {
  const lines: string[] = ['**Personal Training Packages**'];
  for (const p of ACADEMY_CONFIG.personal) {
    lines.push(
      `- **${p.label}**: ₹${p.price}${p.eligibleForOffer ? ' (eligible for weekend/occasion offers)' : ''}`
    );
  }
  lines.push(`- **Available timings**: ${ACADEMY_CONFIG.personalTimes.join(', ')}`);
  return lines.join('\n');
}

function buildPlansReply(query: string): string {
  const q = query.toLowerCase();
  const specific = ACADEMY_CONFIG.plans.filter((p) => q.includes(p.name.toLowerCase()));
  const list = specific.length > 0 ? specific : ACADEMY_CONFIG.plans;

  const lines: string[] = ['**Academy Membership Plans (monthly)**'];
  for (const p of list) {
    const req = p.needId ? ' · Requires Association ID (State level or higher)' : '';
    lines.push(`- **${p.name} — ₹${p.price}/month**: ${p.features.join(', ')}${req}`);
  }
  return lines.join('\n');
}

function buildPaymentFlowReply(): string {
  return [
    '**How booking & approval works**',
    '1. Choose a court slot, personal training package, or academy plan on this page.',
    '2. Pay via **PhonePe UPI** (enter your exact 12-digit UTR) or select **Cash on arrival**.',
    '3. Your request is sent to the **Admin Portal** for verification.',
    '4. Once approved, you immediately receive a **Congratulations! Welcome to Featherstrike Badminton Academy!** pop-up and your printable official receipt.',
  ].join('\n');
}

function buildContactReply(): string {
  return [
    `**${ACADEMY_CONFIG.name}**`,
    `- **Address**: ${ACADEMY_CONFIG.address}`,
    `- **Contact phone**: ${ACADEMY_CONFIG.phoneDisplay}`,
    '- **Courts**: 6 indoor synthetic courts (C1–C6)',
    '- **Hours**: First session starts at **5 AM daily**; public court slots run AM & PM.',
  ].join('\n');
}

function buildMemberIdReply(user: StoredUser): string {
  return [
    '**Your Academy Member Details**',
    `- **Name**: ${user.name}`,
    `- **Member ID**: \`${user.memberId}\``,
    `- **Email**: ${user.email}`,
    `- **Mobile**: +91 ${user.phone}`,
    '- Tap your photo icon in the top bar anytime to view or print your digital **Academy ID Card**.',
  ].join('\n');
}

export function runAcademyLookup(params: {
  user: StoredUser;
  userBookings: StoredBooking[];
  allSlots: StoredSlot[];
  latestMessage: string;
}): string {
  const { user, userBookings, allSlots, latestMessage } = params;
  const q = latestMessage.trim().toLowerCase();
  const firstName = user.name.trim().split(/\s+/)[0] || 'Player';

  // Greetings
  if (/^(hi|hello|hey|namaste|good morning|good afternoon|good evening)\b/.test(q) && q.length < 40) {
    const todayIso = toIsoDate(getIndiaToday());
    const weekend = isWeekendDate(todayIso);
    const allDefs = [...SLOTS[weekend ? 'weekend' : 'weekday'].am, ...SLOTS[weekend ? 'weekend' : 'weekday'].pm];
    const takenKeys = new Set(allSlots.map((s) => s.slotKey));
    let freeCount = 0;
    for (const d of allDefs) {
      for (let c = 1; c <= 6; c++) {
        if (!takenKeys.has(makeSlotKey(todayIso, c, d.hour))) freeCount++;
      }
    }
    return [
      `Hi **${firstName}**! I'm your **Featherstrike Academy Helper** (reading live database records).`,
      `- **${freeCount} court slots** are open today (${formatDayLabel(todayIso)}).`,
      `- You currently have **${userBookings.length} booking${userBookings.length === 1 ? '' : 's'}** on your account.`,
      'Ask me things like: *"Which slots are free tomorrow?"*, *"Show my bookings"*, *"Compare plans"*, or *"What are the weekend discounts?"*',
    ].join('\n');
  }

  if (/\b(thanks|thank you|thx|awesome|great)\b/.test(q) && q.length < 40) {
    return `You're welcome, **${firstName}**! Let me know anytime you want to check live slots, bookings, or academy plans.`;
  }

  // My bookings / status / receipts
  if (
    /\b(my booking|my bookings|my slot|my slots|booking status|status|receipt|receipts|approved|pending|rejected|history|confirmation)\b/.test(
      q
    )
  ) {
    return buildBookingsReply(userBookings);
  }

  // Member ID / account
  if (/\b(member id|my id|academy id|id card|my profile|my account)\b/.test(q)) {
    return buildMemberIdReply(user);
  }

  // Discounts & offers
  if (
    /\b(offer|offers|discount|discounts|weekend special|occasion|holiday|christmas|new year|republic day|independence day|gandhi|promo|deal)\b/.test(
      q
    )
  ) {
    return buildOffersReply();
  }

  // Personal coaching
  if (/\b(personal|one-to-one|1-on-1|private|coaching|coach|trainer)\b/.test(q)) {
    return buildPersonalReply();
  }

  // Membership plans
  if (/\b(plan|plans|membership|memberships|join|beginner|intermediate|advanced|professional|compare|monthly|association)\b/.test(q)) {
    return buildPlansReply(q);
  }

  // Court rates / prices
  if (/\b(rate|rates|price|prices|pricing|cost|fee|fees|charge|charges|how much|student|veteran|family|local resident|general public)\b/.test(q)) {
    return buildRatesReply(q);
  }

  // Payment & approval process
  if (/\b(pay|payment|upi|phonepe|cash|utr|approve|approval|how to book|how do i book|process|notification|welcome)\b/.test(q)) {
    return buildPaymentFlowReply();
  }

  // Contact / location / hours
  if (/\b(contact|phone|call|number|address|location|where|timing|timings|open|hours|about|story|how many courts)\b/.test(q)) {
    return buildContactReply();
  }

  // Slot availability (explicit slots, dates, weekdays, courts, free/available/booked)
  const hasDateKeyword =
    /\b(today|tomorrow|tmrw|tonight|weekend|next week|this week|monday|mon|tuesday|tue|wednesday|wed|thursday|thu|friday|fri|saturday|sat|sunday|sun|jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|20\d{2}-\d{2}-\d{2})\b/.test(
      q
    );
  const hasSlotKeyword = /\b(slot|slots|free|available|availability|open|empty|court|courts|booked|taken|morning|evening|night|am|pm)\b/.test(
    q
  );
  if (hasDateKeyword || hasSlotKeyword) {
    const dates = parseRequestedDates(q);
    const period: 'all' | 'am' | 'pm' =
      /\b(morning|am)\b/.test(q) && !/\b(evening|night|pm)\b/.test(q)
        ? 'am'
        : /\b(evening|night|pm)\b/.test(q) && !/\b(morning|am)\b/.test(q)
        ? 'pm'
        : 'all';
    const courtMatch = q.match(/\b(?:court|c)\s*([1-6])\b/);
    const courtFilter = courtMatch ? Number(courtMatch[1]) : null;

    const blocks = dates.map((d) => formatSlotAvailability(d, allSlots, { period, courtFilter }));
    return `${blocks.join('\n\n')}\n\nScroll to **Book a court** on the page to reserve any free slot.`;
  }

  // Helpful fallback for unrecognized questions in Lookup mode
  return [
    `I'm running in **Live Academy Lookup mode** (connected directly to Featherstrike's database), so I can instantly answer questions about:`,
    '- **Live court slots** — e.g. *"Which court slots are free today?"* or *"Free evening slots tomorrow"* or *"Court 2 on Saturday"*',
    '- **Your bookings & receipts** — e.g. *"Show my bookings and status"*',
    '- **Rates & discounts** — e.g. *"Student court rate"* or *"Weekend discounts"*',
    '- **Coaching & plans** — e.g. *"Personal training packages"* or *"Compare academy plans"*',
    '- **Payments, ID card & contact** — e.g. *"How do I pay?"*, *"My member ID"*, or *"Academy phone number"*',
  ].join('\n');
}
