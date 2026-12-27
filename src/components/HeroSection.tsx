import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
} from 'lucide-react';
import { ACADEMY_CONFIG } from '../lib/constants';
import { Tilt3D } from './Tilt3D';
import coachingHero from '../assets/images/personal_coaching_hero_1798392768643.jpg';
import arenaHero from '../assets/images/academy_elite_arena_1798392766848.jpg';

interface ShowcaseSlide {
  id: string;
  label: string;
  title: string;
  description: string;
  metric: string;
  image: string;
  alt: string;
}

const SHOWCASE_SLIDES: ShowcaseSlide[] = [
  {
    id: 'arena',
    label: 'Indoor Arena',
    title: 'Six Championship Synthetic Courts',
    description: 'Shock-absorbing tournament mats and balanced overhead lighting engineered for speed.',
    metric: 'Courts 01 – 06',
    image: ACADEMY_CONFIG.assets.hero,
    alt: 'Featherstrike indoor synthetic badminton hall with six courts',
  },
  {
    id: 'coaching',
    label: 'Personal Coaching',
    title: 'One-on-One International Methodology',
    description: 'Structured footwork, rally IQ, and stroke refinement tailored to your exact playing level.',
    metric: 'Beginner to Pro',
    image: coachingHero,
    alt: 'Badminton coach delivering focused one-on-one indoor training',
  },
  {
    id: 'dawn',
    label: 'Dawn Discipline',
    title: 'Daily 5 AM Championship Sessions',
    description: 'Conditioning blocks, match simulation, and monthly tournaments built for serious contenders.',
    metric: 'Est. 2007',
    image: arenaHero,
    alt: 'Illuminated Featherstrike championship arena prepared for morning training',
  },
];

const HERO_STATS = [
  { value: '6', label: 'Indoor Courts', sub: 'Tournament synthetic mats' },
  { value: '4', label: 'Training Levels', sub: 'Beginner to Professional' },
  { value: '5 AM', label: 'First Session', sub: 'Daily morning discipline' },
  { value: '2007', label: 'Established', sub: 'Nearly two decades strong' },
];

export function HeroSection() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    const reduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) setAutoPlay(false);
  }, []);

  useEffect(() => {
    if (!autoPlay || hovered) return;
    const id = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % SHOWCASE_SLIDES.length);
    }, 5200);
    return () => window.clearInterval(id);
  }, [autoPlay, hovered]);

  const active = SHOWCASE_SLIDES[activeIndex];
  const prevSlide = () =>
    setActiveIndex((prev) => (prev - 1 + SHOWCASE_SLIDES.length) % SHOWCASE_SLIDES.length);
  const nextSlide = () => setActiveIndex((prev) => (prev + 1) % SHOWCASE_SLIDES.length);

  return (
    <section className="mx-auto max-w-6xl px-4 pt-10 pb-12 sm:pt-14 sm:pb-16 overflow-x-clip">
      <div className="grid gap-10 lg:grid-cols-12 items-stretch">
        {/* Left Copy & Action Column */}
        <div className="lg:col-span-5 flex flex-col justify-center space-y-6 animate-fs-enter">
          <div className="space-y-3">
            <p className="font-mono text-xs sm:text-sm font-bold tracking-[0.22em] uppercase text-sky-200/90">
              <span>Est. 2007</span>
              <span aria-hidden="true" className="mx-2 text-academy-lime">
                ·
              </span>
              <span className="text-academy-lime">Featherstrike Arena</span>
            </p>

            <h1 className="font-display text-6xl sm:text-7xl xl:text-[5.25rem] font-extrabold italic uppercase leading-[0.9] text-white drop-shadow-[0_6px_28px_rgba(2,132,199,0.32)] text-balance">
              Train hard.
              <br />
              <span className="text-academy-lime drop-shadow-[0_0_26px_rgba(216,255,62,0.3)]">
                Smash harder.
              </span>
            </h1>

            <p className="text-base sm:text-lg text-sky-100/90 max-w-md leading-relaxed">
              Real-time indoor court booking, personal coaching, and structured academy pathways built
              to move players from first rally to championship podiums.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <a
              href="#book"
              className="inline-flex items-center gap-2 rounded-xl bg-academy-lime px-6 py-3.5 text-sm font-extrabold uppercase tracking-wide text-academy-navy shadow-[0_10px_30px_rgba(216,255,62,0.28)] transition hover:bg-lime-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-academy-lime focus-visible:ring-offset-2 focus-visible:ring-offset-[#030616] whitespace-nowrap"
            >
              Book a court
              <ArrowRight className="h-4 w-4" />
            </a>
            <a
              href="#join"
              className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-[#051a36]/85 px-6 py-3.5 text-sm font-bold text-white transition hover:border-academy-lime/60 hover:bg-[#09274d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 whitespace-nowrap"
            >
              Join the academy
            </a>
          </div>

          <div className="pt-2 border-t border-white/10 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-sky-200/85">
            <a href="#coach" className="hover:text-academy-lime transition underline-offset-4 hover:underline whitespace-nowrap">
              Personal training
            </a>
            <span aria-hidden="true" className="text-white/25">
              /
            </span>
            <a href="#history" className="hover:text-academy-lime transition underline-offset-4 hover:underline whitespace-nowrap">
              Our story since 2007
            </a>
            <span aria-hidden="true" className="text-white/25">
              /
            </span>
            <a href="#offers" className="hover:text-academy-lime transition underline-offset-4 hover:underline whitespace-nowrap">
              Weekend &amp; holiday offers
            </a>
          </div>
        </div>

        {/* Right Interactive 3D Layered Arena Stage */}
        <div
          className="lg:col-span-7 flex flex-col justify-center perspective-1400"
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
        >
          <div className="relative pt-3 pb-4 px-2 sm:px-4">
            {/* Background 3D Parallax Depth Plates */}
            <div
              aria-hidden="true"
              className="hidden sm:block absolute inset-x-8 top-0 bottom-8 rounded-3xl border border-sky-400/20 bg-gradient-to-br from-[#082d56]/55 to-[#031022]/80 transform -rotate-2 scale-[0.97] animate-fs-float-slow"
            />
            <div
              aria-hidden="true"
              className="hidden sm:block absolute inset-x-5 top-1.5 bottom-6 rounded-3xl border border-academy-lime/20 bg-gradient-to-tr from-[#061f3d]/70 to-[#0d3b66]/40 transform rotate-1 scale-[0.985]"
            />

            <Tilt3D maxTilt={6} scale={1.015} className="rounded-3xl">
              <div className="relative overflow-hidden rounded-3xl border border-white/20 bg-gradient-to-br from-[#062244] via-[#041428] to-[#020a16] shadow-[0_28px_80px_rgba(2,132,199,0.3)] aspect-[4/3] sm:aspect-[16/11]">
                {/* Ambient Subtle Court-Line Vector Geometry */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 800 550"
                  className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.14]"
                  preserveAspectRatio="none"
                >
                  <rect x="40" y="34" width="720" height="482" fill="none" stroke="#d8ff3e" strokeWidth="1.5" />
                  <line x1="400" y1="34" x2="400" y2="516" stroke="#bae6fd" strokeWidth="1.5" strokeDasharray="8 8" />
                </svg>

                {SHOWCASE_SLIDES.map((slide, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <img
                      key={slide.id}
                      src={slide.image}
                      alt={slide.alt}
                      referrerPolicy="no-referrer"
                      className={`absolute inset-0 h-full w-full object-cover transition-all duration-700 ease-out ${
                        isActive
                          ? 'opacity-100 scale-100'
                          : 'opacity-0 scale-105 pointer-events-none'
                      }`}
                    />
                  );
                })}

                {/* Specular Sweep Sheen */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/15 to-transparent animate-fs-sheen"
                />

                {/* Top Hairline Accent */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-academy-lime/70 to-transparent"
                />

                {/* Measured Contrast Scrim */}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#020a17]/95 via-[#031226]/45 to-[#031226]/15" />

                {/* Top Interactive Index Readout */}
                <div className="absolute top-4 inset-x-4 sm:top-5 sm:inset-x-5 flex items-center justify-between gap-3">
                  <span className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-academy-lime drop-shadow">
                    {active.label}
                  </span>
                  <span className="font-mono text-[11px] font-bold text-white/90 tabular-nums drop-shadow">
                    0{activeIndex + 1} / 0{SHOWCASE_SLIDES.length}
                  </span>
                </div>

                {/* Bottom Caption & Controls */}
                <div className="absolute bottom-0 inset-x-0 p-4 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="space-y-1.5 max-w-md">
                    <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-sky-300">
                      {active.metric}
                    </p>
                    <h2 className="font-display text-2xl sm:text-3xl font-extrabold uppercase leading-none text-white">
                      {active.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-sky-100/85 leading-snug">
                      {active.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={prevSlide}
                      aria-label="Previous academy showcase slide"
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/25 bg-[#041428]/80 text-white backdrop-blur-sm transition hover:border-academy-lime hover:text-academy-lime cursor-pointer"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setAutoPlay((p) => !p)}
                      aria-label={autoPlay ? 'Pause slideshow' : 'Play slideshow'}
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/25 bg-[#041428]/80 text-white backdrop-blur-sm transition hover:border-academy-lime hover:text-academy-lime cursor-pointer"
                    >
                      {autoPlay ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={nextSlide}
                      aria-label="Next academy showcase slide"
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/25 bg-[#041428]/80 text-white backdrop-blur-sm transition hover:border-academy-lime hover:text-academy-lime cursor-pointer"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </Tilt3D>

            {/* Interactive Stage Switcher Tabs */}
            <div className="mt-4 grid grid-cols-3 gap-2">
              {SHOWCASE_SLIDES.map((slide, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={slide.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={`rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                      isActive
                        ? 'border-academy-lime/65 bg-[#072347]/95 text-white shadow-[0_0_20px_rgba(216,255,62,0.14)]'
                        : 'border-white/10 bg-[#041428]/75 text-sky-200/75 hover:border-white/30 hover:text-white'
                    }`}
                  >
                    <span
                      className={`block font-mono text-[10px] font-bold uppercase tracking-wider tabular-nums ${
                        isActive ? 'text-academy-lime' : 'text-sky-300/70'
                      }`}
                    >
                      0{idx + 1}
                    </span>
                    <span className="block truncate text-xs font-bold mt-0.5 whitespace-nowrap">
                      {slide.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Full-Width 4-Column Dark-Glass 3D Stat Strip */}
      <div className="mt-8 grid gap-3 sm:gap-4 grid-cols-2 lg:grid-cols-4">
        {HERO_STATS.map((stat) => (
          <Tilt3D key={stat.label} maxTilt={8} scale={1.025} className="rounded-2xl">
            <div className="h-full rounded-2xl border border-white/12 bg-gradient-to-br from-[#072244]/92 via-[#051a36]/94 to-[#030e1f]/96 px-5 py-4 shadow-xl transition hover:border-academy-lime/40">
              <p className="font-display text-3xl sm:text-4xl font-extrabold italic leading-none text-academy-lime tabular-nums">
                {stat.value}
              </p>
              <p className="mt-1.5 text-sm font-bold text-white">{stat.label}</p>
              <p className="text-xs text-sky-200/75 mt-0.5">{stat.sub}</p>
            </div>
          </Tilt3D>
        ))}
      </div>
    </section>
  );
}
