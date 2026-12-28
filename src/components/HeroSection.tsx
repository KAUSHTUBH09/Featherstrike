import { useEffect, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { ACADEMY_CONFIG } from '../lib/constants';
import { Tilt3D } from './Tilt3D';
import coachingHero from '../assets/images/personal_coaching_hero_1798392768643.jpg';
import arenaHero from '../assets/images/academy_elite_arena_1798392766848.jpg';

interface ShowcaseSlide {
  id: string;
  label: string;
  caption: string;
  image: string;
  alt: string;
}

const SHOWCASE_SLIDES: ShowcaseSlide[] = [
  {
    id: 'arena',
    label: 'Indoor Arena',
    caption: 'Six tournament-grade synthetic courts',
    image: ACADEMY_CONFIG.assets.hero,
    alt: 'Featherstrike indoor synthetic badminton hall with six courts',
  },
  {
    id: 'coaching',
    label: 'Personal Coaching',
    caption: 'Focused one-on-one footwork and rally training',
    image: coachingHero,
    alt: 'Badminton coach delivering focused one-on-one indoor training',
  },
  {
    id: 'dawn',
    label: '5 AM Sessions',
    caption: 'Daily morning conditioning and match play',
    image: arenaHero,
    alt: 'Illuminated Featherstrike championship arena prepared for morning training',
  },
];

const HERO_STATS = [
  { value: '6', label: 'Indoor courts' },
  { value: '4', label: 'Training levels' },
  { value: '5 AM', label: 'First daily session' },
  { value: '2007', label: 'Established' },
];

export function HeroSection() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || paused) return;
    const id = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % SHOWCASE_SLIDES.length);
    }, 6000);
    return () => window.clearInterval(id);
  }, [paused]);

  const active = SHOWCASE_SLIDES[activeIndex];
  const prevSlide = () =>
    setActiveIndex((prev) => (prev - 1 + SHOWCASE_SLIDES.length) % SHOWCASE_SLIDES.length);
  const nextSlide = () => setActiveIndex((prev) => (prev + 1) % SHOWCASE_SLIDES.length);

  return (
    <section className="mx-auto max-w-6xl px-5 sm:px-6 pt-12 pb-16 sm:pt-20 sm:pb-20">
      <div className="grid gap-10 lg:gap-14 lg:grid-cols-12 items-center">
        {/* Left: Confident, uncluttered typography */}
        <div className="lg:col-span-5 flex flex-col justify-center space-y-7 animate-fs-enter">
          <div className="space-y-4">
            <p className="text-xs font-medium tracking-[0.14em] uppercase text-sky-200/75">
              Est. 2007 <span aria-hidden="true" className="mx-1.5 text-white/30">·</span>{' '}
              Featherstrike Academy
            </p>

            <h1 className="font-display text-5xl sm:text-6xl lg:text-[4.25rem] font-extrabold italic uppercase leading-[0.94] tracking-tight text-white text-balance">
              Train hard.
              <br />
              <span className="text-academy-lime">Smash harder.</span>
            </h1>

            <p className="text-base text-sky-100/75 max-w-sm leading-relaxed">
              Six tournament synthetic courts, personal coaching, and structured training from your
              first rally to championship play.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3.5">
            <a
              href="#book"
              className="inline-flex items-center gap-2 rounded-lg bg-academy-lime px-6 py-3 text-sm font-bold text-academy-navy transition-colors hover:bg-lime-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-academy-lime focus-visible:ring-offset-2 focus-visible:ring-offset-[#030616] whitespace-nowrap shrink-0"
            >
              Book a court
              <ArrowRight className="h-4 w-4" />
            </a>
            <a
              href="#join"
              className="inline-flex items-center rounded-lg border border-white/20 px-6 py-3 text-sm font-semibold text-white transition-colors hover:border-white/45 hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 whitespace-nowrap shrink-0"
            >
              Join the academy
            </a>
          </div>
        </div>

        {/* Right: Single clean architectural frame with subtle 3D tilt */}
        <div
          className="lg:col-span-7 perspective-1400"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          <Tilt3D maxTilt={3.5} scale={1.01} className="rounded-2xl">
            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-[#071f3d] to-[#030e20] shadow-2xl">
              {SHOWCASE_SLIDES.map((slide, idx) => (
                <img
                  key={slide.id}
                  src={slide.image}
                  alt={slide.alt}
                  referrerPolicy="no-referrer"
                  className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ease-out ${
                    idx === activeIndex ? 'opacity-100' : 'opacity-0 pointer-events-none'
                  }`}
                />
              ))}
              {/* Subtle bottom vignette strictly for visual depth */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#020916]/60 to-transparent"
              />
            </div>
          </Tilt3D>

          {/* Minimal caption & slide controls placed cleanly below the image */}
          <div className="mt-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-medium text-sky-100/90 truncate">
                <span className="font-mono text-academy-lime tabular-nums mr-2">
                  0{activeIndex + 1}
                </span>
                {active.label}
                <span aria-hidden="true" className="mx-2 text-white/25">
                  ·
                </span>
                <span className="text-sky-200/65">{active.caption}</span>
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="hidden sm:flex items-center gap-1.5 mr-2" role="tablist" aria-label="Academy showcase slides">
                {SHOWCASE_SLIDES.map((slide, idx) => (
                  <button
                    key={slide.id}
                    type="button"
                    role="tab"
                    aria-selected={idx === activeIndex}
                    aria-label={`Show ${slide.label}`}
                    onClick={() => setActiveIndex(idx)}
                    className={`h-1 rounded-full transition-all cursor-pointer ${
                      idx === activeIndex
                        ? 'w-7 bg-academy-lime'
                        : 'w-3 bg-white/25 hover:bg-white/50'
                    }`}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={prevSlide}
                aria-label="Previous slide"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 text-sky-100/80 transition-colors hover:border-white/40 hover:text-white cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={nextSlide}
                aria-label="Next slide"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 text-sky-100/80 transition-colors hover:border-white/40 hover:text-white cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Clean single-row editorial stat strip with hairline dividers */}
      <div className="mt-14 border-t border-white/12 pt-8 grid grid-cols-2 lg:grid-cols-4 gap-y-6 lg:divide-x lg:divide-white/10">
        {HERO_STATS.map((stat, idx) => (
          <div
            key={stat.label}
            className={idx === 0 ? 'lg:pr-6' : 'lg:px-6'}
          >
            <p className="font-display text-3xl sm:text-4xl font-extrabold italic leading-none text-white tabular-nums">
              {stat.value}
            </p>
            <p className="mt-1.5 text-xs font-medium text-sky-200/70">{stat.label}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
