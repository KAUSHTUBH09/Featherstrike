import { useMemo } from 'react';
import { ArrowRight, CalendarDays, PartyPopper, Sparkles, Sun } from 'lucide-react';
import { ACADEMY_CONFIG, getTodayISO, isWeekendDate } from '../lib/constants';
import { Reveal3D } from './Reveal3D';
import { Tilt3D } from './Tilt3D';

function formatMonthDay(mmdd: string): string {
  const [m, d] = mmdd.split('-').map(Number);
  const dt = new Date(2026, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

function getNextWeekendLabel(todayIso: string): string {
  if (isWeekendDate(todayIso)) return 'Active right now — today!';
  const d = new Date(`${todayIso}T00:00:00`);
  for (let i = 1; i <= 7; i++) {
    const next = new Date(d);
    next.setDate(d.getDate() + i);
    if (next.getDay() === 6 || next.getDay() === 0) {
      return `Next up: ${next.toLocaleDateString('en-IN', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
      })}`;
    }
  }
  return 'Every Saturday & Sunday';
}

export function OffersSection() {
  const today = useMemo(() => getTodayISO(), []);
  const nextWeekendText = useMemo(() => getNextWeekendLabel(today), [today]);
  const occasionEntries = Object.entries(ACADEMY_CONFIG.occasions);

  return (
    <Reveal3D>
      <section id="offers" className="mx-auto max-w-6xl px-4 py-16 sm:py-20 overflow-x-clip">
        {/* Dramatic 3D Header */}
        <div className="mb-9 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2.5 max-w-2xl">
            <p className="font-mono text-xs sm:text-sm font-bold tracking-[0.26em] uppercase text-academy-lime drop-shadow-[0_0_16px_rgba(216,255,62,0.45)]">
              Special Privileges · Auto-Applied at Checkout
            </p>
            <h2 className="font-display text-4xl sm:text-6xl font-extrabold uppercase tracking-tight text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.6)] leading-[0.95]">
              Exclusive Offers
            </h2>
            <p className="text-sm sm:text-base text-sky-100/85 leading-relaxed">
              Discounts calculate automatically when you pick a qualifying date—zero promo codes
              needed.
            </p>
          </div>
          <p className="text-xs text-sky-200/80 md:text-right">
            Applies to base slot price · Offers cannot be combined
          </p>
        </div>

        {/* 2 Flagship 3D Offer Vault Cards */}
        <div className="grid gap-6 md:grid-cols-2">
          {/* Weekend Special */}
          <Tilt3D maxTilt={7} scale={1.02} className="rounded-3xl h-full">
            <div className="relative h-full overflow-hidden rounded-3xl border border-sky-400/40 bg-gradient-to-br from-[#07264a]/96 via-[#051a36]/96 to-[#030e1f]/98 p-7 sm:p-8 text-white shadow-2xl flex flex-col justify-between gap-6">
              <span
                aria-hidden="true"
                className="pointer-events-none select-none absolute -right-4 -bottom-6 font-display text-[140px] sm:text-[175px] font-extrabold italic leading-none text-white/[0.045]"
              >
                15%
              </span>

              <div className="relative space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-sky-400/40 bg-sky-500/15 shadow-[0_0_24px_rgba(56,189,248,0.25)]">
                    <Sun className="h-6 w-6 text-sky-300" />
                  </div>
                  <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                    {nextWeekendText}
                  </span>
                </div>

                <div>
                  <p className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-sky-300">
                    Every Weekend
                  </p>
                  <h3 className="mt-1 font-display text-3xl sm:text-4xl font-extrabold uppercase leading-none">
                    Weekend Special
                  </h3>
                </div>

                <p className="font-display text-6xl sm:text-7xl font-extrabold italic text-sky-300 leading-none tabular-nums">
                  15% OFF
                </p>

                <p className="text-sm text-sky-100/85 leading-relaxed max-w-md">
                  Saturday and Sunday, automatically applied to all court bookings and single
                  1-hour personal training sessions.
                </p>
              </div>

              <div className="relative pt-4 border-t border-white/10">
                <a
                  href="#book"
                  className="inline-flex items-center gap-2 rounded-xl border border-sky-300/40 bg-sky-500/20 px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-white hover:bg-sky-400 hover:text-academy-navy transition"
                >
                  Book a Weekend Slot
                  <ArrowRight className="h-4 w-4" />
                </a>
              </div>
            </div>
          </Tilt3D>

          {/* Occasion Offer */}
          <Tilt3D maxTilt={7} scale={1.02} className="rounded-3xl h-full">
            <div className="relative h-full overflow-hidden rounded-3xl border border-academy-lime/55 bg-gradient-to-br from-[#0a2d54]/96 via-[#051d3a]/96 to-[#030e1f]/98 p-7 sm:p-8 text-white shadow-[0_0_40px_rgba(216,255,62,0.16)] flex flex-col justify-between gap-6">
              <span
                aria-hidden="true"
                className="pointer-events-none select-none absolute -right-4 -bottom-6 font-display text-[140px] sm:text-[175px] font-extrabold italic leading-none text-academy-lime/[0.06]"
              >
                29%
              </span>

              <div className="relative space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-academy-lime/45 bg-academy-lime/15 shadow-[0_0_24px_rgba(216,255,62,0.28)]">
                    <PartyPopper className="h-6 w-6 text-academy-lime" />
                  </div>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold uppercase tracking-wider text-academy-lime">
                    <Sparkles className="h-3.5 w-3.5" />
                    Biggest Savings
                  </span>
                </div>

                <div>
                  <p className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-academy-lime">
                    National &amp; Festive Dates
                  </p>
                  <h3 className="mt-1 font-display text-3xl sm:text-4xl font-extrabold uppercase leading-none">
                    Occasion Offer
                  </h3>
                </div>

                <p className="font-display text-6xl sm:text-7xl font-extrabold italic text-academy-lime leading-none tabular-nums">
                  FLAT 29% OFF
                </p>

                <p className="text-sm text-sky-100/85 leading-relaxed max-w-md">
                  Celebrate on court with our highest discount across eligible courts and single
                  1-hour coaching sessions.
                </p>
              </div>

              <div className="relative pt-4 border-t border-white/10">
                <a
                  href="#book"
                  className="inline-flex items-center gap-2 rounded-xl bg-academy-lime px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-academy-navy hover:bg-lime-300 transition shadow-[0_0_20px_rgba(216,255,62,0.25)]"
                >
                  Check Holiday Availability
                  <ArrowRight className="h-4 w-4" />
                </a>
              </div>
            </div>
          </Tilt3D>
        </div>

        {/* Interactive Occasion Calendar Strip */}
        <div className="mt-6 rounded-3xl border border-white/15 bg-[#051a36]/92 p-5 sm:p-6 shadow-2xl">
          <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-[0.2em] text-sky-300 mb-4">
            <CalendarDays className="h-4 w-4 text-academy-lime" />
            <span>Annual 29% Off Holiday Calendar</span>
          </div>
          <div className="grid gap-2.5 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
            {occasionEntries.map(([mmdd, label]) => (
              <div
                key={mmdd}
                className="rounded-2xl border border-white/10 bg-[#041428]/90 px-4 py-3 text-white flex flex-col justify-between gap-1 hover:border-academy-lime/45 transition"
              >
                <span className="font-mono text-xs font-bold text-academy-lime tabular-nums">
                  {formatMonthDay(mmdd)}
                </span>
                <span className="font-display text-lg font-bold uppercase leading-tight">
                  {label}
                </span>
                <span className="text-[10px] font-semibold text-emerald-300">29% off active</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </Reveal3D>
  );
}
