import { useEffect, useMemo, useState } from 'react';
import { MapPin, ExternalLink, Clock, ArrowRight } from 'lucide-react';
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

export function CourtBooking({ onStartPayment, refreshKey = 0 }: CourtBookingProps) {
  const today = useMemo(() => getTodayISO(), []);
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
  const activeSet = SLOTS[dateValid && isWeekendDate(date) ? 'weekend' : 'weekday'];
  const currentHour = new Date().getHours();
  const offer = dateValid ? getOfferForDate(date) : { percent: 0, label: '' };

  const computeSlotPrice = (slot: SlotDef) => {
    const [morningRate, eveningRate] = ACADEMY_CONFIG.rates[category];
    return (slot.hour < 12 ? morningRate : eveningRate) * slot.hours * slot.multiplier;
  };

  const baseTotal = Array.from(selectedSlots.values()).reduce(
    (sum, s) => sum + computeSlotPrice(s),
    0
  );
  const finalTotal = Math.round(baseTotal * (1 - offer.percent / 100));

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

  return (
    <Reveal3D>
      <section id="book" className="mx-auto max-w-6xl px-4 py-14 sm:py-16">
        <div className="mb-8 space-y-2">
          <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.5)]">
            Book your court
          </h2>
          <p className="text-sm sm:text-base text-sky-100/85 max-w-2xl">
            1. Choose a court. 2. Pick a date and time. Courts 1 to 4 are open mornings and evenings. Courts 5 and 6 are open mornings only. Booked slots lock in real time.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((num) => {
            const active = court === num;
            return (
              <Tilt3D key={num} maxTilt={8} scale={1.03} className="rounded-2xl">
                <button
                  type="button"
                  onClick={() => {
                    setCourt(num);
                    setSelectedSlots(new Map());
                  }}
                  aria-pressed={active}
                  className={`group w-full overflow-hidden rounded-2xl border-4 text-left transition shadow-xl cursor-pointer ${
                    active
                      ? 'border-academy-lime bg-academy-navy text-academy-lime shadow-2xl'
                      : 'border-white bg-white text-academy-navy hover:border-sky-200'
                  }`}
                >
                  <div className="aspect-[16/10] w-full overflow-hidden">
                    <img
                      src={ACADEMY_CONFIG.assets.courts[num - 1]}
                      alt={`Court ${num}`}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 px-4 py-3">
                    <span className="font-display text-2xl font-bold uppercase tracking-wide">
                      Court {num}
                    </span>
                    <span className={`text-xs font-medium ${active ? 'text-sky-200' : 'text-academy-muted'}`}>
                      {num < 5 ? 'Morning & evening' : 'Morning only'}
                    </span>
                  </div>
                </button>
              </Tilt3D>
            );
          })}
        </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-5 rounded-2xl border border-academy-navy/10 bg-white p-6 shadow-sm space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-3xl font-bold uppercase text-academy-navy">
              Court {court}
            </h3>
            <span className="text-xs font-semibold text-academy-blue uppercase tracking-wide">
              {isWeekendDate(date) ? 'Weekend rates' : 'Weekday rates'}
            </span>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="book-date" className="block text-xs font-semibold uppercase tracking-wide text-academy-muted mb-1">
                Date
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
                className="w-full rounded-xl border border-sky-200 bg-white px-3.5 py-2.5 text-sm text-academy-navy outline-none focus:border-academy-blue"
              />
            </div>

            <div>
              <label htmlFor="book-cat" className="block text-xs font-semibold uppercase tracking-wide text-academy-muted mb-1">
                Who is playing
              </label>
              <select
                id="book-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-sky-200 bg-white px-3.5 py-2.5 text-sm text-academy-navy outline-none focus:border-academy-blue"
              >
                {Object.entries(ACADEMY_CONFIG.rates).map(([key, [am, pm]]) => (
                  <option key={key} value={key}>
                    {key} (₹{am}/hr morning, ₹{pm}/hr evening)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-2 border-t border-sky-100 space-y-3">
            <p className="font-display text-xl font-bold uppercase text-academy-navy">
              Court Position
            </p>
            <svg viewBox="0 0 320 200" role="img" aria-label="Academy court floor map" className="w-full">
              {[0, 1, 2, 3, 4, 5].map((i) => {
                const x = 12 + (i % 3) * 102;
                const y = 6 + Math.floor(i / 3) * 90;
                const selected = i === court - 1;
                return (
                  <g key={i} onClick={() => { setCourt(i + 1); setSelectedSlots(new Map()); }} className="cursor-pointer">
                    <rect
                      x={x}
                      y={y}
                      width={92}
                      height={82}
                      rx={8}
                      fill={selected ? '#06284a' : '#bfe6ff'}
                    />
                    <text
                      x={x + 46}
                      y={y + 49}
                      textAnchor="middle"
                      fontSize={24}
                      fontWeight={700}
                      fill={selected ? '#d8ff3e' : '#06284a'}
                    >
                      {i + 1}
                    </text>
                  </g>
                );
              })}
              <text x={160} y={195} textAnchor="middle" fontSize={12} fill="#45627d">
                ENTRANCE
              </text>
            </svg>
            <p className="flex items-center gap-1.5 text-xs text-academy-muted">
              <MapPin className="h-3.5 w-3.5 text-academy-blue shrink-0" />
              <span>{ACADEMY_CONFIG.address}</span>
              <a
                href={mapsHref}
                target="_blank"
                rel="noreferrer"
                className="ml-auto inline-flex items-center gap-1 font-semibold text-academy-blue hover:underline whitespace-nowrap"
              >
                Maps
                <ExternalLink className="h-3 w-3" />
              </a>
            </p>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-academy-navy/10 bg-white p-6 shadow-sm flex flex-col justify-between gap-6">
          <div className="space-y-6">
            {(['am', 'pm'] as const).map((period) => (
              <div key={period} className="space-y-3">
                <h3 className="font-display text-2xl font-bold uppercase text-academy-navy flex items-center gap-2">
                  <Clock className="h-5 w-5 text-academy-blue" />
                  {period === 'am' ? 'Morning Slots' : 'Evening Slots'}
                </h3>
                {period === 'pm' && court > 4 ? (
                  <p className="rounded-xl border border-sky-100 bg-slate-50 px-4 py-3 text-sm text-academy-muted">
                    Court {court} is closed in the evening. Choose courts 1 to 4 for evening play.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2.5">
                    {activeSet[period].map((slot) => {
                      const slotKey = makeSlotKey(date, court, slot.hour);
                      const existingLock = takenSlots.get(slotKey);
                      const isPast = date === today && slot.hour <= currentHour;
                      const disabled = !dateValid || isPast || Boolean(existingLock);
                      const isSelected = selectedSlots.has(slot.hour);

                      return (
                        <button
                          key={slot.hour}
                          type="button"
                          disabled={disabled}
                          onClick={() => toggleSlot(slot)}
                          className={`rounded-xl border px-4 py-2.5 text-sm font-semibold transition whitespace-nowrap ${
                            disabled
                              ? 'border-slate-200 bg-slate-100 text-slate-400 line-through cursor-not-allowed'
                              : isSelected
                              ? 'border-academy-navy bg-academy-navy text-academy-lime cursor-pointer'
                              : 'border-sky-200 bg-white text-academy-navy hover:border-academy-blue cursor-pointer'
                          }`}
                        >
                          {formatSlotLabel(slot.hour, slot.hours)}
                          {slot.multiplier > 1 ? ' · 1.5×' : ''}
                          {existingLock ? (existingLock.status === 'approved' ? ' (Booked)' : ' (Held)') : ''}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-t border-sky-100 pt-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-academy-muted">
                Estimated Total
              </p>
              <p className="font-display text-4xl font-extrabold italic text-academy-blue tabular-nums leading-tight">
                {selectedSlots.size > 0 ? `₹${finalTotal}` : 'Select a time'}
              </p>
              {offer.percent > 0 && (
                <p className="text-xs font-medium text-emerald-700 mt-0.5">
                  {offer.label}: {offer.percent}% off
                  {selectedSlots.size > 0 ? ` (actual ₹${Math.round(baseTotal)})` : ''}
                </p>
              )}
            </div>

            <button
              type="button"
              disabled={selectedSlots.size === 0}
              onClick={handleContinue}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-academy-blue px-6 py-3.5 text-sm font-bold text-white transition hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              Continue to payment
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
      </section>
    </Reveal3D>
  );
}
