import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Flame,
  Globe2,
  Pause,
  Play,
  ShieldCheck,
  Target,
  Trophy,
  Award,
} from 'lucide-react';
import { Reveal3D } from './Reveal3D';
import { Tilt3D } from './Tilt3D';

interface HistoryChapter {
  year: string;
  era: string;
  title: string;
  headline: string;
  story: string;
  highlightLabel: string;
  highlightValue: string;
  icon: typeof Trophy;
}

const CHAPTERS: HistoryChapter[] = [
  {
    year: '2007',
    era: 'The Beginning',
    title: 'Born to Build Champions',
    headline: 'A fearless founding truth.',
    story:
      'Featherstrike Badminton Academy was established in 2007 with one uncompromising mission: to give India’s hungriest talent the discipline, mindset, and sanctuary needed to become Olympic and World Champions.',
    highlightLabel: 'Founding Year',
    highlightValue: 'EST. 2007',
    icon: Flame,
  },
  {
    year: '2010',
    era: 'Coaching Revolution',
    title: 'International Coaching Standard',
    headline: 'World-class mentors on court.',
    story:
      'We brought together former international players and certified elite coaches to build a scientific training blueprint—combining explosive footwork, tactical rally IQ, video breakdown, and daily 5 AM conditioning.',
    highlightLabel: 'Training Focus',
    highlightValue: 'Global Methodology',
    icon: Globe2,
  },
  {
    year: '2014',
    era: 'Arena Expansion',
    title: 'Six Championship Indoor Courts',
    headline: 'Engineered for pure speed.',
    story:
      'To match international tournament demands, we expanded into six dedicated synthetic indoor courts with competition-grade shock absorption, balanced arena lighting, and structured strength-and-recovery blocks.',
    highlightLabel: 'Facility',
    highlightValue: '6 Pro Courts',
    icon: Award,
  },
  {
    year: '2018',
    era: 'Podium Era',
    title: 'State & National Breakthrough',
    headline: 'Discipline turned into medals.',
    story:
      'Years of relentless morning drills and honest coaching paid off as Featherstrike athletes stepped onto state and national podiums—proving that small-details mastery beats raw talent every single time.',
    highlightLabel: 'Milestone',
    highlightValue: 'National Podiums',
    icon: Trophy,
  },
  {
    year: '2022',
    era: 'Global Readiness',
    title: 'World-Stage Match Simulation',
    headline: 'Built for pressure moments.',
    story:
      'We launched structured academy-vs-academy test series, high-intensity sparring camps, and monthly tournament calendars—preparing players mentally and physically for international competition.',
    highlightLabel: 'Competition',
    highlightValue: 'Monthly Tourneys',
    icon: Target,
  },
  {
    year: '2026',
    era: 'The Next Horizon',
    title: 'Toward Olympic Gold',
    headline: 'Tradition meets smart tech.',
    story:
      'Today, Featherstrike pairs its proven championship heritage with live digital court booking, athlete ID profiles, and verified transparent admissions—focused sharper than ever on India’s next world champions.',
    highlightLabel: 'Mission',
    highlightValue: 'Olympic Horizon',
    icon: ShieldCheck,
  },
];

const LEGACY_STATS = [
  { value: '2007', label: 'Established', sub: 'Nearly two decades of grit' },
  { value: '6', label: 'Pro Indoor Courts', sub: 'Synthetic tournament surface' },
  { value: '5 AM', label: 'First Session Daily', sub: 'Champion-grade discipline' },
  { value: '360°', label: 'Player Pathway', sub: 'Beginner to International' },
];

export function HistorySection() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [pausedByHover, setPausedByHover] = useState(false);

  useEffect(() => {
    const reduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) setAutoPlay(false);
  }, []);

  useEffect(() => {
    if (!autoPlay || pausedByHover) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % CHAPTERS.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [autoPlay, pausedByHover]);

  const goPrev = () => {
    setActiveIndex((prev) => (prev - 1 + CHAPTERS.length) % CHAPTERS.length);
  };

  const goNext = () => {
    setActiveIndex((prev) => (prev + 1) % CHAPTERS.length);
  };

  const getOffset = (idx: number) => {
    const total = CHAPTERS.length;
    let diff = idx - activeIndex;
    if (diff > total / 2) diff -= total;
    if (diff < -total / 2) diff += total;
    return diff;
  };

  const progressPercent = ((activeIndex + 1) / CHAPTERS.length) * 100;

  return (
    <Reveal3D>
      <section
        id="history"
        className="mx-auto max-w-6xl px-4 py-16 sm:py-20 overflow-x-clip"
        onMouseEnter={() => setPausedByHover(true)}
        onMouseLeave={() => setPausedByHover(false)}
      >
        {/* Dramatic 3D Header */}
        <div className="mb-10 sm:mb-12 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <p className="font-mono text-xs sm:text-sm font-bold tracking-[0.28em] uppercase text-academy-lime drop-shadow-[0_0_16px_rgba(216,255,62,0.45)]">
              Academy Heritage · Est. 2007
            </p>
            <h2 className="font-display text-4xl sm:text-6xl font-extrabold uppercase tracking-tight text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.6)] leading-[0.95]">
              Forged for Olympic &amp; World Champions
            </h2>
            <p className="text-sm sm:text-base text-sky-100/85 leading-relaxed">
              No shortcuts. No empty promises. Since 2007, Featherstrike Badminton Academy has been
              driven by international coaching, relentless morning work, and a true mission to raise
              India’s finest champions.
            </p>
          </div>

          {/* 3D Orbit Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setAutoPlay((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-white/20 transition cursor-pointer"
              aria-label={autoPlay ? 'Pause timeline auto-rotation' : 'Play timeline auto-rotation'}
            >
              {autoPlay ? <Pause className="h-3.5 w-3.5 text-academy-lime" /> : <Play className="h-3.5 w-3.5 text-academy-lime" />}
              <span>{autoPlay ? 'Auto' : 'Paused'}</span>
            </button>
            <button
              type="button"
              onClick={goPrev}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white hover:bg-academy-lime hover:text-academy-navy transition cursor-pointer"
              aria-label="Previous history chapter"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={goNext}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white hover:bg-academy-lime hover:text-academy-navy transition cursor-pointer"
              aria-label="Next history chapter"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Interactive 3D Timeline Scrubber */}
        <div className="mb-8 space-y-3">
          <div className="relative h-1 w-full rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-400 via-academy-lime to-emerald-400 transition-all duration-700 ease-out shadow-[0_0_16px_rgba(216,255,62,0.75)]"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {CHAPTERS.map((ch, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={ch.year}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={`group rounded-xl border px-3 py-2 text-left transition-all duration-300 cursor-pointer ${
                    active
                      ? 'border-academy-lime bg-academy-lime/15 text-white shadow-[0_0_24px_rgba(216,255,62,0.2)]'
                      : 'border-white/10 bg-white/5 text-sky-200/70 hover:border-white/30 hover:text-white'
                  }`}
                >
                  <p
                    className={`font-display text-xl sm:text-2xl font-extrabold leading-none tabular-nums ${
                      active ? 'text-academy-lime' : 'text-white/80 group-hover:text-white'
                    }`}
                  >
                    {ch.year}
                  </p>
                  <p className="mt-1 text-[10px] font-medium truncate opacity-85">{ch.era}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* True 3D Perspective Rotating Chapter Stage */}
        <div
          className="relative h-[430px] sm:h-[360px] w-full flex items-center justify-center"
          style={{ perspective: '1400px', transformStyle: 'preserve-3d' }}
        >
          {/* Ambient orbital ring under the active 3D stage */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-4 left-1/2 h-24 w-[82%] max-w-3xl -translate-x-1/2 rounded-full border border-academy-lime/25 bg-academy-blue/15"
            style={{
              transform: 'rotateX(76deg)',
              boxShadow: '0 0 60px rgba(56, 189, 248, 0.25)',
            }}
          />

          {CHAPTERS.map((chapter, idx) => {
            const offset = getOffset(idx);
            const absOffset = Math.abs(offset);
            const isActive = offset === 0;
            const isVisible = absOffset <= 1;
            const Icon = chapter.icon;

            const translateX = offset * 62; // % shift for crisp 3D depth wings
            const translateZ = isActive ? 40 : -190;
            const rotateY = offset === 0 ? 0 : offset < 0 ? 28 : -28;
            const scale = isActive ? 1 : 0.8;
            const opacity = isActive ? 1 : isVisible ? 0.36 : 0;

            return (
              <div
                key={chapter.year}
                onClick={() => !isActive && setActiveIndex(idx)}
                style={{
                  transform: `translate3d(${translateX}%, 0, ${translateZ}px) rotateY(${rotateY}deg) scale(${scale})`,
                  opacity,
                  zIndex: isActive ? 20 : isVisible ? 10 : 0,
                  transition:
                    'transform 750ms cubic-bezier(0.16, 1, 0.3, 1), opacity 600ms cubic-bezier(0.16, 1, 0.3, 1)',
                  transformStyle: 'preserve-3d',
                  pointerEvents: isVisible ? 'auto' : 'none',
                }}
                className={`absolute w-full max-w-3xl ${isActive ? '' : 'cursor-pointer hidden sm:block'}`}
                aria-hidden={!isActive}
              >
                <Tilt3D maxTilt={isActive ? 5 : 0} scale={isActive ? 1.015 : 1} glare={isActive} className="rounded-3xl">
                  <div
                    className={`relative overflow-hidden rounded-3xl border p-6 sm:p-9 shadow-2xl ${
                      isActive
                        ? 'border-academy-lime/45 bg-gradient-to-br from-[#07264a]/95 via-[#051a36]/96 to-[#030d1f]/98'
                        : 'border-white/15 bg-[#04162c]/90'
                    }`}
                  >
                    {/* Subtle giant 3D background year watermark */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none select-none absolute -right-4 -top-6 font-display text-[120px] sm:text-[180px] font-extrabold italic leading-none text-white/[0.045]"
                    >
                      {chapter.year}
                    </span>

                    <div className="relative grid gap-6 sm:grid-cols-12 items-center">
                      {/* Left 3D Crest Column */}
                      <div className="sm:col-span-4 flex flex-row sm:flex-col items-center sm:items-start gap-4 border-b sm:border-b-0 sm:border-r border-white/15 pb-4 sm:pb-0 sm:pr-6">
                        <div className="flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-2xl border border-academy-lime/40 bg-academy-lime/15 shadow-[0_0_28px_rgba(216,255,62,0.28)] shrink-0">
                          <Icon className="h-7 w-7 sm:h-8 sm:w-8 text-academy-lime" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-display text-4xl sm:text-6xl font-extrabold italic text-academy-lime leading-none tabular-nums">
                            {chapter.year}
                          </p>
                          <p className="mt-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-sky-300">
                            {chapter.era}
                          </p>
                        </div>
                      </div>

                      {/* Right Narrative Column */}
                      <div className="sm:col-span-8 space-y-3.5">
                        <p className="text-xs font-semibold uppercase tracking-widest text-emerald-300">
                          {chapter.headline}
                        </p>
                        <h3 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-white leading-[1.02]">
                          {chapter.title}
                        </h3>
                        <p className="text-sm sm:text-base text-sky-100/85 leading-relaxed">
                          {chapter.story}
                        </p>
                        <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-white/10">
                          <div>
                            <p className="text-[10px] uppercase tracking-widest text-sky-300/75">
                              {chapter.highlightLabel}
                            </p>
                            <p className="font-display text-xl font-bold uppercase text-white tracking-wide">
                              {chapter.highlightValue}
                            </p>
                          </div>
                          <span className="font-mono text-xs text-sky-300/80 tabular-nums">
                            {String(idx + 1).padStart(2, '0')} / {String(CHAPTERS.length).padStart(2, '0')}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </Tilt3D>
              </div>
            );
          })}
        </div>

        {/* 3D Floating Legacy Stats Grid */}
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {LEGACY_STATS.map((stat) => (
            <Tilt3D key={stat.label} maxTilt={8} scale={1.03} className="rounded-2xl">
              <div className="h-full rounded-2xl border border-white/15 bg-[#061e3a]/90 p-5 text-white shadow-xl">
                <p className="font-display text-4xl font-extrabold italic text-academy-lime tabular-nums leading-none">
                  {stat.value}
                </p>
                <p className="mt-2 text-sm font-bold uppercase tracking-wide text-white">
                  {stat.label}
                </p>
                <p className="mt-0.5 text-xs text-sky-200/80">{stat.sub}</p>
              </div>
            </Tilt3D>
          ))}
        </div>

        {/* Founding Mission Trio */}
        <div className="mt-6 rounded-3xl border border-white/15 bg-gradient-to-r from-[#051d3a]/92 via-[#062447]/92 to-[#051d3a]/92 p-6 sm:p-7 shadow-2xl">
          <div className="grid gap-6 md:grid-cols-3 text-white">
            <div className="space-y-1.5">
              <p className="font-display text-xl font-bold uppercase text-academy-lime">
                International Coaches
              </p>
              <p className="text-xs sm:text-sm text-sky-100/80 leading-relaxed">
                Mentors with international tournament experience teach biomechanics, precision
                footwork, mental toughness, and real match strategy.
              </p>
            </div>
            <div className="space-y-1.5 md:border-x md:border-white/10 md:px-6">
              <p className="font-display text-xl font-bold uppercase text-academy-lime">
                Olympic Champion Ethos
              </p>
              <p className="text-xs sm:text-sm text-sky-100/80 leading-relaxed">
                Every session starts at 5 AM with one honest standard: work harder, train smarter,
                and compete for the world’s highest podiums.
              </p>
            </div>
            <div className="space-y-1.5">
              <p className="font-display text-xl font-bold uppercase text-academy-lime">
                Verified Academy Trust
              </p>
              <p className="text-xs sm:text-sm text-sky-100/80 leading-relaxed">
                Every booking, digital member ID, and payment receipt is securely verified through
                the Featherstrike Admin Portal for complete transparency.
              </p>
            </div>
          </div>
        </div>
      </section>
    </Reveal3D>
  );
}
