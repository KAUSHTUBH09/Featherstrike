export const ACADEMY_CONFIG = {
  name: 'Featherstrike Badminton Academy',
  adminEmail: 'kaushtubhanime09@gmail.com',
  adminPortalEmail: 'kaushtubh.sharma.26ece@bmu.edu.in',
  additionalAdminEmails: [
    'kaushtubhanime09@gmail.com',
    'kaushtubh.sharma.26ece@bmu.edu.in',
    'sarita.viren1983@gmail.com',
  ],
  upiVpa: '7878007433.wallet@phonepe',
  phoneDisplay: '+91 78780 07433',
  address: 'Main Sports Complex, Featherstrike Arena',
  story:
    'Built around six dedicated indoor synthetic courts, Featherstrike Badminton Academy trains first-time players alongside state, national, and international competitors. Sessions start at 5 AM daily with structured footwork, agility, match simulation, and one-to-one coaching.',
  assets: {
    hero: '/assets/aistudio/Screenshot_2026-12-23_at_10.01.54_PM_85babab4.png',
    history: '/assets/aistudio/Screenshot_2026-12-23_at_9.57.58_PM_ccd006ce.png',
    qr: '/assets/aistudio/image_e0aa939d.png',
    adminPhoto: '/assets/aistudio/Screenshot_2026-12-24_at_9.46.56_PM_bab01ee6.png',
    courts: [
      '/assets/aistudio/Screenshot_2026-12-23_at_10.00.17_PM_7e568a6a.png',
      '/assets/aistudio/Screenshot_2026-12-23_at_10.01.54_PM_85babab4.png',
      '/assets/aistudio/Screenshot_2026-12-23_at_10.03.32_PM_da2b913f.png',
      '/assets/aistudio/Screenshot_2026-12-23_at_10.00.17_PM_7e568a6a.png',
      '/assets/aistudio/Screenshot_2026-12-23_at_10.01.54_PM_85babab4.png',
      '/assets/aistudio/Screenshot_2026-12-23_at_10.03.32_PM_da2b913f.png',
    ],
  },
  rates: {
    'General public': [300, 400] as [number, number],
    'Local resident': [250, 350] as [number, number],
    Family: [270, 360] as [number, number],
    'Veteran (50+)': [200, 300] as [number, number],
    Student: [220, 320] as [number, number],
  } as Record<string, [number, number]>,
  personal: [
    { label: 'Single session, 1 hour', price: 1000, eligibleForOffer: true },
    { label: '2 hours per week', price: 1900, eligibleForOffer: false },
    { label: '3 hours per week', price: 2700, eligibleForOffer: false },
    { label: '5 hours per week', price: 4250, eligibleForOffer: false },
  ],
  personalTimes: [
    '10 AM – 11 AM',
    '11 AM – 12 PM',
    '3 PM – 4 PM',
    '4 PM – 5 PM',
  ],
  occasions: {
    '01-01': 'New Year',
    '01-26': 'Republic Day',
    '08-15': 'Independence Day',
    '10-02': 'Gandhi Jayanti',
    '12-25': 'Christmas',
  } as Record<string, string>,
  plans: [
    {
      name: 'Beginner',
      price: 1500,
      needId: false,
      features: ['5 days on court', '2 days physical training'],
    },
    {
      name: 'Intermediate',
      price: 2200,
      needId: false,
      features: ['5 days on-court practice', '2 days physical training'],
    },
    {
      name: 'Advanced',
      price: 3200,
      needId: true,
      features: [
        '3 hours a day: 1 hour morning, 2 hours evening',
        '4 days on court',
        '2 days physical training',
        '1 day academy-vs-academy matches',
      ],
    },
    {
      name: 'Professional',
      price: 9000,
      needId: true,
      features: [
        'Coached by a special international coach',
        'Morning 5–8 AM and evening 5–8 PM',
        '4 days on court, 1 day physical, 1 day match',
        '1 major tournament every month',
      ],
    },
  ],
};

export interface SlotDef {
  hour: number;
  hours: number;
  multiplier: number;
}

export const SLOTS: Record<'weekday' | 'weekend', { am: SlotDef[]; pm: SlotDef[] }> = {
  weekday: {
    am: [
      { hour: 8, hours: 1, multiplier: 1 },
      { hour: 9, hours: 1, multiplier: 1 },
    ],
    pm: [
      { hour: 20, hours: 1, multiplier: 1 },
      { hour: 21, hours: 1, multiplier: 1 },
      { hour: 22, hours: 1, multiplier: 1 },
    ],
  },
  weekend: {
    am: [
      { hour: 7, hours: 1, multiplier: 1 },
      { hour: 8, hours: 1, multiplier: 1 },
      { hour: 9, hours: 2, multiplier: 1.5 },
    ],
    pm: [
      { hour: 20, hours: 1, multiplier: 1 },
      { hour: 21, hours: 2, multiplier: 1.5 },
    ],
  },
};

export function formatHour12(hour: number): string {
  const h = hour % 12 || 12;
  const suffix = hour % 24 < 12 ? 'AM' : 'PM';
  return `${h} ${suffix}`;
}

export function formatSlotLabel(hour: number, hours: number): string {
  return `${formatHour12(hour)} – ${formatHour12(hour + hours)}`;
}

export function getTodayISO(): string {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

export function isWeekendDate(dateStr: string): boolean {
  if (!dateStr) return false;
  const day = new Date(`${dateStr}T00:00:00`).getDay();
  return day === 0 || day === 6;
}

export function getOfferForDate(dateStr: string): { percent: number; label: string } {
  if (!dateStr || dateStr.length < 10) return { percent: 0, label: '' };
  const occasion = ACADEMY_CONFIG.occasions[dateStr.slice(5)];
  if (occasion) return { percent: 29, label: `${occasion} offer` };
  if (isWeekendDate(dateStr)) return { percent: 15, label: 'Weekend special' };
  return { percent: 0, label: '' };
}

export function makeSlotKey(date: string, court: number, hour: number): string {
  return `${date}_C${court}_H${hour}`;
}

export function generateMemberId(seed?: string): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'FS-';
  if (seed && seed.length >= 6) {
    let hash = 0;
    for (let i = 0; i < seed.length; i++) {
      hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
    }
    for (let i = 0; i < 6; i++) {
      out += chars[(hash + i * 7) % chars.length];
      hash = Math.floor(hash / 3) ^ (hash * 13);
      hash = hash >>> 0;
    }
    return out;
  }
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  for (let i = 0; i < 6; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

export function generateToken(length = 24): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

export function generateReceiptNumber(): string {
  const year = new Date().getFullYear().toString().slice(-2);
  const rand = Math.floor(100000 + Math.random() * 899999);
  return `FSR${year}${rand}`;
}

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return ACADEMY_CONFIG.additionalAdminEmails.includes(email.toLowerCase());
}

export function formatTimestamp(value: unknown): string {
  if (!value) return 'Just now';
  if (typeof value === 'string') {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
  }
  if (
    typeof value === 'object' &&
    value !== null &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    const d = (value as { toDate: () => Date }).toDate();
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return 'Just now';
}
