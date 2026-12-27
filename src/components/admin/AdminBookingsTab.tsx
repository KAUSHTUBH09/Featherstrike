import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Image as ImageIcon,
  Printer,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '../../lib/api';
import { BookingRecord, BookingStatus, BookingType } from '../../lib/types';
import { formatTimestamp } from '../../lib/constants';
import { downloadCSV, formatINR } from './adminUtils';

interface AdminBookingsTabProps {
  bookings: BookingRecord[];
  busyId: string | null;
  bulkBusy: boolean;
  notes: Record<string, string>;
  focusBookingId: string | null;
  onClearFocus: () => void;
  onNoteChange: (bookingId: string, note: string) => void;
  onDecision: (booking: BookingRecord, decision: 'approve' | 'reject') => void;
  onBulkDecision: (ids: string[], decision: 'approve' | 'reject', note?: string) => Promise<void>;
  onViewReceipt: (booking: BookingRecord) => void;
}

export function AdminBookingsTab({
  bookings,
  busyId,
  bulkBusy,
  notes,
  focusBookingId,
  onClearFocus,
  onNoteChange,
  onDecision,
  onBulkDecision,
  onViewReceipt,
}: AdminBookingsTabProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<BookingStatus | 'all'>('pending');
  const [typeFilter, setTypeFilter] = useState<BookingType | 'all'>('all');
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'UPI' | 'Cash'>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [copiedUtrId, setCopiedUtrId] = useState<string | null>(null);
  const [proofModal, setProofModal] = useState<{
    booking: BookingRecord;
    url: string | null;
    loading: boolean;
    error: string;
  } | null>(null);

  const openReceiptProof = async (booking: BookingRecord) => {
    setProofModal({ booking, url: null, loading: true, error: '' });
    try {
      const url = await api.fetchReceiptProofUrl(booking.id, true);
      setProofModal({ booking, url, loading: false, error: '' });
    } catch (err) {
      setProofModal({
        booking,
        url: null,
        loading: false,
        error: err instanceof Error ? err.message : 'Could not load receipt screenshot.',
      });
    }
  };

  const closeReceiptProof = () => {
    if (proofModal?.url) URL.revokeObjectURL(proofModal.url);
    setProofModal(null);
  };

  const utrCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of bookings) {
      if (b.paymentMethod !== 'UPI' || !b.utr || b.status === 'rejected') continue;
      const digits = b.utr.replace(/\D/g, '');
      if (!digits) continue;
      counts.set(digits, (counts.get(digits) || 0) + 1);
    }
    return counts;
  }, [bookings]);

  const handleCopyUtr = async (bookingId: string, utrVal: string) => {
    try {
      await navigator.clipboard.writeText(utrVal.replace(/\D/g, ''));
      setCopiedUtrId(bookingId);
      setTimeout(() => {
        setCopiedUtrId((curr) => (curr === bookingId ? null : curr));
      }, 1600);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const effectiveBookings = useMemo(() => {
    if (focusBookingId) {
      const target = bookings.find((b) => b.id === focusBookingId);
      if (target) return [target];
    }

    const q = search.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (typeFilter !== 'all' && b.type !== typeFilter) return false;
      if (paymentFilter !== 'all' && b.paymentMethod !== paymentFilter) return false;
      if (!q) return true;
      return [
        b.userName,
        b.userEmail,
        b.userPhone,
        b.memberId,
        b.id,
        b.utr || '',
        b.receiptNumber || '',
        b.title,
        b.summary,
      ].some((val) => val.toLowerCase().includes(q));
    });
  }, [bookings, focusBookingId, search, statusFilter, typeFilter, paymentFilter]);

  const pendingVisible = effectiveBookings.filter((b) => b.status === 'pending');
  const selectedPendingIds = pendingVisible
    .map((b) => b.id)
    .filter((id) => selectedIds.has(id));

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllPending = () => {
    if (selectedPendingIds.length === pendingVisible.length && pendingVisible.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(pendingVisible.map((b) => b.id)));
    }
  };

  const handleBulk = async (decision: 'approve' | 'reject') => {
    if (selectedPendingIds.length === 0) return;
    await onBulkDecision(selectedPendingIds, decision);
    setSelectedIds(new Set());
  };

  const handleExport = () => {
    downloadCSV(
      `featherstrike-bookings-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Booking Ref',
        'Status',
        'Type',
        'Title',
        'Summary',
        'Member Name',
        'Member ID',
        'Email',
        'Phone',
        'Payment Method',
        'UTR',
        'Base Amount',
        'Discount %',
        'Final Amount',
        'Receipt No',
        'Submitted At',
        'Admin Note',
      ],
      effectiveBookings.map((b) => [
        b.id,
        b.status,
        b.type,
        b.title,
        b.summary,
        b.userName,
        b.memberId,
        b.userEmail,
        b.userPhone,
        b.paymentMethod,
        b.utr || '',
        b.baseAmount,
        b.discountPercent,
        b.amount,
        b.receiptNumber || '',
        b.createdAt || '',
        b.adminNote || '',
      ])
    );
  };

  const counts = {
    pending: bookings.filter((b) => b.status === 'pending').length,
    approved: bookings.filter((b) => b.status === 'approved').length,
    rejected: bookings.filter((b) => b.status === 'rejected').length,
    all: bookings.length,
  };

  return (
    <div className="space-y-4">
      {focusBookingId && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs text-academy-navy">
          <span>
            Showing selected booking <strong className="font-mono">{focusBookingId}</strong> from Court Schedule.
          </span>
          <button
            type="button"
            onClick={onClearFocus}
            className="font-semibold text-academy-blue hover:underline cursor-pointer"
          >
            Show all bookings
          </button>
        </div>
      )}

      {/* Search, Filters & Export Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                onClearFocus();
                setSearch(e.target.value);
              }}
              placeholder="Search name, email, phone, Member ID, UTR, booking ref, receipt..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs text-slate-900 outline-none focus:border-academy-blue focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={typeFilter}
              onChange={(e) => {
                onClearFocus();
                setTypeFilter(e.target.value as BookingType | 'all');
              }}
              aria-label="Filter by booking type"
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-700 outline-none focus:border-academy-blue"
            >
              <option value="all">All types</option>
              <option value="court">Courts</option>
              <option value="personal">Personal training</option>
              <option value="membership">Memberships</option>
            </select>

            <select
              value={paymentFilter}
              onChange={(e) => {
                onClearFocus();
                setPaymentFilter(e.target.value as 'all' | 'UPI' | 'Cash');
              }}
              aria-label="Filter by payment method"
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-700 outline-none focus:border-academy-blue"
            >
              <option value="all">All payments</option>
              <option value="UPI">UPI</option>
              <option value="Cash">Cash</option>
            </select>

            <button
              type="button"
              onClick={handleExport}
              disabled={effectiveBookings.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap gap-1.5">
            {(['pending', 'approved', 'rejected', 'all'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  onClearFocus();
                  setStatusFilter(s);
                  setSelectedIds(new Set());
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize cursor-pointer transition whitespace-nowrap ${
                  statusFilter === s && !focusBookingId
                    ? 'bg-academy-navy text-academy-lime'
                    : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                }`}
              >
                {s} ({counts[s]})
              </button>
            ))}
          </div>

          {pendingVisible.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleSelectAllPending}
                className="text-xs font-medium text-academy-blue hover:underline cursor-pointer"
              >
                {selectedPendingIds.length === pendingVisible.length
                  ? 'Clear selection'
                  : `Select all pending (${pendingVisible.length})`}
              </button>
              {selectedPendingIds.length > 0 && (
                <>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => handleBulk('reject')}
                    className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    Reject ({selectedPendingIds.length})
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => handleBulk('approve')}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    {bulkBusy ? 'Updating...' : `Approve Selected (${selectedPendingIds.length})`}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Results List */}
      {effectiveBookings.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
          No bookings match the current filters.
        </div>
      ) : (
        <div className="space-y-3">
          {effectiveBookings.map((b) => (
            <div
              key={b.id}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
            >
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                  {b.status === 'pending' && (
                    <input
                      type="checkbox"
                      checked={selectedIds.has(b.id)}
                      onChange={() => toggleSelect(b.id)}
                      aria-label={`Select booking ${b.id}`}
                      className="mt-1.5 h-4 w-4 accent-academy-blue cursor-pointer shrink-0"
                    />
                  )}
                  {b.userPhotoDataUrl && (
                    <img
                      src={b.userPhotoDataUrl}
                      alt={b.userName}
                      className="h-16 w-16 shrink-0 rounded-xl object-cover border border-slate-200"
                    />
                  )}
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <h3 className="text-base font-bold text-slate-900">{b.title}</h3>
                      <span className="text-xs text-slate-400">·</span>
                      <span className="text-xs font-medium capitalize text-slate-600">{b.type}</span>
                      <span className="text-xs text-slate-400">·</span>
                      {b.status === 'pending' && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                          <Clock className="h-3.5 w-3.5" />
                          Pending approval
                        </span>
                      )}
                      {b.status === 'approved' && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approved · <span className="font-mono">{b.receiptNumber}</span>
                        </span>
                      )}
                      {b.status === 'rejected' && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
                          <XCircle className="h-3.5 w-3.5" />
                          Rejected
                        </span>
                      )}
                    </div>

                    <p className="text-xs font-medium text-slate-700">{b.summary}</p>

                    <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2 text-xs text-slate-500 pt-0.5">
                      <p>
                        <strong className="text-slate-700">Member:</strong> {b.userName}{' '}
                        <span className="font-mono text-academy-blue">({b.memberId})</span>
                      </p>
                      <p>
                        <strong className="text-slate-700">Email:</strong> {b.userEmail}
                      </p>
                      <p>
                        <strong className="text-slate-700">Mobile:</strong>{' '}
                        <span className="font-mono">+91 {b.userPhone}</span>
                      </p>
                      <p className="flex flex-wrap items-center gap-1.5">
                        <strong className="text-slate-700">Payment:</strong>{' '}
                        {b.paymentMethod === 'UPI' && b.utr ? (
                          <>
                            <span className="font-mono text-slate-800 font-medium">
                              UPI · {b.utr}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyUtr(b.id, b.utr!)}
                              className="inline-flex items-center gap-0.5 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                              title="Copy UTR to verify in bank statement"
                            >
                              {copiedUtrId === b.id ? (
                                <>
                                  <Check className="h-2.5 w-2.5 text-emerald-600" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-2.5 w-2.5" />
                                  Copy
                                </>
                              )}
                            </button>
                            {(utrCounts.get(b.utr.replace(/\D/g, '')) || 0) > 1 && b.utr.replace(/\D/g, '').length >= 10 && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                                <AlertTriangle className="h-2.5 w-2.5" />
                                Duplicate UTR
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => openReceiptProof(b)}
                              className="inline-flex items-center gap-1 rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-academy-blue hover:bg-sky-100 cursor-pointer"
                              title="View uploaded payment receipt screenshot"
                            >
                              <ImageIcon className="h-2.5 w-2.5" />
                              View Proof
                            </button>
                          </>
                        ) : (
                          <span className="font-mono text-slate-800 font-medium">
                            {b.paymentMethod === 'UPI' ? `UPI · ${b.utr || '—'}` : 'Cash on arrival'}
                          </span>
                        )}
                      </p>
                      {b.associationId && (
                        <p>
                          <strong className="text-slate-700">Association ID:</strong>{' '}
                          <span className="font-mono">{b.associationId}</span>
                        </p>
                      )}
                      {b.level && (
                        <p>
                          <strong className="text-slate-700">Level:</strong> {b.level}
                        </p>
                      )}
                      <p>
                        <strong className="text-slate-700">Submitted:</strong>{' '}
                        <span className="tabular-nums">{formatTimestamp(b.createdAt)}</span>
                      </p>
                      <p>
                        <strong className="text-slate-700">Ref:</strong>{' '}
                        <span className="font-mono">{b.id}</span>
                      </p>
                    </div>
                  </div>
                </div>

                <div className="text-left lg:text-right shrink-0 space-y-1.5">
                  <p className="text-[11px] font-medium text-slate-500">Amount</p>
                  <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums leading-none">
                    {formatINR(b.amount)}
                  </p>
                  {b.discountPercent > 0 && (
                    <p className="text-[11px] text-emerald-700 font-medium tabular-nums">
                      {b.discountLabel} ({b.discountPercent}% off {formatINR(b.baseAmount)})
                    </p>
                  )}
                  {b.status === 'approved' && (
                    <button
                      type="button"
                      onClick={() => onViewReceipt(b)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-academy-navy hover:bg-slate-50 cursor-pointer"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Receipt
                    </button>
                  )}
                </div>
              </div>

              {b.status === 'pending' && (
                <div className="flex flex-col sm:flex-row gap-2.5 border-t border-slate-100 pt-3.5">
                  <input
                    type="text"
                    placeholder="Optional welcome message (if approving) or rejection reason..."
                    value={notes[b.id] || ''}
                    onChange={(e) => onNoteChange(b.id, e.target.value)}
                    className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-academy-blue focus:bg-white"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busyId === b.id || bulkBusy}
                      onClick={() => onDecision(b, 'reject')}
                      className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={busyId === b.id || bulkBusy}
                      onClick={() => onDecision(b, 'approve')}
                      className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      {busyId === b.id ? 'Updating...' : 'Approve & Welcome'}
                    </button>
                  </div>
                </div>
              )}

              {b.status !== 'pending' && b.adminNote && (
                <p className="text-xs text-slate-500 border-t border-slate-100 pt-2.5">
                  <strong className="text-slate-700">Admin note:</strong> {b.adminNote} ·{' '}
                  {b.approvedBy} ({formatTimestamp(b.approvedAt)})
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {proofModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 overflow-y-auto">
          <div className="relative my-auto w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-[#041b33] px-5 py-3.5 text-white">
              <div className="min-w-0">
                <p className="text-sm font-bold text-academy-lime truncate">
                  Payment Receipt Proof
                </p>
                <p className="text-[11px] text-sky-200 truncate">
                  {proofModal.booking.userName} · ₹{proofModal.booking.amount} ·{' '}
                  <span className="font-mono">{proofModal.booking.utr || proofModal.booking.id}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={closeReceiptProof}
                className="rounded-lg p-1 text-sky-200 hover:bg-white/10 hover:text-white cursor-pointer"
                aria-label="Close proof viewer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              {proofModal.booking.adminNote && (
                <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-medium text-emerald-900">
                  {proofModal.booking.adminNote}
                </p>
              )}
              {proofModal.loading ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  Loading receipt screenshot...
                </div>
              ) : proofModal.error ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-4 text-center text-xs text-amber-900">
                  {proofModal.error}
                </div>
              ) : proofModal.url ? (
                <img
                  src={proofModal.url}
                  alt="Uploaded UPI receipt proof"
                  className="mx-auto max-h-[65vh] w-auto rounded-xl border border-slate-200 object-contain"
                />
              ) : null}
              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={closeReceiptProof}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-academy-navy hover:bg-slate-50 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
