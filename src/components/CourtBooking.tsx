import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Lock,
  MapPin,
  Moon,
  Sparkles,
  Sun,
  Users,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  ACADEMY_CONFIG,
  SLOTS,
  SlotDef,
  formatSlotLabel,
  getOfferForDate,
  getTodayISO,
  isWeekendDate,
  makeSlotKey,
} from '../lib/constants';
import { PendingJob, TakenSlotRecord } from '../lib/types';
import { Tilt3D } from './Tilt3D';
import { Reveal3D } from './Reveal3D';

interface CourtBookingProps {
  onStartPayment: (job: PendingJob) => void;
  refreshKey?: number;
}

const COURT_META = [
  {
    num: 1,
    tag: 'Championship Centre',
    spec: 'BWF Synthetic Mat · Pro LED · All-Day',
    surface: 'Tournament Grade',
  },
  {
    num: 2,
    tag: 'Premier Arena',
    spec: 'Shock-Absorb Flooring · Anti-Glare · All-Day',
    surface: 'Tournament Grade',
  },
  {
    num: 3,
    tag: 'Velocity Court',
    spec: 'High-Grip Mat · Match Lighting · All-Day',
    surface: 'Competition Series',
  },
  {
    num: 4,
    tag: 'Tactical Court',
    spec: 'Pro Net Tension · Wide Run-Off · All-Day',
    surface: 'Competition Series',
  },
  {
    num: 5,
    tag: 'Sunrise Court',
    spec: 'Morning Training Spec · 5–11 AM Only',
    surface: 'Morning Exclusive',
  },
  {
    num: 6,
    tag: 'Academy Court',
    spec: 'Footwork & Sparring Bay · Morning Only',
    surface: 'Morning Exclusive',
  },
];

function buildNextDays(baseIso: string, count = 7) {
  const days: Array<{ iso: string; weekday: string; dayNum: string; month: string; offerPercent: number }> = [];
  const start = new Date(`${baseIso}T00:00:00`);
  for (let i = 0; i < count; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
    const iso = local.toISOString().slice(0, 10);
    const offer = getOfferForDate(iso);
    days.push({
      iso,
      weekday: i === 0 ? 'Today' : d.toLocaleDateString('en-IN', { weekday: 'short' }),
      dayNum: String(d.getDate()),
      month: d.toLocaleDateString('en-IN', { month: 'short' }),
      offerPercent: offer.percent,
    });
  }
  return days;
}

export function CourtBooking({ onStartPayment, refreshKey = 0 }: CourtBookingProps) {
  const today = useMemo(() => getTodayISO(), []);
  const quickDays = useMemo(() => buildNextDays(today, 7), [today]);

  const [court, setCourt] = useState(1);
  const [date, setDate] = useState(today);
  const [category, setCategory] = useState('General public');
  const [selectedSlots, setSelectedSlots] = useState<Map<number, SlotDef>>(new Map());
  const [takenSlots, setTakenSlots] = useState<Map<string, TakenSlotRecord>>(new Map());

  useEffect(() => {
    if (!date) return;
    let active = true;

    const loadSlots = () => {
      api
        .getSlots(date)
        .then((res) => {
          if (!active) return;
          const next = new Map<string, TakenSlotRecord>();
          res.slots.forEach((s) => next.set(s.slotKey, s));
          setTakenSlots(next);
        })
        .catch(() => {
          // Keep current state
        });
    };

    loadSlots();
    const timer = window.setInterval(loadSlots, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [date, refreshKey]);

  const dateValid = Boolean(date && date >= today);
  const weekend = dateValid && isWeekendDate(date);
  const activeSet = SLOTS[weekend ? 'weekend' : 'weekday'];
  const currentHour = new Date().getHours();
  const offer = dateValid ? getOfferForDate(date) : { percent: 0, label: '' };

  const computeSlotPrice = (slot: SlotDef) => {
    const [morningRate, eveningRate] = ACADEMY_CONFIG.rates[category];
    return Math.round((slot.hour < 12 ? morningRate : eveningRate) * slot.hours * slot.multiplier);
  };

  const countOpenSlotsForCourt = (courtNum: number) => {
    if (!dateValid) return 0;
    const amSlots = activeSet.am;
    const pmSlots = courtNum <= 4 ? activeSet.pm : [];
    const all = [...amSlots, ...pmSlots];
    let open = 0;
    for (const s of all) {
      const slotKey = makeSlotKey(date, courtNum, s.hour);
      const isPast = date === today && s.hour <= currentHour;
      if (!isPast && !takenSlots.has(slotKey)) open += 1;
    }
    return open;
  };

  const totalSlotsForCourt = (courtNum: number) =>
    activeSet.am.length + (courtNum <= 4 ? activeSet.pm.length : 0);

  const selectCourt = (num: number) => {
    setCourt(num);
    setSelectedSlots(new Map());
  };

  const goPrevCourt = () => selectCourt(court === 1 ? 6 : court - 1);
  const goNextCourt = () => selectCourt(court === 6 ? 1 : court + 1);

  const getOffset = (num: number) => {
    let diff = num - court;
    if (diff > 3) diff -= 6;
    if (diff < -3) diff += 6;
    return diff;
  };

  const baseTotal = Array.from(selectedSlots.values()).reduce(
    (sum, s) => sum + computeSlotPrice(s),
    0
  );
  const finalTotal = Math.round(baseTotal * (1 - offer.percent / 100));
  const savings = Math.max(0, Math.round(baseTotal - finalTotal));

  const toggleSlot = (slot: SlotDef) => {
    setSelectedSlots((prev) => {
      const next = new Map(prev);
      if (next.has(slot.hour)) {
        next.delete(slot.hour);
      } else {
        next.set(slot.hour, slot);
      }
      return next;
    });
  };

  const handleContinue = () => {
    const ordered = Array.from(selectedSlots.values()).sort((a, b) => a.hour - b.hour);
    if (!ordered.length || !dateValid) return;

    const slotKeys = ordered.map((s) => makeSlotKey(date, court, s.hour));
    const slotHours = ordered.map((s) => s.hour);
    const slotLabels = ordered.map((s) => formatSlotLabel(s.hour, s.hours)).join(', ');

    onStartPayment({
      type: 'court',
      title: `Court ${court} booking`,
      summary: `Court ${court}, ${date}, ${slotLabels}, ${category}`,
      date,
      court,
      slotKeys,
      slotHours,
      category,
      baseAmount: Math.round(baseTotal),
      discountPercent: offer.percent,
      discountLabel: offer.label || undefined,
      amount: finalTotal,
      needId: false,
    });
  };

  const mapsHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${ACADEMY_CONFIG.name} ${ACADEMY_CONFIG.address}`
  )}`;

  const selectedSorted = Array.from(selectedSlots.values()).sort((a, b) => a.hour - b.hour);
  const [amRate, pmRate] = ACADEMY_CONFIG.rates[category];

  return (
    <Reveal3D>
      <section id="book" className="mx-auto max-w-6xl px-4 py-16 sm:py-20 overflow-x-clip">
        {/* Dramatic 3D Header */}
        <div className="mb-9 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <p className="font-mono text-xs sm:text-sm font-bold tracking-[0.26em] uppercase text-academy-lime drop-shadow-[0_0_16px_rgba(216,255,62,0.45)]">
              Live Arena Reservation · 6 Pro Courts
            </p>
            <h2 className="font-display text-4xl sm:text-6xl font-extrabold uppercase tracking-tight text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.6)] leading-[0.95]">
              Book Your Court
            </h2>
            <p className="text-sm sm:text-base text-sky-100/85 leading-relaxed">
              Spin the 3D court stage or tap the arena floor map below. Courts 1–4 run morning &amp;
              evening; Courts 5–6 are morning-exclusive. Booked slots lock in real time.
            </p>
          </div>

          {/* 3D Orbit Arrows */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={goPrevCourt}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white hover:bg-academy-lime hover:text-academy-navy transition cursor-pointer"
              aria-label="Previous court"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={goNextCourt}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white hover:bg-academy-lime hover:text-academy-navy transition cursor-pointer"
              aria-label="Next court"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Live 6-Court Scrubber Bar */}
        <div className="mb-7 grid grid-cols-3 sm:grid-cols-6 gap-2">
          {COURT_META.map((c) => {
            const active = c.num === court;
            const open = countOpenSlotsForCourt(c.num);
            const total = totalSlotsForCourt(c.num);
            return (
              <button
                key={c.num}
                type="button"
                onClick={() => selectCourt(c.num)}
                aria-pressed={active}
                className={`group rounded-xl border px-3 py-2.5 text-left transition-all duration-300 cursor-pointer ${
                  active
                    ? 'border-academy-lime bg-academy-lime/15 text-white shadow-[0_0_24px_rgba(216,255,62,0.22)]'
                    : 'border-white/12 bg-[#051830]/80 text-sky-100/80 hover:border-white/35 hover:text-white'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`font-display text-lg sm:text-xl font-extrabold uppercase leading-none ${
                      active ? 'text-academy-lime' : 'text-white'
                    }`}
                  >
                    Court {c.num}
                  </span>
                  <span className="font-mono text-[10px] font-bold text-emerald-300 tabular-nums">
                    {open}/{total}
                  </span>
                </div>
                <p className="mt-1 text-[10px] truncate opacity-80">
                  {c.num < 5 ? 'AM & PM' : 'AM Only'} · {open === 0 ? 'Full' : `${open} open`}
                </p>
              </button>
            );
          })}
        </div>

        {/* True 3D Perspective Rotating Court Showcase Stage */}
        <div
          className="relative h-[340px] sm:h-[320px] w-full flex items-center justify-center mb-10"
          style={{ perspective: '1450px', transformStyle: 'preserve-3d' }}
        >
          {/* Ambient arena glow ring */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-2 left-1/2 h-24 w-[86%] max-w-4xl -translate-x-1/2 rounded-full border border-sky-400/25 bg-academy-blue/20"
            style={{
              transform: 'rotateX(76deg)',
              boxShadow: '0 0 70px rgba(56, 189, 248, 0.25)',
            }}
          />

          {COURT_META.map((meta) => {
            const offset = getOffset(meta.num);
            const absOffset = Math.abs(offset);
            const isActive = offset === 0;
            const isVisible = absOffset <= 1;
            const openCount = countOpenSlotsForCourt(meta.num);
            const totalCount = totalSlotsForCourt(meta.num);

            const translateX = offset * 60;
            const translateZ = isActive ? 45 : -200;
            const rotateY = offset === 0 ? 0 : offset < 0 ? 26 : -26;
            const scale = isActive ? 1 : 0.78;
            const opacity = isActive ? 1 : isVisible ? 0.34 : 0;

            return (
              <div
                key={meta.num}
                onClick={() => !isActive && selectCourt(meta.num)}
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
                    className={`relative overflow-hidden rounded-3xl border shadow-2xl grid sm:grid-cols-12 ${
                      isActive
                        ? 'border-academy-lime/50 bg-[#051a36]/96'
                        : 'border-white/15 bg-[#041428]/92'
                    }`}
                  >
                    {/* Court Photo Side */}
                    <div className="relative sm:col-span-6 h-44 sm:h-[296px] overflow-hidden">
                      <img
                        src={ACADEMY_CONFIG.assets.courts[meta.num - 1]}
                        alt={`Featherstrike Court ${meta.num}`}
                        className="h-full w-full object-cover transition duration-500 hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t sm:bg-gradient-to-r from-[#051a36]/95 via-[#051a36]/25 to-transparent" />
                      <span className="absolute bottom-3 left-4 font-display text-6xl sm:text-7xl font-extrabold italic leading-none text-white/90 drop-shadow-[0_4px_16px_rgba(0,0,0,0.8)] tabular-nums">
                        0{meta.num}
                      </span>
                    </div>

                    {/* Court Details Side */}
                    <div className="relative sm:col-span-6 p-5 sm:p-7 flex flex-col justify-between gap-4 text-white">
                      <div className="space-y-2">
                        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-academy-lime">
                          {meta.surface}
                        </p>
                        <h3 className="font-display text-3xl sm:text-4xl font-extrabold uppercase leading-none">
                          Court {meta.num}
                        </h3>
                        <p className="text-sm font-semibold text-sky-200">{meta.tag}</p>
                        <p className="text-xs text-sky-100/75 leading-relaxed">{meta.spec}</p>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-white/10">
                        <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2">
                          <p className="text-[10px] uppercase tracking-wide text-sky-300/75">
                            Open Today
                          </p>
                          <p className="font-display text-2xl font-extrabold text-emerald-300 tabular-nums leading-tight">
                            {openCount} / {totalCount}
                          </p>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2">
                          <p className="text-[10px] uppercase tracking-wide text-sky-300/75">
                            Starting Rate
                          </p>
                          <p className="font-display text-2xl font-extrabold text-academy-lime tabular-nums leading-tight">
                            ₹{amRate}
                            <span className="font-sans text-[10px] font-medium text-sky-200/80 ml-0.5">
                              /hr
                            </span>
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </Tilt3D>
              </div>
            );
          })}
        </div>

        {/* Premium Dark-Glass Live Booking Console */}
        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {/* LEFT: Date, Player Category & 3D Isometric Arena Floor Map */}
          <div className="lg:col-span-5 rounded-3xl border border-white/15 bg-[#051a36]/94 p-5 sm:p-6 shadow-2xl text-white space-y-6">
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-academy-lime">
                  Arena Controls
                </p>
                <h3 className="font-display text-2xl sm:text-3xl font-extrabold uppercase leading-none mt-0.5">
                  Court {court} Setup
                </h3>
              </div>
              <span className="rounded-lg border border-sky-400/30 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200">
                {weekend ? 'Weekend' : 'Weekday'}
              </span>
            </div>

            {/* 7-Day Quick Date Strip + Native Date Picker */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="book-date"
                  className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-sky-200"
                >
                  <Calendar className="h-3.5 w-3.5 text-academy-lime" />
                  Select Date
                </label>
                <input
                  id="book-date"
                  type="date"
                  min={today}
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setSelectedSlots(new Map());
                  }}
                  className="rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-xs text-white outline-none focus:border-academy-lime [color-scheme:dark]"
                />
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {quickDays.map((d) => {
                  const active = date === d.iso;
                  return (
                    <button
                      key={d.iso}
                      type="button"
                      onClick={() => {
                        setDate(d.iso);
                        setSelectedSlots(new Map());
                      }}
                      className={`rounded-xl border px-1 py-2 text-center transition cursor-pointer ${
                        active
                          ? 'border-academy-lime bg-academy-lime text-academy-navy font-bold shadow-[0_0_16px_rgba(216,255,62,0.35)]'
                          : 'border-white/10 bg-white/5 text-sky-100 hover:border-white/30'
                      }`}
                    >
                      <p className="text-[9px] uppercase opacity-80 leading-none">{d.weekday}</p>
                      <p className="font-display text-lg font-extrabold leading-tight mt-0.5 tabular-nums">
                        {d.dayNum}
                      </p>
                      {d.offerPercent > 0 ? (
                        <p
                          className={`text-[8px] font-bold leading-none mt-0.5 ${
                            active ? 'text-emerald-900' : 'text-emerald-300'
                          }`}
                        >
                          -{d.offerPercent}%
                        </p>
                      ) : (
                        <p className="text-[8px] leading-none mt-0.5 opacity-60">{d.month}</p>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pricing Category */}
            <div className="space-y-2">
              <label
                htmlFor="book-cat"
                className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-sky-200"
              >
                <Users className="h-3.5 w-3.5 text-academy-lime" />
                Player Category
              </label>
              <select
                id="book-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-white/20 bg-[#08254a] px-3.5 py-2.5 text-sm font-medium text-white outline-none focus:border-academy-lime"
              >
                {Object.entries(ACADEMY_CONFIG.rates).map(([key, [am, pm]]) => (
                  <option key={key} value={key} className="bg-[#041b33] text-white">
                    {key} (₹{am}/hr AM · ₹{pm}/hr PM)
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-sky-200/75">
                Morning rate: <strong className="text-white">₹{amRate}/hr</strong> · Evening rate:{' '}
                <strong className="text-white">₹{pmRate}/hr</strong>
              </p>
            </div>

            {/* 3D Isometric Arena Floor Map */}
            <div className="pt-4 border-t border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <p className="font-display text-lg font-bold uppercase tracking-wide text-white">
                  3D Arena Floor Map
                </p>
                <span className="text-[10px] font-mono uppercase tracking-widest text-sky-300/75">
                  Tap a court
                </span>
              </div>

              <div
                className="relative rounded-2xl border border-white/10 bg-[#030e1f]/90 px-4 pt-6 pb-4 overflow-hidden"
                style={{ perspective: '900px' }}
              >
                <div
                  className="grid grid-cols-3 gap-2.5 mx-auto max-w-[360px]"
                  style={{
                    transform: 'rotateX(36deg)',
                    transformStyle: 'preserve-3d',
                  }}
                >
                  {COURT_META.map((c) => {
                    const selected = c.num === court;
                    const open = countOpenSlotsForCourt(c.num);
                    return (
                      <button
                        key={c.num}
                        type="button"
                        onClick={() => selectCourt(c.num)}
                        aria-label={`Select Court ${c.num} (${open} slots open)`}
                        style={{
                          transform: selected ? 'translateZ(18px) scale(1.04)' : 'translateZ(0px)',
                          transition: 'transform 350ms cubic-bezier(0.16, 1, 0.3, 1), background-color 250ms ease',
                        }}
                        className={`relative h-[74px] rounded-lg border-2 flex flex-col items-center justify-center cursor-pointer overflow-hidden ${
                          selected
                            ? 'border-academy-lime bg-emerald-500/25 shadow-[0_12px_28px_rgba(216,255,62,0.32)]'
                            : 'border-sky-300/35 bg-sky-500/10 hover:border-academy-lime/65 hover:bg-sky-400/20'
                        }`}
                      >
                        {/* Miniature Badminton Court Lines */}
                        <div className="pointer-events-none absolute inset-1.5 border border-white/25 rounded-[2px]" />
                        <div className="pointer-events-none absolute inset-x-1.5 top-1/2 h-[1.5px] -translate-y-1/2 bg-white/60" />
                        <div className="pointer-events-none absolute inset-y-1.5 left-1/2 w-[1px] -translate-x-1/2 bg-white/20" />

                        <span
                          className={`relative font-display text-2xl font-extrabold leading-none ${
                            selected ? 'text-academy-lime' : 'text-white'
                          }`}
                        >
                          {c.num}
                        </span>
                        <span className="relative text-[9px] font-mono font-bold text-emerald-300 mt-1">
                          {open} open
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Main Entrance Marker */}
                <div className="mt-4 flex items-center justify-center gap-2 text-[10px] font-mono uppercase tracking-[0.28em] text-sky-300/75">
                  <span className="h-[1px] w-10 bg-sky-400/30" />
                  <span>Main Entrance</span>
                  <span className="h-[1px] w-10 bg-sky-400/30" />
                </div>
              </div>

              <div className="flex items-center gap-1.5 text-xs text-sky-200/80 pt-1">
                <MapPin className="h-3.5 w-3.5 text-academy-lime shrink-0" />
                <span className="truncate">{ACADEMY_CONFIG.address}</span>
                <a
                  href={mapsHref}
                  target="_blank"
                  rel="noreferrer"
                  className="ml-auto inline-flex items-center gap-1 font-semibold text-academy-lime hover:underline whitespace-nowrap"
                >
                  Maps
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          </div>

          {/* RIGHT: Live Time Slot Matrix + Dynamic Checkout Dock */}
          <div className="lg:col-span-7 rounded-3xl border border-white/15 bg-[#051a36]/94 p-5 sm:p-6 shadow-2xl text-white flex flex-col justify-between gap-6">
            <div className="space-y-6">
              {/* Top Legend Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                <div>
                  <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-academy-lime">
                    Live Slot Availability · {date}
                  </p>
                  <h3 className="font-display text-2xl sm:text-3xl font-extrabold uppercase leading-none mt-0.5">
                    Pick Your Session
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-sky-200/85">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full border border-sky-300/60 bg-sky-500/20" />
                    Open
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-academy-lime" />
                    Selected
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-slate-500/70" />
                    Locked
                  </span>
                </div>
              </div>

              {offer.percent > 0 && (
                <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-3 text-xs text-emerald-100">
                  <Sparkles className="h-4 w-4 text-academy-lime shrink-0" />
                  <span>
                    <strong className="text-academy-lime">{offer.label} active:</strong> Enjoy{' '}
                    <strong>{offer.percent}% off</strong> every slot on {date}!
                  </span>
                </div>
              )}

              {(['am', 'pm'] as const).map((period) => (
                <div key={period} className="space-y-3">
                  <h4 className="font-display text-xl font-bold uppercase tracking-wide text-white flex items-center gap-2">
                    {period === 'am' ? (
                      <Sun className="h-4.5 w-4.5 text-amber-300" />
                    ) : (
                      <Moon className="h-4.5 w-4.5 text-sky-300" />
                    )}
                    {period === 'am' ? 'Morning Slots' : 'Evening Slots'}
                  </h4>

                  {period === 'pm' && court > 4 ? (
                    <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-4 text-xs text-sky-200/80 flex items-center gap-2.5">
                      <Lock className="h-4 w-4 text-amber-300 shrink-0" />
                      <span>
                        Court {court} is morning-exclusive. Select{' '}
                        <strong className="text-white">Courts 1 to 4</strong> for evening floodlit
                        sessions.
                      </span>
                    </div>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {activeSet[period].map((slot) => {
                        const slotKey = makeSlotKey(date, court, slot.hour);
                        const existingLock = takenSlots.get(slotKey);
                        const isPast = date === today && slot.hour <= currentHour;
                        const disabled = !dateValid || isPast || Boolean(existingLock);
                        const isSelected = selectedSlots.has(slot.hour);
                        const rawPrice = computeSlotPrice(slot);
                        const discounted = Math.round(rawPrice * (1 - offer.percent / 100));

                        return (
                          <button
                            key={slot.hour}
                            type="button"
                            disabled={disabled}
                            onClick={() => toggleSlot(slot)}
                            aria-pressed={isSelected}
                            className={`relative rounded-2xl border p-3.5 text-left transition-all duration-200 ${
                              disabled
                                ? 'border-white/10 bg-white/[0.03] text-slate-500 cursor-not-allowed'
                                : isSelected
                                ? 'border-academy-lime bg-academy-lime text-academy-navy shadow-[0_0_24px_rgba(216,255,62,0.35)] -translate-y-0.5 cursor-pointer'
                                : 'border-sky-300/25 bg-[#08254a]/80 text-white hover:border-academy-lime/70 hover:-translate-y-0.5 cursor-pointer'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="font-display text-lg font-extrabold leading-tight tracking-wide">
                                  {formatSlotLabel(slot.hour, slot.hours)}
                                </p>
                                <p
                                  className={`text-[10px] font-medium mt-0.5 ${
                                    disabled
                                      ? 'text-slate-500'
                                      : isSelected
                                      ? 'text-academy-navy/75'
                                      : 'text-sky-200/75'
                                  }`}
                                >
                                  {slot.hours} hr{slot.hours > 1 ? 's' : ''}
                                  {slot.multiplier > 1 ? ' · Peak 1.5×' : ''}
                                </p>
                              </div>
                              {isSelected ? (
                                <CheckCircle2 className="h-4.5 w-4.5 text-academy-navy shrink-0" />
                              ) : disabled ? (
                                <Lock className="h-3.5 w-3.5 text-slate-500 shrink-0 mt-0.5" />
                              ) : null}
                            </div>

                            <div className="mt-3 pt-2 border-t border-current/15 flex items-baseline justify-between gap-1">
                              <span className="font-mono text-sm font-bold tabular-nums">
                                ₹{offer.percent > 0 && !disabled ? discounted : rawPrice}
                                {offer.percent > 0 && !disabled && (
                                  <span
                                    className={`ml-1 text-[10px] font-normal line-through ${
                                      isSelected ? 'text-academy-navy/60' : 'text-sky-300/60'
                                    }`}
                                  >
                                    ₹{rawPrice}
                                  </span>
                                )}
                              </span>
                              <span
                                className={`text-[10px] font-bold uppercase tracking-wide ${
                                  existingLock
                                    ? existingLock.status === 'approved'
                                      ? 'text-red-400'
                                      : 'text-amber-400'
                                    : isPast
                                    ? 'text-slate-500'
                                    : isSelected
                                    ? 'text-academy-navy'
                                    : 'text-emerald-300'
                                }`}
                              >
                                {existingLock
                                  ? existingLock.status === 'approved'
                                    ? 'Booked'
                                    : 'Held'
                                  : isPast
                                  ? 'Passed'
                                  : isSelected
                                  ? 'Picked'
                                  : 'Open'}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Dynamic 3D Checkout Summary Dock */}
            <div className="rounded-2xl border border-white/15 bg-gradient-to-r from-[#041428] via-[#062244] to-[#041428] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
              <div className="space-y-1 min-w-0">
                <p className="text-[11px] font-mono uppercase tracking-wider text-sky-300/80">
                  {selectedSorted.length > 0
                    ? `Court ${court} · ${selectedSorted.length} slot${selectedSorted.length > 1 ? 's' : ''} · ${category}`
                    : 'Estimated Total'}
                </p>
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <p className="font-display text-4xl font-extrabold italic text-academy-lime tabular-nums leading-none">
                    {selectedSorted.length > 0 ? `₹${finalTotal.toLocaleString('en-IN')}` : 'Select a slot'}
                  </p>
                  {savings > 0 && selectedSorted.length > 0 && (
                    <span className="text-xs font-semibold text-emerald-300">
                      Save ₹{savings} ({offer.percent}% off)
                    </span>
                  )}
                </div>
                {selectedSorted.length > 0 && (
                  <p className="text-[11px] text-sky-200/75 truncate">
                    {selectedSorted.map((s) => formatSlotLabel(s.hour, s.hours)).join(' · ')}
                  </p>
                )}
              </div>

              <button
                type="button"
                disabled={selectedSorted.length === 0}
                onClick={handleContinue}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-academy-lime px-6 py-3.5 text-sm font-extrabold text-academy-navy transition hover:bg-lime-300 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shadow-[0_0_24px_rgba(216,255,62,0.28)]"
              >
                Continue to Payment
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </Reveal3D>
  );
}
