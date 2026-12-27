import { useEffect, useMemo, useState } from 'react';
import { MapPin, ExternalLink, Clock, ArrowRight, CalendarDays } from 'lucide-react';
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

  const countOpenSlotsForCourt = (courtNum: number) => {
    if (!dateValid) return 0;
    const list = courtNum < 5 ? [...activeSet.am, ...activeSet.pm] : [...activeSet.am];
    return list.filter((s) => {
      const isPast = date === today && s.hour <= currentHour;
      const locked = takenSlots.has(makeSlotKey(date, courtNum, s.hour));
      return !isPast && !locked;
    }).length;
  };

  const orderedSelected = Array.from(selectedSlots.values()).sort((a, b) => a.hour - b.hour);
  const baseTotal = orderedSelected.reduce((sum, s) => sum + computeSlotPrice(s), 0);
  const discountAmount = Math.round(baseTotal * (offer.percent / 100));
  const finalTotal = Math.round(baseTotal - discountAmount);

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
    if (!orderedSelected.length || !dateValid) return;

    const slotKeys = orderedSelected.map((s) => makeSlotKey(date, court, s.hour));
    const slotHours = orderedSelected.map((s) => s.hour);
    const slotLabels = orderedSelected.map((s) => formatSlotLabel(s.hour, s.hours)).join(', ');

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
    <section id="book" className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-20">
      <div className="mb-10 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-academy-blue">Live Court Reservations</p>
          <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-tight text-academy-navy">
            Book your court
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600">
          <span>
            <strong className="font-mono text-academy-navy">01</strong> Select court
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>
            <strong className="font-mono text-academy-navy">02</strong> Date &amp; player category
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>
            <strong className="font-mono text-academy-navy">03</strong> Reserve time slots
          </span>
        </div>
      </div>

      {/* Court Gallery Selector */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3, 4, 5, 6].map((num) => {
          const active = court === num;
          const openCount = countOpenSlotsForCourt(num);
          return (
            <button
              key={num}
              type="button"
              onClick={() => {
                setCourt(num);
                setSelectedSlots(new Map());
              }}
              aria-pressed={active}
              className={`group overflow-hidden rounded-xl border text-left transition cursor-pointer ${
                active
                  ? 'border-academy-navy bg-[#041b33] text-white'
                  : 'border-slate-200 bg-white text-academy-navy hover:border-academy-blue/60'
              }`}
            >
              <div className="aspect-[16/9] w-full overflow-hidden bg-slate-100">
                <img
                  src={ACADEMY_CONFIG.assets.courts[num - 1]}
                  alt={`Indoor synthetic Court ${num}`}
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                />
              </div>
              <div className="flex items-center justify-between gap-2 px-4 py-3.5">
                <div>
                  <span
                    className={`font-display text-2xl font-bold uppercase tracking-wide leading-none ${
                      active ? 'text-academy-lime' : 'text-academy-navy'
                    }`}
                  >
                    Court {num}
                  </span>
                  <p className={`mt-1 text-xs ${active ? 'text-sky-200/80' : 'text-slate-500'}`}>
                    {num < 5 ? 'Morning & evening' : 'Morning only'}
                  </p>
                </div>
                <div className="text-right">
                  <p
                    className={`font-mono text-xs font-semibold tabular-nums ${
                      openCount > 0
                        ? active
                          ? 'text-academy-lime'
                          : 'text-emerald-700'
                        : active
                        ? 'text-sky-200/70'
                        : 'text-slate-400'
                    }`}
                  >
                    {openCount > 0 ? `${openCount} open` : 'Full'}
                  </p>
                  <p className={`text-[11px] ${active ? 'text-sky-200/70' : 'text-slate-400'}`}>
                    {active ? 'Selected' : 'Click to pick'}
                  </p>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Configurator + Floor Map + Live Summary */}
      <div className="mt-6 grid gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h3 className="font-display text-3xl font-bold uppercase tracking-wide text-academy-navy leading-none">
                Court {court}
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                {court < 5 ? 'Open morning & evening' : 'Open mornings only'}
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-academy-blue">
              {isWeekendDate(date) ? 'Weekend tariff' : 'Weekday tariff'}
            </span>
          </div>

          <div className="space-y-4">
            <div>
              <label
                htmlFor="book-date"
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5"
              >
                <CalendarDays className="h-3.5 w-3.5 text-academy-blue" />
                Session Date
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
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-academy-navy outline-none focus:border-academy-blue focus:bg-white"
              />
            </div>

            <div>
              <label
                htmlFor="book-cat"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Player Category
              </label>
              <select
                id="book-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-academy-navy outline-none focus:border-academy-blue focus:bg-white"
              >
                {Object.entries(ACADEMY_CONFIG.rates).map(([key, [am, pm]]) => (
                  <option key={key} value={key}>
                    {key} — ₹{am}/hr AM · ₹{pm}/hr PM
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-700">Floor Layout</p>
              <a
                href={mapsHref}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-academy-blue hover:underline"
              >
                Open Maps
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <svg viewBox="0 0 320 200" role="img" aria-label="Academy court floor map" className="w-full">
              {[0, 1, 2, 3, 4, 5].map((i) => {
                const x = 12 + (i % 3) * 102;
                const y = 6 + Math.floor(i / 3) * 90;
                const selected = i === court - 1;
                return (
                  <g
                    key={i}
                    onClick={() => {
                      setCourt(i + 1);
                      setSelectedSlots(new Map());
                    }}
                    className="cursor-pointer"
                  >
                    <rect
                      x={x}
                      y={y}
                      width={92}
                      height={82}
                      rx={6}
                      fill={selected ? '#041b33' : '#e8f1fb'}
                      stroke={selected ? '#041b33' : '#cbd5e1'}
                      strokeWidth={1}
                    />
                    <text
                      x={x + 46}
                      y={y + 49}
                      textAnchor="middle"
                      fontSize={22}
                      fontWeight={700}
                      fill={selected ? '#d8ff3e' : '#06284a'}
                    >
                      C{i + 1}
                    </text>
                  </g>
                );
              })}
              <text x={160} y={195} textAnchor="middle" fontSize={11} letterSpacing={2} fill="#64748b">
                ENTRANCE
              </text>
            </svg>
            <p className="flex items-center gap-1.5 text-xs text-slate-500">
              <MapPin className="h-3.5 w-3.5 text-academy-blue shrink-0" />
              <span>{ACADEMY_CONFIG.address}</span>
            </p>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between gap-6">
          <div className="space-y-6">
            {(['am', 'pm'] as const).map((period) => (
              <div key={period} className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-academy-navy flex items-center gap-2">
                    <Clock className="h-4 w-4 text-academy-blue" />
                    {period === 'am' ? 'Morning Sessions' : 'Evening Sessions'}
                  </h3>
                  <span className="text-xs font-mono text-slate-500 tabular-nums">
                    ₹{ACADEMY_CONFIG.rates[category][period === 'am' ? 0 : 1]}/hr
                  </span>
                </div>

                {period === 'pm' && court > 4 ? (
                  <p className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                    Court {court} operates in the morning only. Select Courts 1–4 for evening bookings.
                  </p>
                ) : (
                  <div className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-3">
                    {activeSet[period].map((slot) => {
                      const slotKey = makeSlotKey(date, court, slot.hour);
                      const existingLock = takenSlots.get(slotKey);
                      const isPast = date === today && slot.hour <= currentHour;
                      const disabled = !dateValid || isPast || Boolean(existingLock);
                      const isSelected = selectedSlots.has(slot.hour);
                      const slotPrice = Math.round(computeSlotPrice(slot));

                      return (
                        <button
                          key={slot.hour}
                          type="button"
                          disabled={disabled}
                          onClick={() => toggleSlot(slot)}
                          className={`rounded-lg border px-3.5 py-3 text-left transition ${
                            disabled
                              ? 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed'
                              : isSelected
                              ? 'border-academy-navy bg-[#041b33] text-white cursor-pointer'
                              : 'border-slate-200 bg-white text-academy-navy hover:border-academy-blue cursor-pointer'
                          }`}
                        >
                          <p
                            className={`text-sm font-semibold whitespace-nowrap ${
                              disabled ? 'line-through' : ''
                            }`}
                          >
                            {formatSlotLabel(slot.hour, slot.hours)}
                          </p>
                          <div className="mt-1 flex items-center justify-between text-xs">
                            <span
                              className={`font-mono tabular-nums ${
                                isSelected ? 'text-academy-lime' : disabled ? 'text-slate-400' : 'text-academy-blue'
                              }`}
                            >
                              ₹{slotPrice}
                            </span>
                            <span className={isSelected ? 'text-sky-200' : 'text-slate-400'}>
                              {existingLock
                                ? existingLock.status === 'approved'
                                  ? 'Booked'
                                  : 'Held'
                                : isPast
                                ? 'Past'
                                : slot.multiplier > 1
                                ? '1.5× Peak'
                                : isSelected
                                ? 'Selected'
                                : 'Available'}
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

          {/* Itemized Booking Summary */}
          <div className="border-t border-slate-200 pt-5 space-y-4">
            {orderedSelected.length > 0 && (
              <div className="space-y-1.5 text-xs text-slate-600">
                <div className="flex justify-between">
                  <span>
                    Court {court} · {date} ({orderedSelected.length} slot{orderedSelected.length === 1 ? '' : 's'})
                  </span>
                  <span className="font-mono tabular-nums text-academy-navy">
                    ₹{Math.round(baseTotal).toLocaleString('en-IN')}
                  </span>
                </div>
                {offer.percent > 0 && (
                  <div className="flex justify-between text-emerald-700 font-medium">
                    <span>{offer.label} ({offer.percent}% off)</span>
                    <span className="font-mono tabular-nums">
                      -₹{discountAmount.toLocaleString('en-IN')}
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500">Total Payable</p>
                <p className="font-mono text-3xl font-bold text-academy-navy tabular-nums leading-tight">
                  {orderedSelected.length > 0
                    ? `₹${finalTotal.toLocaleString('en-IN')}`
                    : 'Select a slot'}
                </p>
              </div>

              <button
                type="button"
                disabled={orderedSelected.length === 0}
                onClick={handleContinue}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-academy-blue px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
              >
                Continue to Payment
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
