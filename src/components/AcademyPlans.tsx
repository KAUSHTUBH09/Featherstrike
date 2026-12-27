import { Check } from 'lucide-react';
import { ACADEMY_CONFIG } from '../lib/constants';
import { PendingJob } from '../lib/types';
import { Tilt3D } from './Tilt3D';
import { Reveal3D } from './Reveal3D';

interface AcademyPlansProps {
  onStartPayment: (job: PendingJob) => void;
}

export function AcademyPlans({ onStartPayment }: AcademyPlansProps) {
  return (
    <Reveal3D>
      <section id="join" className="mx-auto max-w-6xl px-4 py-14 sm:py-16">
        <div className="mb-6 space-y-2">
          <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.5)]">
            Join the academy
          </h2>
          <div className="rounded-2xl border border-white/15 bg-[#06284a]/94 px-5 py-3.5 text-sm text-white shadow-xl">
            <strong className="text-academy-lime">Eligibility:</strong> Playing level is required before checkout (State, National, or International for Advanced &amp; Professional). Badminton India (BAI) ID is optional.
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {ACADEMY_CONFIG.plans.map((plan) => (
            <Tilt3D key={plan.name} maxTilt={8} scale={1.03} className="rounded-2xl h-full">
              <div
                className={`flex h-full flex-col rounded-2xl border p-6 shadow-xl ${
                  plan.name === 'Professional'
                    ? 'border-academy-lime/45 bg-[#06284a]/96 text-white shadow-2xl'
                    : 'border-white/20 bg-white/97 text-academy-navy'
                }`}
              >
            <h3 className="font-display text-3xl font-extrabold uppercase tracking-wide">
              {plan.name}
            </h3>
            <p
              className={`font-display text-4xl font-extrabold italic tabular-nums mt-2 ${
                plan.name === 'Professional' ? 'text-academy-lime' : 'text-academy-blue'
              }`}
            >
              ₹{plan.price}
              <span
                className={`font-sans text-xs font-medium not-italic ml-1 ${
                  plan.name === 'Professional' ? 'text-sky-200' : 'text-academy-muted'
                }`}
              >
                / month
              </span>
            </p>
            <ul className="mt-5 mb-6 flex-1 space-y-2.5 text-sm">
              {plan.features.map((feat) => (
                <li key={feat} className="flex items-start gap-2">
                  <Check
                    className={`h-4 w-4 shrink-0 mt-0.5 ${
                      plan.name === 'Professional' ? 'text-academy-lime' : 'text-academy-blue'
                    }`}
                  />
                  <span className={plan.name === 'Professional' ? 'text-sky-100' : 'text-academy-navy/90'}>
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
              className={`w-full rounded-xl px-4 py-3 text-sm font-bold transition cursor-pointer ${
                plan.name === 'Professional'
                  ? 'bg-academy-lime text-academy-navy hover:bg-lime-300'
                  : 'bg-academy-blue text-white hover:bg-blue-700'
              }`}
            >
              Join {plan.name}
            </button>
              </div>
            </Tilt3D>
          ))}
        </div>
      </section>
    </Reveal3D>
  );
}
