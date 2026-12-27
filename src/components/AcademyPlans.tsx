import { useState } from 'react';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import { ACADEMY_CONFIG } from '../lib/constants';
import { PendingJob } from '../lib/types';

interface AcademyPlansProps {
  onStartPayment: (job: PendingJob) => void;
}

const COMPARISON_ROWS = [
  { label: 'Monthly Fee', values: ['₹1,500', '₹2,200', '₹3,200', '₹9,000'] },
  { label: 'Association ID Required', values: ['No', 'No', 'Yes (State+)', 'Yes (State+)'] },
  { label: 'On-Court Days / Week', values: ['5 days', '5 days', '4 days', '4 days'] },
  { label: 'Physical Conditioning', values: ['2 days', '2 days', '2 days', '1 day'] },
  { label: 'Daily Schedule', values: ['Standard', 'Standard', '3 hrs (AM + PM)', '6 hrs (5–8 AM & PM)'] },
  { label: 'Match Practice', values: ['Drills', 'Drills', 'Inter-academy', 'Weekly + Monthly Tourney'] },
  { label: 'Coach Assignment', values: ['Academy Coach', 'Academy Coach', 'Senior Coach', 'International Coach'] },
];

export function AcademyPlans({ onStartPayment }: AcademyPlansProps) {
  const [showMatrix, setShowMatrix] = useState(false);

  return (
    <section id="join" className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-20">
      <div className="mb-10 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-academy-blue">Structured Monthly Programs</p>
          <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-tight text-academy-navy">
            Academy memberships
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setShowMatrix((v) => !v)}
          className="inline-flex items-center gap-1.5 self-start lg:self-auto rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-academy-navy hover:bg-slate-50 transition cursor-pointer whitespace-nowrap"
        >
          {showMatrix ? 'Hide Plan Comparison' : 'Compare All Plans'}
          {showMatrix ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4 items-stretch">
        {ACADEMY_CONFIG.plans.map((plan) => {
          const isPro = plan.name === 'Professional';
          return (
            <div
              key={plan.name}
              className={`flex flex-col rounded-xl border p-6 transition ${
                isPro
                  ? 'border-academy-navy bg-[#041b33] text-white'
                  : 'border-slate-200 bg-white text-academy-navy hover:border-academy-blue/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p
                  className={`text-xs font-medium ${
                    isPro ? 'text-academy-lime' : 'text-slate-500'
                  }`}
                >
                  {plan.needId ? 'State+ · ID Required' : 'Open to All'}
                </p>
              </div>

              <h3 className="mt-2 font-display text-3xl font-extrabold uppercase tracking-wide">
                {plan.name}
              </h3>

              <div className="mt-3 pb-5 border-b border-current/10">
                <p
                  className={`font-mono text-3xl font-bold tabular-nums ${
                    isPro ? 'text-academy-lime' : 'text-academy-navy'
                  }`}
                >
                  ₹{plan.price.toLocaleString('en-IN')}
                </p>
                <p className={`text-xs mt-0.5 ${isPro ? 'text-sky-200/80' : 'text-slate-500'}`}>
                  per month
                </p>
              </div>

              <ul className="my-5 flex-1 space-y-2.5 text-sm">
                {plan.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2">
                    <Check
                      className={`h-4 w-4 shrink-0 mt-0.5 ${
                        isPro ? 'text-academy-lime' : 'text-academy-blue'
                      }`}
                    />
                    <span className={isPro ? 'text-sky-100/90' : 'text-slate-700'}>
                      {feat}
                    </span>
                  </li>
                ))}
              </ul>

              <button
                type="button"
                onClick={() =>
                  onStartPayment({
                    type: 'membership',
                    title: `${plan.name} membership`,
                    summary: plan.features.join('; '),
                    slotKeys: [],
                    baseAmount: plan.price,
                    discountPercent: 0,
                    amount: plan.price,
                    needId: plan.needId,
                  })
                }
                className={`w-full rounded-lg px-4 py-2.5 text-sm font-semibold transition cursor-pointer ${
                  isPro
                    ? 'bg-academy-lime text-academy-navy hover:bg-lime-300'
                    : 'bg-academy-navy text-white hover:bg-[#0a3b6c]'
                }`}
              >
                Enroll in {plan.name}
              </button>
            </div>
          );
        })}
      </div>

      {showMatrix && (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[640px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
                  <th className="px-5 py-3.5">Feature</th>
                  {ACADEMY_CONFIG.plans.map((p) => (
                    <th key={p.name} className="px-4 py-3.5 font-display text-lg uppercase tracking-wide text-academy-navy">
                      {p.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.label} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-semibold text-slate-700">{row.label}</td>
                    {row.values.map((val, idx) => (
                      <td key={idx} className="px-4 py-3 font-mono tabular-nums text-slate-600">
                        {val}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <p className="mt-4 text-xs text-slate-500">
        Beginner and Intermediate batches are open to all players. Advanced and Professional tiers require a valid badminton association ID and verified State-level participation.
      </p>
    </section>
  );
}
