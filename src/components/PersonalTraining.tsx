import { useMemo, useState, FormEvent } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  Video,
  Zap,
} from 'lucide-react';
import { ACADEMY_CONFIG, getOfferForDate, getTodayISO } from '../lib/constants';
import { PendingJob } from '../lib/types';
import { Reveal3D } from './Reveal3D';
import { Tilt3D } from './Tilt3D';
import coachingHero from '../assets/images/personal_coaching_hero_1798392768643.jpg';

interface PersonalTrainingProps {
  onStartPayment: (job: PendingJob) => void;
}

const PKG_META = [
  { badge: 'Flexible Start', hoursPerWeek: 1, tag: 'Offer Eligible' },
  { badge: 'Consistent Build', hoursPerWeek: 2, tag: '₹950 / hr' },
  { badge: 'Competitive Edge', hoursPerWeek: 3, tag: '₹900 / hr' },
  { badge: 'Elite Pro Track', hoursPerWeek: 5, tag: 'Best Value · ₹850 / hr' },
];

const COACHING_PILLARS = [
  { icon: Trophy, label: 'National-Level Coach', sub: 'Former elite circuit mentor' },
  { icon: Video, label: 'Stroke & Footwork Audit', sub: 'Frame-by-frame precision drills' },
  { icon: Target, label: 'Custom Match Plan', sub: 'Built for tournament podiums' },
];

export function PersonalTraining({ onStartPayment }: PersonalTrainingProps) {
  const today = useMemo(() => getTodayISO(), []);
  const [pkgIndex, setPkgIndex] = useState(0);
  const [startDate, setStartDate] = useState(today);
  const [timeSlot, setTimeSlot] = useState(ACADEMY_CONFIG.personalTimes[0]);

  const selectedPkg = ACADEMY_CONFIG.personal[pkgIndex];
  const offer =
    selectedPkg.eligibleForOffer && startDate
      ? getOfferForDate(startDate)
      : { percent: 0, label: '' };
  const finalAmount = Math.round(selectedPkg.price * (1 - offer.percent / 100));
  const savings = Math.max(0, selectedPkg.price - finalAmount);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onStartPayment({
      type: 'personal',
      title: 'Personal training',
      summary: `${selectedPkg.label}, starting ${startDate}, ${timeSlot}`,
      date: startDate,
      preferredTime: timeSlot,
      slotKeys: [],
      baseAmount: selectedPkg.price,
      discountPercent: offer.percent,
      discountLabel: offer.label || undefined,
      amount: finalAmount,
      needId: true,
    });
  };

  return (
    <Reveal3D>
      <section id="coach" className="mx-auto max-w-6xl px-4 py-16 sm:py-20 overflow-x-clip">
        {/* Dramatic 3D Header */}
        <div className="mb-8 space-y-2.5 max-w-2xl">
          <p className="font-mono text-xs sm:text-sm font-bold tracking-[0.26em] uppercase text-academy-lime drop-shadow-[0_0_16px_rgba(216,255,62,0.45)]">
            High-Performance Studio · 1-on-1 Coaching
          </p>
          <h2 className="font-display text-4xl sm:text-6xl font-extrabold uppercase tracking-tight text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.6)] leading-[0.95]">
            Personal Training
          </h2>
          <p className="text-sm sm:text-base text-sky-100/85 leading-relaxed">
            Private court sessions with our national-level coach—engineered to sharpen deception,
            explosive lunges, and tournament composure.
          </p>
        </div>

        {/* Cinematic 3D Action Hero Showcase */}
        <Tilt3D maxTilt={4} scale={1.01} className="rounded-3xl mb-8">
          <div className="relative overflow-hidden rounded-3xl border border-academy-lime/35 bg-[#041428] shadow-2xl">
            <img
              src={coachingHero}
              alt="1-on-1 elite badminton personal coaching session at Featherstrike"
              className="h-[260px] sm:h-[360px] w-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#030e1f] via-[#030e1f]/45 to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#030e1f]/85 via-transparent to-[#030e1f]/40" />

            <div className="relative sm:absolute sm:inset-x-0 sm:bottom-0 p-5 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
              <div className="max-w-xl space-y-2">
                <p className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-academy-lime">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  State · National · International Eligibility
                </p>
                <h3 className="font-display text-2xl sm:text-4xl font-extrabold uppercase text-white leading-none">
                  Train Like a Champion, One Rally at a Time
                </h3>
                <p className="text-xs sm:text-sm text-sky-100/85">
                  Playing level (State or higher) is required before checkout. Badminton India (BAI)
                  ID is optional.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 lg:max-w-lg w-full">
                {COACHING_PILLARS.map((p) => {
                  const Icon = p.icon;
                  return (
                    <div
                      key={p.label}
                      className="rounded-xl border border-white/15 bg-[#041b33]/90 px-3.5 py-2.5 text-white shadow-lg"
                    >
                      <Icon className="h-4 w-4 text-academy-lime mb-1" />
                      <p className="text-xs font-bold leading-tight">{p.label}</p>
                      <p className="text-[10px] text-sky-200/80 mt-0.5">{p.sub}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </Tilt3D>

        {/* Interactive 3D Package Selector + Session Scheduler */}
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* 4-Card 3D Package Grid */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {ACADEMY_CONFIG.personal.map((item, idx) => {
              const meta = PKG_META[idx] || PKG_META[0];
              const active = idx === pkgIndex;
              const isOffer = item.eligibleForOffer && startDate && getOfferForDate(startDate).percent > 0;
              return (
                <Tilt3D key={item.label} maxTilt={8} scale={1.03} className="rounded-2xl h-full">
                  <button
                    type="button"
                    onClick={() => setPkgIndex(idx)}
                    aria-pressed={active}
                    className={`relative flex h-full w-full flex-col justify-between overflow-hidden rounded-2xl border p-5 text-left transition-all duration-300 cursor-pointer shadow-xl ${
                      active
                        ? 'border-academy-lime bg-gradient-to-br from-[#082a52] via-[#051d3a] to-[#030e1f] text-white shadow-[0_0_32px_rgba(216,255,62,0.25)]'
                        : 'border-white/15 bg-[#051a36]/90 text-white hover:border-sky-300/50'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-mono text-[10px] font-bold uppercase tracking-wider ${
                            active ? 'text-academy-lime' : 'text-sky-300'
                          }`}
                        >
                          {meta.badge}
                        </span>
                        {active && <CheckCircle2 className="h-4 w-4 text-academy-lime shrink-0" />}
                      </div>

                      <h4 className="font-display text-2xl font-extrabold uppercase leading-tight">
                        {item.label}
                      </h4>

                      <div className="flex items-baseline gap-1.5">
                        <span
                          className={`font-display text-4xl font-extrabold italic tabular-nums leading-none ${
                            active ? 'text-academy-lime' : 'text-white'
                          }`}
                        >
                          ₹{item.price.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-[11px]">
                      <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                        <Zap className="h-3 w-3" />
                        {isOffer ? `${getOfferForDate(startDate).percent}% off today` : meta.tag}
                      </span>
                      <span className="font-mono text-sky-300/80">
                        {meta.hoursPerWeek}h
                      </span>
                    </div>
                  </button>
                </Tilt3D>
              );
            })}
          </div>

          {/* Dark-Glass Schedule & Checkout Dock */}
          <div className="rounded-3xl border border-white/15 bg-[#051a36]/94 p-5 sm:p-7 shadow-2xl text-white grid gap-6 lg:grid-cols-12 items-center">
            {/* Start Date */}
            <div className="lg:col-span-3 space-y-2">
              <label
                htmlFor="pt-date"
                className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-sky-200"
              >
                <Calendar className="h-3.5 w-3.5 text-academy-lime" />
                Start Date
              </label>
              <input
                id="pt-date"
                type="date"
                min={today}
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border border-white/20 bg-[#08254a] px-3.5 py-2.5 text-sm font-medium text-white outline-none focus:border-academy-lime [color-scheme:dark]"
              />
            </div>

            {/* Preferred Time Chips */}
            <div className="lg:col-span-5 space-y-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-sky-200">
                <Clock className="h-3.5 w-3.5 text-academy-lime" />
                Preferred Time Slot
              </p>
              <div className="grid grid-cols-2 gap-2">
                {ACADEMY_CONFIG.personalTimes.map((t) => {
                  const active = timeSlot === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTimeSlot(t)}
                      aria-pressed={active}
                      className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition cursor-pointer ${
                        active
                          ? 'border-academy-lime bg-academy-lime text-academy-navy font-bold shadow-[0_0_16px_rgba(216,255,62,0.3)]'
                          : 'border-white/15 bg-white/5 text-sky-100 hover:border-white/35'
                      }`}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dynamic Price & CTA */}
            <div className="lg:col-span-4 rounded-2xl border border-white/15 bg-[#041428] p-4 sm:p-5 space-y-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-wider text-sky-300/80">
                  {selectedPkg.label} · {timeSlot}
                </p>
                <div className="flex items-baseline gap-2 mt-0.5 flex-wrap">
                  <p className="font-display text-4xl font-extrabold italic text-academy-lime tabular-nums leading-none">
                    ₹{finalAmount.toLocaleString('en-IN')}
                  </p>
                  {savings > 0 && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300">
                      <Sparkles className="h-3 w-3" />
                      Save ₹{savings}
                    </span>
                  )}
                </div>
                {offer.percent > 0 && (
                  <p className="text-[11px] text-emerald-300/90 mt-1">
                    {offer.label} ({offer.percent}% off ₹{selectedPkg.price})
                  </p>
                )}
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-academy-lime px-5 py-3.5 text-sm font-extrabold text-academy-navy transition hover:bg-lime-300 cursor-pointer shadow-[0_0_24px_rgba(216,255,62,0.28)]"
              >
                Continue to Payment
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </form>
      </section>
    </Reveal3D>
  );
}
