import { useMemo, useState, FormEvent } from 'react';
import { ArrowRight } from 'lucide-react';
import { ACADEMY_CONFIG, getOfferForDate, getTodayISO } from '../lib/constants';
import { PendingJob } from '../lib/types';
import { Reveal3D } from './Reveal3D';

interface PersonalTrainingProps {
  onStartPayment: (job: PendingJob) => void;
}

export function PersonalTraining({ onStartPayment }: PersonalTrainingProps) {
  const today = useMemo(() => getTodayISO(), []);
  const [pkgIndex, setPkgIndex] = useState(0);
  const [startDate, setStartDate] = useState(today);
  const [timeSlot, setTimeSlot] = useState(ACADEMY_CONFIG.personalTimes[0]);

  const selectedPkg = ACADEMY_CONFIG.personal[pkgIndex];
  const offer = selectedPkg.eligibleForOffer && startDate ? getOfferForDate(startDate) : { percent: 0, label: '' };
  const finalAmount = Math.round(selectedPkg.price * (1 - offer.percent / 100));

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
      <section id="coach" className="mx-auto max-w-6xl px-4 py-14 sm:py-16">
        <div className="mb-6 space-y-2">
          <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.5)]">
            Personal training
          </h2>
          <div className="rounded-2xl border border-white/15 bg-[#06284a]/94 px-5 py-3.5 text-sm text-white shadow-xl">
            <strong className="text-academy-lime">Eligibility:</strong> Personal training is only for players with a badminton association ID who have played at least state level.
          </div>
        </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-academy-navy/10 bg-white p-6 sm:p-7 shadow-sm space-y-6"
      >
        <p className="text-sm text-academy-muted">
          One-to-one coaching with our national-level coach. Submit payment directly here for approval by {ACADEMY_CONFIG.adminEmail} and receive your official receipt once approved.
        </p>

        <div className="grid gap-5 md:grid-cols-3">
          <div>
            <label htmlFor="pt-pkg" className="block text-xs font-semibold uppercase tracking-wide text-academy-muted mb-1">
              Package
            </label>
            <select
              id="pt-pkg"
              value={pkgIndex}
              onChange={(e) => setPkgIndex(Number(e.target.value))}
              className="w-full rounded-xl border border-sky-200 bg-white px-3.5 py-2.5 text-sm text-academy-navy outline-none focus:border-academy-blue"
            >
              {ACADEMY_CONFIG.personal.map((item, i) => (
                <option key={item.label} value={i}>
                  {item.label}: ₹{item.price}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="pt-date" className="block text-xs font-semibold uppercase tracking-wide text-academy-muted mb-1">
              Start date
            </label>
            <input
              id="pt-date"
              type="date"
              min={today}
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-xl border border-sky-200 bg-white px-3.5 py-2.5 text-sm text-academy-navy outline-none focus:border-academy-blue"
            />
          </div>

          <div>
            <label htmlFor="pt-time" className="block text-xs font-semibold uppercase tracking-wide text-academy-muted mb-1">
              Preferred time
            </label>
            <select
              id="pt-time"
              value={timeSlot}
              onChange={(e) => setTimeSlot(e.target.value)}
              className="w-full rounded-xl border border-sky-200 bg-white px-3.5 py-2.5 text-sm text-academy-navy outline-none focus:border-academy-blue"
            >
              {ACADEMY_CONFIG.personalTimes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-t border-sky-100 pt-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-academy-muted">
              Package Fee
            </p>
            <p className="font-display text-4xl font-extrabold italic text-academy-blue tabular-nums leading-tight">
              ₹{finalAmount}
            </p>
            {offer.percent > 0 && (
              <p className="text-xs font-medium text-emerald-700 mt-0.5">
                {offer.label}: {offer.percent}% off (actual ₹{selectedPkg.price})
              </p>
            )}
          </div>

          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-academy-blue px-6 py-3.5 text-sm font-bold text-white transition hover:bg-blue-700 cursor-pointer whitespace-nowrap"
          >
            Continue to payment
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
        </form>
      </section>
    </Reveal3D>
  );
}
