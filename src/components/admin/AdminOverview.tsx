import { ArrowRight, CheckCircle2, Clock, IndianRupee, Star, Users } from 'lucide-react';
import { AdminMemberSummary, BookingRecord, ReviewRecord } from '../../lib/types';
import { formatTimestamp } from '../../lib/constants';
import { Tilt3D } from '../Tilt3D';
import { formatINR, getIndiaTodayISO } from './adminUtils';

interface AdminOverviewProps {
  bookings: BookingRecord[];
  members: AdminMemberSummary[];
  reviews: ReviewRecord[];
  busyId: string | null;
  onQuickDecision: (booking: BookingRecord, decision: 'approve' | 'reject') => void;
  onNavigate: (tab: 'bookings' | 'schedule' | 'members' | 'payments' | 'reviews') => void;
}

export function AdminOverview({
  bookings,
  members,
  reviews,
  busyId,
  onQuickDecision,
  onNavigate,
}: AdminOverviewProps) {
  const approved = bookings.filter((b) => b.status === 'approved');
  const pending = bookings.filter((b) => b.status === 'pending');
  const rejected = bookings.filter((b) => b.status === 'rejected');

  const approvedRevenue = approved.reduce((s, b) => s + b.amount, 0);
  const pendingValue = pending.reduce((s, b) => s + b.amount, 0);
  const decidedTotal = approved.length + rejected.length;
  const approvalRate = decidedTotal > 0 ? Math.round((approved.length / decidedTotal) * 100) : 0;

  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)
      : '—';

  const catCourt = approved.filter((b) => b.type === 'court').reduce((s, b) => s + b.amount, 0);
  const catPersonal = approved
    .filter((b) => b.type === 'personal')
    .reduce((s, b) => s + b.amount, 0);
  const catMembership = approved
    .filter((b) => b.type === 'membership')
    .reduce((s, b) => s + b.amount, 0);
  const maxCat = Math.max(catCourt, catPersonal, catMembership, 1);

  const upiTotal = approved
    .filter((b) => b.paymentMethod === 'UPI')
    .reduce((s, b) => s + b.amount, 0);
  const cashTotal = approved
    .filter((b) => b.paymentMethod === 'Cash')
    .reduce((s, b) => s + b.amount, 0);
  const upiShare = approvedRevenue > 0 ? Math.round((upiTotal / approvedRevenue) * 100) : 0;

  const todayStr = getIndiaTodayISO();
  const baseDate = new Date(`${todayStr}T00:00:00`);
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(baseDate);
    d.setDate(baseDate.getDate() - (6 - i));
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const iso = `${y}-${m}-${day}`;
    const label = d.toLocaleDateString('en-IN', { weekday: 'short' });
    const dayBookings = bookings.filter((b) => (b.createdAt || '').slice(0, 10) === iso);
    const dayRevenue = dayBookings
      .filter((b) => b.status === 'approved')
      .reduce((s, b) => s + b.amount, 0);
    return { iso, label, count: dayBookings.length, revenue: dayRevenue };
  });
  const maxDayRevenue = Math.max(...days.map((d) => d.revenue), 1);

  return (
    <div className="space-y-6">
      {/* 3D Executive KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5 perspective-1400">
        <Tilt3D maxTilt={7} scale={1.02} className="rounded-2xl col-span-2 lg:col-span-1">
          <div className="h-full rounded-2xl border border-academy-lime/35 bg-gradient-to-br from-[#092b52]/92 via-[#051a36]/94 to-[#030e1f]/96 p-4 shadow-xl">
            <div className="flex items-center justify-between text-xs font-semibold text-sky-200/80">
              <span>Approved Revenue</span>
              <IndianRupee className="h-4 w-4 text-academy-lime" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold text-academy-lime tabular-nums">
              {formatINR(approvedRevenue)}
            </p>
            <p className="mt-1 text-[11px] text-sky-200/70 tabular-nums">
              {approved.length} paid booking{approved.length === 1 ? '' : 's'}
            </p>
          </div>
        </Tilt3D>

        <Tilt3D maxTilt={7} scale={1.02} className="rounded-2xl">
          <div className="h-full rounded-2xl border border-amber-400/35 bg-gradient-to-br from-[#2b2109]/85 via-[#0f172a]/92 to-[#041021]/95 p-4 shadow-xl">
            <div className="flex items-center justify-between text-xs font-semibold text-amber-200/90">
              <span>Pending Review</span>
              <Clock className="h-4 w-4 text-amber-300" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold text-amber-300 tabular-nums">
              {pending.length}
            </p>
            <p className="mt-1 text-[11px] text-amber-200/75 tabular-nums">
              {formatINR(pendingValue)} awaiting
            </p>
          </div>
        </Tilt3D>

        <Tilt3D maxTilt={7} scale={1.02} className="rounded-2xl">
          <div className="h-full rounded-2xl border border-white/14 bg-gradient-to-br from-[#072244]/92 via-[#051a36]/94 to-[#030e1f]/96 p-4 shadow-xl">
            <div className="flex items-center justify-between text-xs font-semibold text-sky-200/80">
              <span>Members</span>
              <Users className="h-4 w-4 text-sky-300" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
              {members.length}
            </p>
            <p className="mt-1 text-[11px] text-sky-200/70">Registered players</p>
          </div>
        </Tilt3D>

        <Tilt3D maxTilt={7} scale={1.02} className="rounded-2xl">
          <div className="h-full rounded-2xl border border-white/14 bg-gradient-to-br from-[#072244]/92 via-[#051a36]/94 to-[#030e1f]/96 p-4 shadow-xl">
            <div className="flex items-center justify-between text-xs font-semibold text-sky-200/80">
              <span>Approval Rate</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-300" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
              {decidedTotal > 0 ? `${approvalRate}%` : '—'}
            </p>
            <p className="mt-1 text-[11px] text-sky-200/70 tabular-nums">
              {rejected.length} rejected
            </p>
          </div>
        </Tilt3D>

        <Tilt3D maxTilt={7} scale={1.02} className="rounded-2xl">
          <div className="h-full rounded-2xl border border-white/14 bg-gradient-to-br from-[#072244]/92 via-[#051a36]/94 to-[#030e1f]/96 p-4 shadow-xl">
            <div className="flex items-center justify-between text-xs font-semibold text-sky-200/80">
              <span>Avg Rating</span>
              <Star className="h-4 w-4 text-amber-300" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
              {avgRating}
            </p>
            <p className="mt-1 text-[11px] text-sky-200/70 tabular-nums">
              {reviews.length} review{reviews.length === 1 ? '' : 's'}
            </p>
          </div>
        </Tilt3D>
      </div>

      {/* Analytics Row */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* 7-Day Revenue Chart */}
        <div className="lg:col-span-7 rounded-2xl border border-white/14 bg-[#051a36]/88 p-5 shadow-xl backdrop-blur-md">
          <div className="flex items-baseline justify-between gap-2 mb-5">
            <div>
              <h3 className="font-display text-2xl font-extrabold uppercase text-white leading-none">
                7-Day Approved Revenue
              </h3>
              <p className="text-xs text-sky-200/70 mt-1">Daily total from approved bookings</p>
            </div>
            <span className="font-mono text-xs font-bold text-academy-lime tabular-nums">
              {formatINR(days.reduce((s, d) => s + d.revenue, 0))} last 7d
            </span>
          </div>

          <div className="grid grid-cols-7 gap-2 items-end h-44 pt-4">
            {days.map((d) => {
              const pct =
                d.revenue > 0 ? Math.max(10, Math.round((d.revenue / maxDayRevenue) * 100)) : 4;
              return (
                <div key={d.iso} className="flex flex-col items-center gap-1.5 h-full justify-end">
                  <span className="font-mono text-[10px] text-sky-200/75 tabular-nums">
                    {d.revenue > 0 ? formatINR(d.revenue) : '—'}
                  </span>
                  <div className="w-full max-w-[40px] flex-1 flex items-end">
                    <div
                      style={{ height: `${pct}%` }}
                      title={`${d.iso}: ${formatINR(d.revenue)} (${d.count} bookings)`}
                      className={`w-full rounded-t-lg transition-all ${
                        d.revenue > 0
                          ? 'bg-gradient-to-t from-sky-500 to-academy-lime shadow-[0_0_16px_rgba(216,255,62,0.28)]'
                          : 'bg-white/10'
                      }`}
                    />
                  </div>
                  <span className="text-[11px] font-semibold text-sky-200/80">{d.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Revenue Breakdown & Payment Split */}
        <div className="lg:col-span-5 rounded-2xl border border-white/14 bg-[#051a36]/88 p-5 shadow-xl backdrop-blur-md flex flex-col justify-between gap-5">
          <div className="space-y-3.5">
            <h3 className="font-display text-2xl font-extrabold uppercase text-white leading-none">
              Revenue by Category
            </h3>
            {[
              { label: 'Court Bookings', amount: catCourt, color: 'from-sky-500 to-cyan-300' },
              {
                label: 'Personal Coaching',
                amount: catPersonal,
                color: 'from-academy-lime to-emerald-400',
              },
              {
                label: 'Academy Plans',
                amount: catMembership,
                color: 'from-amber-400 to-yellow-200',
              },
            ].map((row) => (
              <div key={row.label} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-sky-100">{row.label}</span>
                  <span className="font-mono font-bold text-white tabular-nums">
                    {formatINR(row.amount)}
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full bg-gradient-to-r ${row.color}`}
                    style={{
                      width: `${row.amount > 0 ? Math.max(5, (row.amount / maxCat) * 100) : 0}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="border-t border-white/10 pt-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-sky-100">Payment Method Mix</span>
              <span className="font-mono text-sky-200/75 tabular-nums">
                UPI {upiShare}% · Cash {approvedRevenue > 0 ? 100 - upiShare : 0}%
              </span>
            </div>
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/10">
              {approvedRevenue > 0 && (
                <>
                  <div className="bg-sky-400" style={{ width: `${upiShare}%` }} />
                  <div className="bg-amber-400" style={{ width: `${100 - upiShare}%` }} />
                </>
              )}
            </div>
            <div className="flex items-center justify-between text-[11px] text-sky-200/70 tabular-nums">
              <span>UPI: {formatINR(upiTotal)}</span>
              <span>Cash: {formatINR(cashTotal)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Actionable Pending Queue */}
      <div className="rounded-2xl border border-white/14 bg-[#051a36]/88 overflow-hidden shadow-xl backdrop-blur-md">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/10">
          <div>
            <h3 className="font-display text-2xl font-extrabold uppercase text-white leading-none">
              Pending Approval Queue ({pending.length})
            </h3>
            <p className="text-xs text-sky-200/70 mt-1">
              Approve verified payments to notify members immediately
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('bookings')}
            className="inline-flex items-center gap-1 text-xs font-bold text-academy-lime hover:text-lime-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            View all bookings
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {pending.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-sky-200/70">
            All caught up — no pending bookings awaiting review.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 bg-[#031024]/65 text-[11px] font-mono font-bold uppercase tracking-wider text-sky-300/80">
                  <th className="py-3 px-4">Member</th>
                  <th className="py-3 px-4">Booking</th>
                  <th className="py-3 px-4">Payment</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8 text-xs">
                {pending.slice(0, 6).map((b) => (
                  <tr key={b.id} className="hover:bg-white/5 transition">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-bold text-white">{b.userName}</p>
                      <p className="font-mono text-[11px] text-academy-lime/90">{b.memberId}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-sky-100">{b.title}</p>
                      <p className="text-[11px] text-sky-200/65 truncate max-w-[260px]">
                        {b.summary}
                      </p>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-mono font-semibold text-white">
                        {b.paymentMethod === 'UPI' ? `UPI · ${b.utr}` : 'Cash'}
                      </p>
                      <p className="text-[11px] text-sky-200/65">{formatTimestamp(b.createdAt)}</p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-academy-lime tabular-nums whitespace-nowrap">
                      {formatINR(b.amount)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === b.id}
                          onClick={() => onQuickDecision(b, 'reject')}
                          className="rounded-lg border border-red-400/40 bg-red-500/15 px-3 py-1.5 text-[11px] font-bold text-red-200 hover:bg-red-500/25 disabled:opacity-50 cursor-pointer"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          disabled={busyId === b.id}
                          onClick={() => onQuickDecision(b, 'approve')}
                          className="rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
                        >
                          Approve
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
