import { useMemo, useState, FormEvent } from 'react';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { ACADEMY_CONFIG, getOfferForDate, getTodayISO } from '../lib/constants';
import { PendingJob } from '../lib/types';

interface PersonalTrainingProps {
  onStartPayment: (job: PendingJob) => void;
}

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
  const discountAmount = Math.round(selectedPkg.price * (offer.percent / 100));
  const finalAmount = Math.round(selectedPkg.price - discountAmount);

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
    <section id="coach" className="border-y border-slate-200 bg-white">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-20">
        <div className="mb-10 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-academy-blue">One-to-One Coaching</p>
            <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-tight text-academy-navy">
              Personal training
            </h2>
          </div>
          <p className="text-sm text-slate-600 max-w-md leading-relaxed">
            Dedicated court time with our national-level coach, tailored to competitive footwork, match strategy, and stroke mechanics.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-12 items-stretch">
          {/* Left Executive Summary / Package Matrix */}
          <div className="lg:col-span-5 rounded-xl bg-[#041b33] p-6 sm:p-7 text-white flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 text-sm text-sky-100/90">
                <ShieldCheck className="h-5 w-5 text-academy-lime shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-white">Eligibility Requirement</p>
                  <p className="mt-1 text-xs text-sky-200/80 leading-relaxed">
                    Reserved for competitive players holding a badminton association ID with at least State-level tournament participation.
                  </p>
                </div>
              </div>

              <div className="border-t border-white/10 pt-4 space-y-2">
                <p className="text-xs font-medium text-sky-300/80">Coaching Packages</p>
                <div className="divide-y divide-white/10">
                  {ACADEMY_CONFIG.personal.map((item, i) => {
                    const selected = pkgIndex === i;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => setPkgIndex(i)}
                        className={`w-full flex items-center justify-between py-2.5 text-left transition cursor-pointer ${
                          selected ? 'text-academy-lime' : 'text-sky-100/85 hover:text-white'
                        }`}
                      >
                        <span className="text-sm font-medium">{item.label}</span>
                        <span className="font-mono text-sm font-bold tabular-nums">
                          ₹{item.price.toLocaleString('en-IN')}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <p className="text-xs text-sky-200/70 border-t border-white/10 pt-4">
              Payments are verified directly by {ACADEMY_CONFIG.adminEmail}. Official receipts are issued immediately on approval.
            </p>
          </div>

          {/* Right Configurator Form */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-7 rounded-xl border border-slate-200 bg-[#f8fafc] p-6 sm:p-7 flex flex-col justify-between gap-6"
          >
            <div className="space-y-5">
              <div>
                <h3 className="text-base font-bold text-academy-navy">Configure Coaching Block</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select your preferred package, start date, and daily training window.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="pt-pkg" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Selected Package
                  </label>
                  <select
                    id="pt-pkg"
                    value={pkgIndex}
                    onChange={(e) => setPkgIndex(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-academy-navy outline-none focus:border-academy-blue"
                  >
                    {ACADEMY_CONFIG.personal.map((item, i) => (
                      <option key={item.label} value={i}>
                        {item.label} — ₹{item.price.toLocaleString('en-IN')}
                        {item.eligibleForOffer ? ' (Offer eligible)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="pt-date" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Start Date
                  </label>
                  <input
                    id="pt-date"
                    type="date"
                    min={today}
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-academy-navy outline-none focus:border-academy-blue"
                  />
                </div>

                <div>
                  <label htmlFor="pt-time" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Preferred Window
                  </label>
                  <select
                    id="pt-time"
                    value={timeSlot}
                    onChange={(e) => setTimeSlot(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-academy-navy outline-none focus:border-academy-blue"
                  >
                    {ACADEMY_CONFIG.personalTimes.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-5 space-y-4">
              <div className="space-y-1.5 text-xs text-slate-600">
                <div className="flex justify-between">
                  <span>{selectedPkg.label}</span>
                  <span className="font-mono tabular-nums text-academy-navy">
                    ₹{selectedPkg.price.toLocaleString('en-IN')}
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

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500">Package Fee</p>
                  <p className="font-mono text-3xl font-bold text-academy-navy tabular-nums leading-tight">
                    ₹{finalAmount.toLocaleString('en-IN')}
                  </p>
                </div>

                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-academy-blue px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 cursor-pointer whitespace-nowrap"
                >
                  Continue to Payment
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
