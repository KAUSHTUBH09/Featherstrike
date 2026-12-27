import { ArrowRight, CheckCircle2, Clock, IndianRupee, Star, Users } from 'lucide-react';
import { AdminMemberSummary, BookingRecord, ReviewRecord } from '../../lib/types';
import { formatTimestamp } from '../../lib/constants';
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

  // Revenue by category (approved only)
  const catCourt = approved
    .filter((b) => b.type === 'court')
    .reduce((s, b) => s + b.amount, 0);
  const catPersonal = approved
    .filter((b) => b.type === 'personal')
    .reduce((s, b) => s + b.amount, 0);
  const catMembership = approved
    .filter((b) => b.type === 'membership')
    .reduce((s, b) => s + b.amount, 0);
  const maxCat = Math.max(catCourt, catPersonal, catMembership, 1);

  // Payment method mix (approved only)
  const upiTotal = approved
    .filter((b) => b.paymentMethod === 'UPI')
    .reduce((s, b) => s + b.amount, 0);
  const cashTotal = approved
    .filter((b) => b.paymentMethod === 'Cash')
    .reduce((s, b) => s + b.amount, 0);
  const upiShare = approvedRevenue > 0 ? Math.round((upiTotal / approvedRevenue) * 100) : 0;

  // Last 7 days revenue & booking volume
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
      {/* Executive KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Approved Revenue</span>
            <IndianRupee className="h-3.5 w-3.5 text-emerald-600" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {formatINR(approvedRevenue)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {approved.length} paid booking{approved.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
          <div className="flex items-center justify-between text-xs font-medium text-amber-800">
            <span>Pending Review</span>
            <Clock className="h-3.5 w-3.5 text-amber-600" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-amber-900 tabular-nums">
            {pending.length}
          </p>
          <p className="mt-1 text-[11px] text-amber-800/80 tabular-nums">
            {formatINR(pendingValue)} awaiting
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Members</span>
            <Users className="h-3.5 w-3.5 text-academy-blue" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {members.length}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Registered players</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Approval Rate</span>
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {decidedTotal > 0 ? `${approvalRate}%` : '—'}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {rejected.length} rejected
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Avg Rating</span>
            <Star className="h-3.5 w-3.5 text-amber-500" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {avgRating}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {reviews.length} review{reviews.length === 1 ? '' : 's'}
          </p>
        </div>
      </div>

      {/* Analytics Row */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* 7-Day Revenue Chart */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-baseline justify-between gap-2 mb-5">
            <div>
              <h3 className="text-sm font-bold text-slate-900">7-Day Approved Revenue</h3>
              <p className="text-xs text-slate-500">Daily total from approved bookings</p>
            </div>
            <span className="font-mono text-xs font-semibold text-slate-600 tabular-nums">
              {formatINR(days.reduce((s, d) => s + d.revenue, 0))} last 7d
            </span>
          </div>

          <div className="grid grid-cols-7 gap-2 items-end h-40 pt-4">
            {days.map((d) => {
              const pct = d.revenue > 0 ? Math.max(8, Math.round((d.revenue / maxDayRevenue) * 100)) : 3;
              return (
                <div key={d.iso} className="flex flex-col items-center gap-1.5 h-full justify-end">
                  <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                    {d.revenue > 0 ? formatINR(d.revenue) : '—'}
                  </span>
                  <div className="w-full max-w-[38px] flex-1 flex items-end">
                    <div
                      style={{ height: `${pct}%` }}
                      title={`${d.iso}: ${formatINR(d.revenue)} (${d.count} bookings)`}
                      className={`w-full rounded-t-md transition-all ${
                        d.revenue > 0 ? 'bg-academy-blue' : 'bg-slate-200'
                      }`}
                    />
                  </div>
                  <span className="text-[11px] font-medium text-slate-600">{d.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Revenue Breakdown & Payment Split */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Revenue by Category</h3>
            {[
              { label: 'Court Bookings', amount: catCourt, color: 'bg-academy-blue' },
              { label: 'Personal Coaching', amount: catPersonal, color: 'bg-academy-navy' },
              { label: 'Academy Plans', amount: catMembership, color: 'bg-emerald-600' },
            ].map((row) => (
              <div key={row.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">{row.label}</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatINR(row.amount)}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${row.color}`}
                    style={{ width: `${row.amount > 0 ? Math.max(4, (row.amount / maxCat) * 100) : 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="border-t border-slate-100 pt-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700">Payment Method Mix</span>
              <span className="font-mono text-slate-500 tabular-nums">
                UPI {upiShare}% · Cash {approvedRevenue > 0 ? 100 - upiShare : 0}%
              </span>
            </div>
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100">
              {approvedRevenue > 0 && (
                <>
                  <div className="bg-academy-blue" style={{ width: `${upiShare}%` }} />
                  <div className="bg-amber-500" style={{ width: `${100 - upiShare}%` }} />
                </>
              )}
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
              <span>UPI: {formatINR(upiTotal)}</span>
              <span>Cash: {formatINR(cashTotal)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Actionable Pending Queue */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Pending Approval Queue ({pending.length})
            </h3>
            <p className="text-xs text-slate-500">
              Approve verified payments to notify members immediately
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('bookings')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-academy-blue hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            View all bookings
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {pending.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-slate-500">
            All caught up — no pending bookings awaiting review.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-2.5 px-4">Member</th>
                  <th className="py-2.5 px-4">Booking</th>
                  <th className="py-2.5 px-4">Payment</th>
                  <th className="py-2.5 px-4 text-right">Amount</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {pending.slice(0, 6).map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <p className="font-semibold text-slate-900">{b.userName}</p>
                      <p className="font-mono text-[11px] text-slate-500">{b.memberId}</p>
                    </td>
                    <td className="py-2.5 px-4">
                      <p className="font-medium text-slate-900">{b.title}</p>
                      <p className="text-[11px] text-slate-500 truncate max-w-[260px]">{b.summary}</p>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <p className="font-mono font-medium text-slate-800">
                        {b.paymentMethod === 'UPI' ? `UPI · ${b.utr}` : 'Cash'}
                      </p>
                      <p className="text-[11px] text-slate-500">{formatTimestamp(b.createdAt)}</p>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatINR(b.amount)}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === b.id}
                          onClick={() => onQuickDecision(b, 'reject')}
                          className="rounded-md border border-red-200 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          disabled={busyId === b.id}
                          onClick={() => onQuickDecision(b, 'approve')}
                          className="rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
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
