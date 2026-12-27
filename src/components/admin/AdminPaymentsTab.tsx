import { useEffect, useMemo, useState } from 'react';
import { Download, Printer, Search, ShieldAlert, ShieldCheck, Lock } from 'lucide-react';
import { api } from '../../lib/api';
import { BookingRecord } from '../../lib/types';
import { formatTimestamp } from '../../lib/constants';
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

  return (
    <div className="space-y-4">
      {gatewayStatus.loaded && (
        <div
          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-4 ${
            gatewayStatus.razorpayEnabled || gatewayStatus.screenshotVerifyEnabled
              ? 'border-emerald-200 bg-emerald-50/80 text-emerald-950'
              : 'border-amber-200 bg-amber-50/80 text-amber-950'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {gatewayStatus.razorpayEnabled || gatewayStatus.screenshotVerifyEnabled ? (
              <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <ShieldAlert className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            )}
            <div className="text-xs">
              <p className="font-bold">
                {gatewayStatus.razorpayEnabled
                  ? 'Razorpay Live Payment Gateway Active'
                  : gatewayStatus.screenshotVerifyEnabled
                  ? 'UPI Screenshot Proof Verification Active'
                  : 'Receipt Verifier Needs Configuration — Manual UTR Blocked'}
              </p>
              <p className="mt-0.5 opacity-90">
                {gatewayStatus.razorpayEnabled
                  ? 'Online payments are verified directly with Razorpay API & HMAC signature before bookings are created.'
                  : `Every UPI booking must attach a unique, untampered payment receipt screenshot showing Successful status, exact amount, and UPI ID ${gatewayStatus.expectedUpiId}.`}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-lg bg-white/80 border border-current/15 px-2.5 py-1 text-[11px] font-semibold shrink-0 self-start sm:self-center">
            <Lock className="h-3 w-3" />
            Manual UTR: Disabled
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
          <p className="text-xs font-medium text-emerald-800">Collected (Approved)</p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-900 tabular-nums">
            {formatINR(approvedSum)}
          </p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
          <p className="text-xs font-medium text-amber-800">Awaiting Verification</p>
          <p className="mt-1 font-mono text-2xl font-bold text-amber-900 tabular-nums">
            {formatINR(pendingSum)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-600">Discounts Granted</p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {formatINR(discountSum)}
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by receipt number, UTR, booking ref, or member..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs text-slate-900 outline-none focus:border-academy-blue focus:bg-white"
          />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value as 'all' | 'UPI' | 'Cash')}
            aria-label="Filter by payment method"
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-700 outline-none focus:border-academy-blue"
          >
            <option value="all">All methods</option>
            <option value="UPI">UPI only</option>
            <option value="Cash">Cash only</option>
          </select>
          <button
            type="button"
            onClick={handleExport}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export Ledger
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
          No payment transactions found.
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Receipt / Ref</th>
                  <th className="py-2.5 px-4">Member</th>
                  <th className="py-2.5 px-4">Method &amp; UTR</th>
                  <th className="py-2.5 px-4 text-right">Amount</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filtered.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-4 text-slate-500 tabular-nums whitespace-nowrap">
                      {formatTimestamp(b.createdAt)}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <p className="font-mono font-semibold text-slate-900">
                        {b.receiptNumber || '—'}
                      </p>
                      <p className="font-mono text-[10px] text-slate-500">{b.id}</p>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <p className="font-medium text-slate-900">{b.userName}</p>
                      <p className="font-mono text-[10px] text-slate-500">{b.memberId}</p>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <p className="font-mono text-slate-800">
                        {b.paymentMethod === 'UPI' ? `UPI · ${b.utr || '—'}` : 'Cash'}
                      </p>
                      {b.discountPercent > 0 && (
                        <p className="text-[10px] text-emerald-700">
                          {b.discountPercent}% off ({formatINR(b.baseAmount)})
                        </p>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatINR(b.amount)}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={`font-semibold capitalize ${
                          b.status === 'approved'
                            ? 'text-emerald-700'
                            : b.status === 'pending'
                            ? 'text-amber-700'
                            : 'text-red-700'
                        }`}
                      >
                        {b.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      {b.status === 'approved' ? (
                        <button
                          type="button"
                          onClick={() => onViewReceipt(b)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-academy-navy hover:bg-slate-100 cursor-pointer"
                        >
                          <Printer className="h-3 w-3" />
                          View
                        </button>
                      ) : (
                        <span className="text-slate-400">—</span>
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
