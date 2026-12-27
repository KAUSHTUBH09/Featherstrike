import { useState } from 'react';
import {
  ArrowRight,
  Award,
  Check,
  ChevronLeft,
  ChevronRight,
  Crown,
  Flame,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { ACADEMY_CONFIG } from '../lib/constants';
import { PendingJob } from '../lib/types';
import { Tilt3D } from './Tilt3D';
import { Reveal3D } from './Reveal3D';
import arenaHero from '../assets/images/academy_elite_arena_1798392766848.jpg';

interface AcademyPlansProps {
  onStartPayment: (job: PendingJob) => void;
}

const PLAN_STYLE = [
  {
    icon: Zap,
    tier: 'Foundation Tier',
    tagline: 'Master grip, footwork, and clean rally control.',
    accentText: 'text-sky-300',
    accentBorder: 'border-sky-400/40',
    accentGlow: 'shadow-[0_0_32px_rgba(56,189,248,0.22)]',
    eligibility: 'Open to all players',
  },
  {
    icon: Flame,
    tier: 'Competitive Tier',
    tagline: 'Sharpen speed, endurance, and attacking consistency.',
    accentText: 'text-emerald-300',
    accentBorder: 'border-emerald-400/40',
    accentGlow: 'shadow-[0_0_32px_rgba(52,211,153,0.22)]',
    eligibility: 'Open to all players',
  },
  {
    icon: Award,
    tier: 'High-Performance Tier',
    tagline: 'Double-session intensity with inter-academy matches.',
    accentText: 'text-amber-300',
    accentBorder: 'border-amber-400/45',
    accentGlow: 'shadow-[0_0_36px_rgba(251,191,36,0.24)]',
    eligibility: 'State level or higher required',
  },
  {
    icon: Crown,
    tier: 'Olympic Flagship',
    tagline: 'International coach mentorship & monthly major tournaments.',
    accentText: 'text-academy-lime',
    accentBorder: 'border-academy-lime/65',
    accentGlow: 'shadow-[0_0_46px_rgba(216,255,62,0.32)]',
    eligibility: 'State level or higher required',
  },
];

export function AcademyPlans({ onStartPayment }: AcademyPlansProps) {
  const plans = ACADEMY_CONFIG.plans;
  // Default focus on flagship Professional plan so the 3D stage makes an unforgettable impression
  const [activeIndex, setActiveIndex] = useState(plans.length - 1);

  const startPlan = (plan: (typeof plans)[number]) => {
    onStartPayment({
      type: 'membership',
      title: `${plan.name} membership`,
      summary: plan.features.join('; '),
      slotKeys: [],
      baseAmount: plan.price,
      discountPercent: 0,
      amount: plan.price,
      needId: plan.needId,
    });
  };

  const goPrev = () => setActiveIndex((prev) => (prev - 1 + plans.length) % plans.length);
  const goNext = () => setActiveIndex((prev) => (prev + 1) % plans.length);

  const getOffset = (idx: number) => {
    let diff = idx - activeIndex;
    if (diff > plans.length / 2) diff -= plans.length;
    if (diff < -plans.length / 2) diff += plans.length;
    return diff;
  };

  return (
    <Reveal3D>
      <section id="join" className="mx-auto max-w-6xl px-4 py-16 sm:py-20 overflow-x-clip">
        {/* Dramatic 3D Header */}
        <div className="mb-8 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <p className="font-mono text-xs sm:text-sm font-bold tracking-[0.26em] uppercase text-academy-lime drop-shadow-[0_0_16px_rgba(216,255,62,0.45)]">
              Championship Pathway · 4 Structured Tiers
            </p>
            <h2 className="font-display text-4xl sm:text-6xl font-extrabold uppercase tracking-tight text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.6)] leading-[0.95]">
              Join the Academy
            </h2>
            <p className="text-sm sm:text-base text-sky-100/85 leading-relaxed">
              From your first proper smash to international tournaments—every tier runs on
              disciplined court hours, conditioning, and honest coaching.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={goPrev}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white hover:bg-academy-lime hover:text-academy-navy transition cursor-pointer"
              aria-label="Previous membership tier"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={goNext}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white hover:bg-academy-lime hover:text-academy-navy transition cursor-pointer"
              aria-label="Next membership tier"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Cinematic 3D Arena Visual Banner */}
        <Tilt3D maxTilt={4} scale={1.01} className="rounded-3xl mb-8">
          <div className="relative overflow-hidden rounded-3xl border border-white/15 bg-[#041428] shadow-2xl">
            <img
              src={arenaHero}
              alt="Featherstrike championship indoor badminton academy hall at 5 AM"
              className="h-[220px] sm:h-[280px] w-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#030e1f] via-[#030e1f]/45 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <p className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-academy-lime inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  5 AM Championship Culture · Transparent Admissions
                </p>
                <p className="text-xs sm:text-sm text-sky-100/90 mt-1 max-w-2xl">
                  Playing level is required before checkout (State, National, or International for{' '}
                  <strong className="text-white">Advanced &amp; Professional</strong>). Badminton
                  India (BAI) ID is optional.
                </p>
              </div>
              <span className="font-mono text-xs font-bold text-white/85 shrink-0">
                EST. 2007 · 6 COURTS
              </span>
            </div>
          </div>
        </Tilt3D>

        {/* Tier Selector Scrubber Bar */}
        <div className="mb-7 grid grid-cols-2 sm:grid-cols-4 gap-2">
          {plans.map((plan, idx) => {
            const active = idx === activeIndex;
            const style = PLAN_STYLE[idx];
            return (
              <button
                key={plan.name}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className={`rounded-xl border px-3.5 py-2.5 text-left transition-all duration-300 cursor-pointer ${
                  active
                    ? `${style.accentBorder} bg-white/12 text-white ${style.accentGlow}`
                    : 'border-white/12 bg-[#051830]/80 text-sky-200/80 hover:border-white/30 hover:text-white'
                }`}
              >
                <p className={`font-mono text-[10px] font-bold uppercase ${active ? style.accentText : 'text-sky-300/75'}`}>
                  0{idx + 1} · {style.tier}
                </p>
                <div className="mt-1 flex items-baseline justify-between gap-1">
                  <span className="font-display text-xl font-extrabold uppercase leading-none text-white">
                    {plan.name}
                  </span>
                  <span className={`font-mono text-xs font-bold tabular-nums ${active ? style.accentText : 'text-sky-200/80'}`}>
                    ₹{plan.price.toLocaleString('en-IN')}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* True 3D Perspective Rotating Spotlight Plan Stage */}
        <div
          className="relative h-[370px] sm:h-[340px] w-full flex items-center justify-center mb-10"
          style={{ perspective: '1450px', transformStyle: 'preserve-3d' }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-3 left-1/2 h-24 w-[82%] max-w-3xl -translate-x-1/2 rounded-full border border-academy-lime/25 bg-academy-blue/15"
            style={{
              transform: 'rotateX(76deg)',
              boxShadow: '0 0 70px rgba(216, 255, 62, 0.2)',
            }}
          />

          {plans.map((plan, idx) => {
            const offset = getOffset(idx);
            const absOffset = Math.abs(offset);
            const isActive = offset === 0;
            const isVisible = absOffset <= 1;
            const style = PLAN_STYLE[idx];
            const Icon = style.icon;
            const isPro = plan.name === 'Professional';

            const translateX = offset * 60;
            const translateZ = isActive ? 45 : -200;
            const rotateY = offset === 0 ? 0 : offset < 0 ? 26 : -26;
            const scale = isActive ? 1 : 0.78;
            const opacity = isActive ? 1 : isVisible ? 0.34 : 0;

            return (
              <div
                key={plan.name}
                onClick={() => !isActive && setActiveIndex(idx)}
                style={{
                  transform: `translate3d(${translateX}%, 0, ${translateZ}px) rotateY(${rotateY}deg) scale(${scale})`,
                  opacity,
                  zIndex: isActive ? 20 : isVisible ? 10 : 0,
                  transition:
                    'transform 700ms cubic-bezier(0.16, 1, 0.3, 1), opacity 550ms cubic-bezier(0.16, 1, 0.3, 1)',
                  transformStyle: 'preserve-3d',
                  pointerEvents: isVisible ? 'auto' : 'none',
                }}
                className={`absolute w-full max-w-3xl ${isActive ? '' : 'cursor-pointer hidden sm:block'}`}
                aria-hidden={!isActive}
              >
                <Tilt3D
                  maxTilt={isActive ? 5 : 0}
                  scale={isActive ? 1.015 : 1}
                  glare={isActive}
                  className="rounded-3xl"
                >
                  <div
                    className={`relative overflow-hidden rounded-3xl border p-6 sm:p-8 shadow-2xl ${
                      isActive
                        ? `${style.accentBorder} bg-gradient-to-br from-[#08284e]/96 via-[#051a36]/97 to-[#030d1e]/98 ${style.accentGlow}`
                        : 'border-white/15 bg-[#041428]/92'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none select-none absolute -right-4 -top-6 font-display text-[130px] sm:text-[170px] font-extrabold italic leading-none text-white/[0.04]"
                    >
                      0{idx + 1}
                    </span>

                    <div className="relative grid gap-6 sm:grid-cols-12 items-center text-white">
                      {/* Left Price & Identity */}
                      <div className="sm:col-span-5 space-y-3 border-b sm:border-b-0 sm:border-r border-white/15 pb-4 sm:pb-0 sm:pr-6">
                        <div className="flex items-center gap-3">
                          <div className={`flex h-12 w-12 items-center justify-center rounded-2xl border ${style.accentBorder} bg-white/10 shrink-0`}>
                            <Icon className={`h-6 w-6 ${style.accentText}`} />
                          </div>
                          <div>
                            <p className={`font-mono text-[10px] font-bold uppercase tracking-widest ${style.accentText}`}>
                              {style.tier}
                            </p>
                            <h3 className="font-display text-3xl sm:text-4xl font-extrabold uppercase leading-none">
                              {plan.name}
                            </h3>
                          </div>
                        </div>

                        <p className="text-xs sm:text-sm text-sky-100/80 leading-relaxed">
                          {style.tagline}
                        </p>

                        <div className="pt-1">
                          <p className={`font-display text-5xl font-extrabold italic tabular-nums leading-none ${style.accentText}`}>
                            ₹{plan.price.toLocaleString('en-IN')}
                            <span className="font-sans text-xs font-medium not-italic text-sky-200/80 ml-1">
                              / month
                            </span>
                          </p>
                          <p className="mt-1.5 text-[11px] font-medium text-sky-200/80">
                            {style.eligibility}
                          </p>
                        </div>
                      </div>

                      {/* Right Features & CTA */}
                      <div className="sm:col-span-7 flex flex-col justify-between gap-5">
                        <ul className="space-y-2.5 text-sm">
                          {plan.features.map((feat) => (
                            <li key={feat} className="flex items-start gap-2.5">
                              <span className={`mt-0.5 flex h-5 w-5 items-center justify-center rounded-md bg-white/10 border ${style.accentBorder} shrink-0`}>
                                <Check className={`h-3 w-3 ${style.accentText}`} />
                              </span>
                              <span className="text-sky-50/95 leading-snug">{feat}</span>
                            </li>
                          ))}
                        </ul>

                        <button
                          type="button"
                          onClick={() => startPlan(plan)}
                          className={`w-full inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-extrabold transition cursor-pointer ${
                            isPro
                              ? 'bg-academy-lime text-academy-navy hover:bg-lime-300 shadow-[0_0_24px_rgba(216,255,62,0.3)]'
                              : 'bg-academy-blue text-white hover:bg-blue-600'
                          }`}
                        >
                          Enroll in {plan.name}
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </Tilt3D>
              </div>
            );
          })}
        </div>

        {/* All 4 Plans Side-by-Side 3D Quick-Compare Grid */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {plans.map((plan, idx) => {
            const style = PLAN_STYLE[idx];
            const Icon = style.icon;
            const isPro = plan.name === 'Professional';
            return (
              <Tilt3D key={plan.name} maxTilt={8} scale={1.03} className="rounded-2xl h-full">
                <div
                  className={`flex h-full flex-col rounded-2xl border p-5 text-white shadow-xl ${
                    isPro
                      ? 'border-academy-lime/60 bg-gradient-to-b from-[#092b52] to-[#041428]'
                      : 'border-white/15 bg-[#051a36]/92'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Icon className={`h-5 w-5 ${style.accentText}`} />
                    <span className="font-mono text-[10px] font-bold uppercase text-sky-300/75">
                      {plan.needId ? 'State+' : 'All Levels'}
                    </span>
                  </div>

                  <h4 className="mt-2 font-display text-2xl font-extrabold uppercase tracking-wide">
                    {plan.name}
                  </h4>

                  <p className={`font-display text-3xl font-extrabold italic tabular-nums mt-1 ${style.accentText}`}>
                    ₹{plan.price.toLocaleString('en-IN')}
                    <span className="font-sans text-[10px] font-medium not-italic text-sky-200/75 ml-1">
                      / mo
                    </span>
                  </p>

                  <ul className="mt-4 mb-5 flex-1 space-y-2 text-xs text-sky-100/85">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className={`h-3.5 w-3.5 shrink-0 mt-0.5 ${style.accentText}`} />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>

                  <button
                    type="button"
                    onClick={() => startPlan(plan)}
                    className={`w-full rounded-xl px-4 py-2.5 text-xs font-extrabold transition cursor-pointer ${
                      isPro
                        ? 'bg-academy-lime text-academy-navy hover:bg-lime-300'
                        : 'border border-white/20 bg-white/10 text-white hover:bg-academy-blue hover:border-academy-blue'
                    }`}
                  >
                    Join {plan.name}
                  </button>
                </div>
              </Tilt3D>
            );
          })}
        </div>
      </section>
    </Reveal3D>
  );
}
