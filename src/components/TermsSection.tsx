import {
  Award,
  CalendarCheck,
  Clock,
  Footprints,
  MapPin,
  Percent,
  Phone,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { ACADEMY_CONFIG } from '../lib/constants';
import { Reveal3D } from './Reveal3D';
import { Tilt3D } from './Tilt3D';

interface TermItem {
  number: string;
  title: string;
  body: string;
  icon: typeof ShieldCheck;
}

const TERMS: TermItem[] = [
  {
    number: '01',
    title: 'Court Bookings & Check-In',
    body: 'Featherstrike operates six indoor synthetic courts (C1–C6) with sessions starting at 5 AM daily. Slots are reserved on a first-come, first-served basis and remain held until confirmed by the academy administrator. Please arrive 10 minutes early and present your digital Featherstrike Academy ID card at check-in.',
    icon: CalendarCheck,
  },
  {
    number: '02',
    title: 'Payments, Verification & Receipts',
    body: `Payments may be completed via verified UPI QR with mandatory receipt screenshot proof (showing Successful status, exact amount, and UPI ID ${ACADEMY_CONFIG.upiVpa}), live Razorpay gateway when active, or Cash on arrival. Manual UTR typing is disabled to prevent fake submissions. Once confirmed in the Admin Portal, you receive an official printable receipt.`,
    icon: ShieldCheck,
  },
  {
    number: '03',
    title: 'Cancellations & Released Slots',
    body: `If a payment cannot be verified or is rejected by the administrator, any held court slots are automatically released back for other players. For rescheduling or cancellation inquiries, contact the academy desk at ${ACADEMY_CONFIG.phoneDisplay} at least 4 hours before your scheduled session.`,
    icon: RefreshCw,
  },
  {
    number: '04',
    title: 'Offers & Discounts',
    body: 'The Weekend special (15% off) applies on Saturdays and Sundays to court bookings and single 1-hour personal training sessions. The Occasion offer (flat 29% off) applies on New Year, Republic Day, Independence Day, Gandhi Jayanti, and Christmas. Offers apply to the base slot price and cannot be combined.',
    icon: Percent,
  },
  {
    number: '05',
    title: 'Memberships & Level Eligibility',
    body: 'Monthly academy plans (Beginner, Intermediate, Advanced, and Professional) follow the published weekly training schedule. Players must declare their playing level (required) before checkout; Advanced, Professional, and Personal Training require State, National, or International level play. Badminton India (BAI) ID is optional.',
    icon: Award,
  },
  {
    number: '06',
    title: 'Court Etiquette, Footwear & Safety',
    body: 'Clean, non-marking indoor badminton shoes are mandatory on all synthetic courts to protect the playing surface and prevent injury. Players are responsible for their personal belongings and for ensuring they are medically fit to participate in physical training and matches.',
    icon: Footprints,
  },
  {
    number: '07',
    title: 'Accounts, Digital ID & Privacy',
    body: 'Members must provide accurate registration details (name, valid email ID, 10-digit mobile number, and clear live portrait photo) for their digital Academy ID. Account details, receipt proofs, and booking history are used solely for academy operations, approvals, and receipts, and are never shared publicly with other members.',
    icon: UserCheck,
  },
  {
    number: '08',
    title: 'Schedule & Policy Updates',
    body: 'Featherstrike Badminton Academy reserves the right to adjust court availability for maintenance, tournaments, or holidays, and to update these Terms & Conditions as needed. Continued use of the booking portal indicates acceptance of the latest published terms.',
    icon: Clock,
  },
];

export function TermsSection() {
  return (
    <Reveal3D>
      <section id="terms" className="mx-auto max-w-6xl px-4 py-16 sm:py-20 overflow-x-clip">
        {/* Dramatic 3D Header */}
        <div className="mb-9 space-y-2.5 max-w-2xl">
          <p className="font-mono text-xs sm:text-sm font-bold tracking-[0.26em] uppercase text-academy-lime drop-shadow-[0_0_16px_rgba(216,255,62,0.45)]">
            Academy Charter · Policies &amp; Conduct
          </p>
          <h2 className="font-display text-4xl sm:text-6xl font-extrabold uppercase tracking-tight text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.6)] leading-[0.95]">
            Terms &amp; Conditions
          </h2>
          <p className="text-sm sm:text-base text-sky-100/85 leading-relaxed">
            Clear guidelines covering court bookings, verified payments, discounts, memberships,
            and player conduct at {ACADEMY_CONFIG.name}.
          </p>
        </div>

        {/* 8-Card 3D Charter Grid */}
        <div className="grid gap-4 md:grid-cols-2">
          {TERMS.map((item) => {
            const Icon = item.icon;
            return (
              <Tilt3D key={item.number} maxTilt={4} scale={1.012} className="rounded-2xl h-full">
                <div className="relative h-full overflow-hidden rounded-2xl border border-white/15 bg-[#051a36]/92 p-6 text-white shadow-xl space-y-3">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none select-none absolute -right-2 -top-4 font-display text-8xl font-extrabold italic leading-none text-white/[0.04]"
                  >
                    {item.number}
                  </span>

                  <div className="relative flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-academy-lime/35 bg-academy-lime/12 shrink-0">
                      <Icon className="h-5 w-5 text-academy-lime" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-sky-300/80 tabular-nums">
                        Clause {item.number}
                      </p>
                      <h3 className="font-display text-2xl font-bold uppercase leading-tight text-white">
                        {item.title}
                      </h3>
                    </div>
                  </div>

                  <p className="relative text-sm text-sky-100/82 leading-relaxed">{item.body}</p>
                </div>
              </Tilt3D>
            );
          })}
        </div>

        {/* Support Strip */}
        <div className="mt-6 rounded-2xl border border-white/15 bg-[#041428]/94 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-sky-200/85 shadow-xl">
          <p className="flex items-center gap-2">
            <Phone className="h-4 w-4 text-academy-lime shrink-0" />
            <span>
              Questions about these terms? Call{' '}
              <strong className="text-white">{ACADEMY_CONFIG.phoneDisplay}</strong> or ask the
              Academy Helper chat.
            </span>
          </p>
          <p className="flex items-center gap-1.5 text-sky-200/80 shrink-0">
            <MapPin className="h-3.5 w-3.5 text-academy-lime shrink-0" />
            <span>{ACADEMY_CONFIG.address}</span>
          </p>
        </div>
      </section>
    </Reveal3D>
  );
}
