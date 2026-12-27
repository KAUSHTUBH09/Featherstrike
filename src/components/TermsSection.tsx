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
    <section id="terms" className="mx-auto max-w-6xl px-4 py-14 sm:py-16">
      <div className="mb-8 space-y-2">
        <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.5)]">
          Terms &amp; Conditions
        </h2>
        <p className="text-sm text-sky-100/85 max-w-2xl leading-relaxed">
          Guidelines covering court bookings, payments, approvals, discounts, memberships, and player conduct at {ACADEMY_CONFIG.name}.
        </p>
      </div>

      <div className="rounded-3xl border border-academy-navy/10 bg-white p-6 sm:p-8 shadow-sm">
        <div className="grid gap-x-10 gap-y-7 md:grid-cols-2">
          {TERMS.map((item) => (
            <div key={item.number} className="space-y-1.5 border-t border-sky-100 pt-4 first:border-t-0 first:pt-0 md:[&:nth-child(2)]:border-t-0 md:[&:nth-child(2)]:pt-0">
              <p className="font-mono text-xs font-semibold text-academy-blue tabular-nums">
                {item.number}
              </p>
              <h3 className="font-display text-2xl font-bold uppercase text-academy-navy leading-tight">
                {item.title}
              </h3>
              <p className="text-sm text-academy-muted leading-relaxed">
                {item.body}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-8 border-t border-sky-100 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-academy-muted">
          <p>
            Questions about these terms? Call <span className="font-semibold text-academy-navy">{ACADEMY_CONFIG.phoneDisplay}</span> or ask the Academy Helper chat.
          </p>
          <p className="text-academy-muted">
            {ACADEMY_CONFIG.address}
          </p>
        </div>
      </div>
    </section>
  );
}
