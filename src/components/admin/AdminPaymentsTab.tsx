import { useEffect, useMemo, useState } from 'react';
import { Download, Lock, Printer, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
import { api } from '../../lib/api';
import { BookingRecord } from '../../lib/types';
import { formatTimestamp } from '../../lib/constants';
import { Tilt3D } from '../Tilt3D';
import { downloadCSV, formatINR } from './adminUtils';

interface AdminPaymentsTabProps {
  bookings: BookingRecord[];
  onViewReceipt: (booking: BookingRecord) => void;
}

export function AdminPaymentsTab({ bookings, onViewReceipt }: AdminPaymentsTabProps) {
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState<'all' | 'UPI' | 'Cash'>('all');
  const [gatewayStatus, setGatewayStatus] = useState<{
    loaded: boolean;
    razorpayEnabled: boolean;
    webhookConfigured: boolean;
    screenshotVerifyEnabled: boolean;
    expectedUpiId: string;
  }>({
    loaded: false,
    razorpayEnabled: false,
    webhookConfigured: false,
    screenshotVerifyEnabled: false,
    expectedUpiId: '7878007433.wallet@phonepe',
  });

  useEffect(() => {
    let active = true;
    api
      .getPaymentConfig()
      .then((cfg) => {
        if (!active) return;
        setGatewayStatus({
          loaded: true,
          razorpayEnabled: cfg.razorpayEnabled,
          webhookConfigured: cfg.webhookConfigured,
          screenshotVerifyEnabled: cfg.screenshotVerifyEnabled,
          expectedUpiId: cfg.expectedUpiId || '7878007433.wallet@phonepe',
        });
      })
      .catch(() => {
        if (active) setGatewayStatus((s) => ({ ...s, loaded: true }));
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings.filter((b) => {
      if (methodFilter !== 'all' && b.paymentMethod !== methodFilter) return false;
      if (!q) return true;
      return [
        b.receiptNumber || '',
        b.utr || '',
        b.id,
        b.userName,
        b.memberId,
        b.title,
      ].some((v) => v.toLowerCase().includes(q));
    });
  }, [bookings, search, methodFilter]);

  const approvedSum = filtered
    .filter((b) => b.status === 'approved')
    .reduce((s, b) => s + b.amount, 0);
  const pendingSum = filtered
    .filter((b) => b.status === 'pending')
    .reduce((s, b) => s + b.amount, 0);
  const discountSum = filtered
    .filter((b) => b.status === 'approved')
    .reduce((s, b) => s + Math.max(0, b.baseAmount - b.amount), 0);

  const handleExport = () => {
    downloadCSV(
      `featherstrike-ledger-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Date', 'Receipt No', 'Booking Ref', 'Member', 'Member ID', 'Method', 'UTR', 'Base Amount', 'Discount', 'Final Amount', 'Status'],
      filtered.map((b) => [
        b.createdAt || '',
        b.receiptNumber || '',
        b.id,
        b.userName,
        b.memberId,
        b.paymentMethod,
        b.utr || '',
        b.baseAmount,
        Math.max(0, b.baseAmount - b.amount),
        b.amount,
        b.status,
      ])
    );
  };

  const gatewayHealthy = gatewayStatus.razorpayEnabled || gatewayStatus.screenshotVerifyEnabled;

  return (
    <div className="space-y-4">
      {gatewayStatus.loaded && (
        <div
          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border p-4 shadow-xl backdrop-blur-md ${
            gatewayHealthy
              ? 'border-emerald-400/35 bg-gradient-to-r from-[#062c22]/85 via-[#051a36]/92 to-[#041428]/95 text-emerald-100'
              : 'border-amber-400/35 bg-gradient-to-r from-[#2b2109]/85 via-[#051a36]/92 to-[#041428]/95 text-amber-100'
          }`}
        >
          <div className="flex items-start gap-3">
            {gatewayHealthy ? (
              <ShieldCheck className="h-5 w-5 text-emerald-300 shrink-0 mt-0.5" />
            ) : (
              <ShieldAlert className="h-5 w-5 text-amber-300 shrink-0 mt-0.5" />
            )}
            <div className="text-xs">
              <p className="font-bold text-white">
                {gatewayStatus.razorpayEnabled
                  ? 'Razorpay Live Payment Gateway Active'
                  : gatewayStatus.screenshotVerifyEnabled
                  ? 'UPI Screenshot Proof Verification Active'
                  : 'Receipt Verifier Needs Configuration — Manual UTR Blocked'}
              </p>
              <p className="mt-0.5 opacity-85">
                {gatewayStatus.razorpayEnabled
                  ? 'Online payments are verified directly with Razorpay API & HMAC signature before bookings are created.'
                  : `Every UPI booking must attach a unique, untampered payment receipt screenshot showing Successful status, exact amount, and UPI ID ${gatewayStatus.expectedUpiId}.`}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#030f22]/80 border border-white/15 px-3 py-1.5 text-[11px] font-mono font-bold text-academy-lime shrink-0 self-start sm:self-center">
            <Lock className="h-3 w-3" />
            Manual UTR: Disabled
          </span>
        </div>
      )}

      {/* 3D KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 perspective-1400">
        <Tilt3D maxTilt={7} scale={1.02} className="rounded-2xl">
          <div className="h-full rounded-2xl border border-emerald-400/35 bg-gradient-to-br from-[#062e23]/88 via-[#051a36]/94 to-[#030e1f]/96 p-4 shadow-xl">
            <p className="text-xs font-semibold text-emerald-200/85">Collected (Approved)</p>
            <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-300 tabular-nums">
              {formatINR(approvedSum)}
            </p>
          </div>
        </Tilt3D>

        <Tilt3D maxTilt={7} scale={1.02} className="rounded-2xl">
          <div className="h-full rounded-2xl border border-amber-400/35 bg-gradient-to-br from-[#2b2109]/88 via-[#051a36]/94 to-[#030e1f]/96 p-4 shadow-xl">
            <p className="text-xs font-semibold text-amber-200/85">Awaiting Verification</p>
            <p className="mt-1.5 font-mono text-2xl font-bold text-amber-300 tabular-nums">
              {formatINR(pendingSum)}
            </p>
          </div>
        </Tilt3D>

        <Tilt3D maxTilt={7} scale={1.02} className="rounded-2xl">
          <div className="h-full rounded-2xl border border-academy-lime/30 bg-gradient-to-br from-[#092b52]/90 via-[#051a36]/94 to-[#030e1f]/96 p-4 shadow-xl">
            <p className="text-xs font-semibold text-sky-200/85">Discounts Granted</p>
            <p className="mt-1.5 font-mono text-2xl font-bold text-academy-lime tabular-nums">
              {formatINR(discountSum)}
            </p>
          </div>
        </Tilt3D>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-white/14 bg-[#051a36]/88 p-4 shadow-xl backdrop-blur-md">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-sky-300/60" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by receipt number, UTR, booking ref, or member..."
            className="w-full rounded-xl border border-white/15 bg-[#030f22]/90 pl-9 pr-3 py-2 text-xs text-white placeholder:text-sky-200/40 outline-none focus:border-academy-lime"
          />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value as 'all' | 'UPI' | 'Cash')}
            aria-label="Filter by payment method"
            className="rounded-xl border border-white/15 bg-[#030f22]/90 px-3 py-2 text-xs font-medium text-sky-100 outline-none focus:border-academy-lime [color-scheme:dark]"
          >
            <option value="all">All methods</option>
            <option value="UPI">UPI only</option>
            <option value="Cash">Cash only</option>
          </select>
          <button
            type="button"
            onClick={handleExport}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-academy-lime/35 bg-academy-lime/12 px-3 py-2 text-xs font-semibold text-academy-lime hover:bg-academy-lime hover:text-academy-navy transition disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export Ledger
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/20 bg-[#051a36]/70 p-12 text-center text-sm text-sky-200/70 backdrop-blur-md">
          No payment transactions found.
        </div>
      ) : (
        <div className="rounded-2xl border border-white/14 bg-[#051a36]/88 shadow-xl backdrop-blur-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 bg-[#031024]/75 text-[11px] font-mono font-bold uppercase tracking-wider text-sky-300/85">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Receipt / Ref</th>
                  <th className="py-3 px-4">Member</th>
                  <th className="py-3 px-4">Method &amp; UTR</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8 text-xs">
                {filtered.map((b) => (
                  <tr key={b.id} className="hover:bg-white/[0.04] transition">
                    <td className="py-3 px-4 text-sky-200/65 tabular-nums whitespace-nowrap">
                      {formatTimestamp(b.createdAt)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-mono font-semibold text-white">
                        {b.receiptNumber || '—'}
                      </p>
                      <p className="font-mono text-[10px] text-sky-300/65">{b.id}</p>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-medium text-white">{b.userName}</p>
                      <p className="font-mono text-[10px] text-sky-300/65">{b.memberId}</p>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-mono text-sky-100">
                        {b.paymentMethod === 'UPI' ? `UPI · ${b.utr || '—'}` : 'Cash'}
                      </p>
                      {b.discountPercent > 0 && (
                        <p className="text-[10px] text-emerald-300">
                          {b.discountPercent}% off ({formatINR(b.baseAmount)})
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-academy-lime tabular-nums whitespace-nowrap">
                      {formatINR(b.amount)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`font-semibold capitalize ${
                          b.status === 'approved'
                            ? 'text-emerald-300'
                            : b.status === 'pending'
                            ? 'text-amber-300'
                            : 'text-red-300'
                        }`}
                      >
                        {b.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {b.status === 'approved' ? (
                        <button
                          type="button"
                          onClick={() => onViewReceipt(b)}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/18 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-sky-100 hover:border-academy-lime/60 hover:bg-academy-lime/15 hover:text-academy-lime transition cursor-pointer"
                        >
                          <Printer className="h-3 w-3" />
                          View
                        </button>
                      ) : (
                        <span className="text-sky-200/35">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
