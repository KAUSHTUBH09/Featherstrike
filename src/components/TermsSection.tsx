import { ACADEMY_CONFIG } from '../lib/constants';

interface TermItem {
  number: string;
  title: string;
  body: string;
}

const TERMS: TermItem[] = [
  {
    number: '01',
    title: 'Court Bookings & Check-In',
    body: 'Featherstrike operates six indoor synthetic courts (C1–C6) with sessions starting at 5 AM daily. Slots are reserved on a first-come, first-served basis and remain in pending status until verified by the academy administrator. Please arrive 10 minutes early and present your digital Featherstrike Academy ID card at check-in.',
  },
  {
    number: '02',
    title: 'Payments, Verification & Receipts',
    body: 'Payments may be made via PhonePe UPI (exact 12-digit UTR number required) or Cash on arrival. Submitting a payment request does not immediately confirm a slot—every booking is reviewed inside the Featherstrike Admin Portal. Upon approval, members receive an on-screen welcome notification and an official printable receipt.',
  },
  {
    number: '03',
    title: 'Cancellations & Released Slots',
    body: `If a payment cannot be verified or is rejected by the administrator, any held court slots are automatically released back for other players. For rescheduling or cancellation inquiries, contact the academy desk at ${ACADEMY_CONFIG.phoneDisplay} at least 4 hours before your scheduled session.`,
  },
  {
    number: '04',
    title: 'Offers & Discounts',
    body: 'The Weekend special (15% off) applies on Saturdays and Sundays to court bookings and single 1-hour personal training sessions. The Occasion offer (flat 29% off) applies on New Year, Republic Day, Independence Day, Gandhi Jayanti, and Christmas. Offers apply to the actual slot price and cannot be combined.',
  },
  {
    number: '05',
    title: 'Memberships & Level Eligibility',
    body: 'Monthly academy plans (Beginner, Intermediate, Advanced, and Professional) follow the published weekly training schedule. Advanced and Professional plans require a valid Association ID and verified State, National, or International level participation.',
  },
  {
    number: '06',
    title: 'Court Etiquette, Footwear & Safety',
    body: 'Clean, non-marking indoor badminton shoes are mandatory on all synthetic courts to protect the playing surface and prevent injury. Players are responsible for their personal belongings and for ensuring they are medically fit to participate in physical training and matches.',
  },
  {
    number: '07',
    title: 'Accounts, Digital ID & Privacy',
    body: 'Members must provide accurate registration details (name, valid email ID, 10-digit mobile number, and clear live portrait photo) for their digital Academy ID. Account details and booking history are used solely for academy operations, approvals, and receipts, and are never shared publicly with other members.',
  },
  {
    number: '08',
    title: 'Schedule & Policy Updates',
    body: 'Featherstrike Badminton Academy reserves the right to adjust court availability for maintenance, tournaments, or holidays, and to update these Terms & Conditions as needed. Continued use of the booking portal indicates acceptance of the latest published terms.',
  },
];

export function TermsSection() {
  return (
    <section id="terms" className="border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-20">
        <div className="mb-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-academy-blue">Policies &amp; Conduct</p>
            <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-tight text-academy-navy">
              Terms &amp; Conditions
            </h2>
          </div>
          <p className="text-sm text-slate-600 max-w-md leading-relaxed">
            Clear guidelines governing court bookings, payment verification, discounts, memberships, and player conduct at {ACADEMY_CONFIG.name}.
          </p>
        </div>

        <div className="grid gap-x-12 gap-y-8 md:grid-cols-2 border-t border-slate-200 pt-8">
          {TERMS.map((item) => (
            <div key={item.number} className="space-y-2 pb-6 border-b border-slate-100">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-xs font-semibold text-academy-blue tabular-nums">
                  {item.number}
                </span>
                <h3 className="font-display text-2xl font-bold uppercase tracking-wide text-academy-navy leading-tight">
                  {item.title}
                </h3>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed pl-7">
                {item.body}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
          <p>
            Questions about these terms? Call{' '}
            <span className="font-semibold text-academy-navy font-mono tabular-nums">
              {ACADEMY_CONFIG.phoneDisplay}
            </span>{' '}
            or ask the Academy Helper chat.
          </p>
          <p>{ACADEMY_CONFIG.address}</p>
        </div>
      </div>
    </section>
  );
}
