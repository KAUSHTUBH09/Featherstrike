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
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-sky-400/35 bg-sky-500/15 px-4 py-3 text-xs text-sky-100">
          <span>
            Showing selected booking <strong className="font-mono text-white">{focusBookingId}</strong> from Court Schedule.
          </span>
          <button
            type="button"
            onClick={onClearFocus}
            className="font-bold text-academy-lime hover:underline cursor-pointer"
          >
            Show all bookings
          </button>
        </div>
      )}

      {/* Search, Filters & Export Bar */}
      <div className="rounded-2xl border border-white/14 bg-[#051a36]/88 p-4 shadow-xl backdrop-blur-md space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-sky-300/70" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                onClearFocus();
                setSearch(e.target.value);
              }}
              placeholder="Search name, email, phone, Member ID, UTR, booking ref, receipt..."
              className="w-full rounded-xl border border-white/15 bg-[#030f22]/90 pl-9 pr-3 py-2.5 text-xs text-white placeholder:text-sky-200/40 outline-none focus:border-academy-lime"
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
              className="rounded-xl border border-white/15 bg-[#030f22] px-3 py-2.5 text-xs font-semibold text-sky-100 outline-none focus:border-academy-lime"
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
              className="rounded-xl border border-white/15 bg-[#030f22] px-3 py-2.5 text-xs font-semibold text-sky-100 outline-none focus:border-academy-lime"
            >
              <option value="all">All payments</option>
              <option value="UPI">UPI</option>
              <option value="Cash">Cash</option>
            </select>

            <button
              type="button"
              onClick={handleExport}
              disabled={effectiveBookings.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/8 px-3.5 py-2.5 text-xs font-bold text-white hover:border-academy-lime hover:text-academy-lime disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/10">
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
                className={`rounded-xl px-3.5 py-1.5 text-xs font-bold capitalize cursor-pointer transition whitespace-nowrap ${
                  statusFilter === s && !focusBookingId
                    ? 'bg-academy-lime text-academy-navy shadow-[0_0_16px_rgba(216,255,62,0.22)]'
                    : 'bg-white/6 text-sky-200/80 hover:bg-white/12 hover:text-white'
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
                className="text-xs font-bold text-sky-300 hover:text-academy-lime cursor-pointer"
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
                    className="rounded-xl border border-red-400/40 bg-red-500/15 px-3 py-1.5 text-xs font-bold text-red-200 hover:bg-red-500/25 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    Reject ({selectedPendingIds.length})
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => handleBulk('approve')}
                    className="rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer whitespace-nowrap"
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
        <div className="rounded-2xl border border-dashed border-white/20 bg-[#051a36]/75 p-12 text-center text-sm text-sky-200/70">
          No bookings match the current filters.
        </div>
      ) : (
        <div className="space-y-3.5">
          {effectiveBookings.map((b) => (
            <div
              key={b.id}
              className="rounded-2xl border border-white/14 bg-[#051a36]/88 p-5 shadow-xl backdrop-blur-md space-y-4 transition hover:border-sky-300/35"
            >
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                  {b.status === 'pending' && (
                    <input
                      type="checkbox"
                      checked={selectedIds.has(b.id)}
                      onChange={() => toggleSelect(b.id)}
                      aria-label={`Select booking ${b.id}`}
                      className="mt-1.5 h-4 w-4 accent-academy-lime cursor-pointer shrink-0"
                    />
                  )}
                  {b.userPhotoDataUrl && (
                    <img
                      src={b.userPhotoDataUrl}
                      alt={b.userName}
                      className="h-16 w-16 shrink-0 rounded-2xl object-cover border border-white/20"
                    />
                  )}
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <h3 className="text-base font-bold text-white">{b.title}</h3>
                      <span className="text-xs text-white/30">·</span>
                      <span className="text-xs font-semibold capitalize text-sky-200/80">
                        {b.type}
                      </span>
                      <span className="text-xs text-white/30">·</span>
                      {b.status === 'pending' && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-300">
                          <Clock className="h-3.5 w-3.5" />
                          Pending approval
                        </span>
                      )}
                      {b.status === 'approved' && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approved · <span className="font-mono">{b.receiptNumber}</span>
                        </span>
                      )}
                      {b.status === 'rejected' && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-red-300">
                          <XCircle className="h-3.5 w-3.5" />
                          Rejected
                        </span>
                      )}
                    </div>

                    <p className="text-xs font-medium text-sky-100/90">{b.summary}</p>

                    <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2 text-xs text-sky-200/75 pt-0.5">
                      <p>
                        <strong className="text-white">Member:</strong> {b.userName}{' '}
                        <span className="font-mono text-academy-lime">({b.memberId})</span>
                      </p>
                      <p>
                        <strong className="text-white">Email:</strong> {b.userEmail}
                      </p>
                      <p>
                        <strong className="text-white">Mobile:</strong>{' '}
                        <span className="font-mono">+91 {b.userPhone}</span>
                      </p>
                      <p className="flex flex-wrap items-center gap-1.5">
                        <strong className="text-white">Payment:</strong>{' '}
                        {b.paymentMethod === 'UPI' && b.utr ? (
                          <>
                            <span className="font-mono text-white font-semibold">
                              UPI · {b.utr}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyUtr(b.id, b.utr!)}
                              className="inline-flex items-center gap-0.5 rounded-md border border-white/20 bg-white/8 px-1.5 py-0.5 text-[10px] font-bold text-sky-100 hover:bg-white/15 cursor-pointer"
                              title="Copy UTR to verify in bank statement"
                            >
                              {copiedUtrId === b.id ? (
                                <>
                                  <Check className="h-2.5 w-2.5 text-emerald-300" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-2.5 w-2.5" />
                                  Copy
                                </>
                              )}
                            </button>
                            {(utrCounts.get(b.utr.replace(/\D/g, '')) || 0) > 1 &&
                              b.utr.replace(/\D/g, '').length >= 10 && (
                                <span className="inline-flex items-center gap-0.5 rounded-md bg-red-500/25 border border-red-400/40 px-1.5 py-0.5 text-[10px] font-bold text-red-200">
                                  <AlertTriangle className="h-2.5 w-2.5" />
                                  Duplicate UTR
                                </span>
                              )}
                            <button
                              type="button"
                              onClick={() => openReceiptProof(b)}
                              className="inline-flex items-center gap-1 rounded-md border border-sky-400/40 bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-200 hover:bg-sky-400 hover:text-academy-navy transition cursor-pointer"
                              title="View uploaded payment receipt screenshot"
                            >
                              <ImageIcon className="h-2.5 w-2.5" />
                              View Proof
                            </button>
                          </>
                        ) : (
                          <span className="font-mono text-white font-semibold">
                            {b.paymentMethod === 'UPI' ? `UPI · ${b.utr || '—'}` : 'Cash on arrival'}
                          </span>
                        )}
                      </p>
                      {b.associationId && (
                        <p>
                          <strong className="text-white">Association ID:</strong>{' '}
                          <span className="font-mono">{b.associationId}</span>
                        </p>
                      )}
                      {b.level && (
                        <p>
                          <strong className="text-white">Level:</strong> {b.level}
                        </p>
                      )}
                      <p>
                        <strong className="text-white">Submitted:</strong>{' '}
                        <span className="tabular-nums">{formatTimestamp(b.createdAt)}</span>
                      </p>
                      <p>
                        <strong className="text-white">Ref:</strong>{' '}
                        <span className="font-mono">{b.id}</span>
                      </p>
                    </div>
                  </div>
                </div>

                <div className="text-left lg:text-right shrink-0 space-y-1.5">
                  <p className="text-[11px] font-medium text-sky-200/70">Amount</p>
                  <p className="font-mono text-2xl font-bold text-academy-lime tabular-nums leading-none">
                    {formatINR(b.amount)}
                  </p>
                  {b.discountPercent > 0 && (
                    <p className="text-[11px] text-emerald-300 font-semibold tabular-nums">
                      {b.discountLabel} ({b.discountPercent}% off {formatINR(b.baseAmount)})
                    </p>
                  )}
                  {b.status === 'approved' && (
                    <button
                      type="button"
                      onClick={() => onViewReceipt(b)}
                      className="inline-flex items-center gap-1 rounded-xl border border-white/20 bg-white/8 px-3 py-1.5 text-[11px] font-bold text-white hover:border-academy-lime hover:text-academy-lime cursor-pointer"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Receipt
                    </button>
                  )}
                </div>
              </div>

              {b.status === 'pending' && (
                <div className="flex flex-col sm:flex-row gap-2.5 border-t border-white/10 pt-3.5">
                  <input
                    type="text"
                    placeholder="Optional welcome message (if approving) or rejection reason..."
                    value={notes[b.id] || ''}
                    onChange={(e) => onNoteChange(b.id, e.target.value)}
                    className="flex-1 rounded-xl border border-white/15 bg-[#030f22]/90 px-3.5 py-2.5 text-xs text-white placeholder:text-sky-200/40 outline-none focus:border-academy-lime"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busyId === b.id || bulkBusy}
                      onClick={() => onDecision(b, 'reject')}
                      className="rounded-xl border border-red-400/40 bg-red-500/15 px-4 py-2.5 text-xs font-bold text-red-200 hover:bg-red-500/25 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={busyId === b.id || bulkBusy}
                      onClick={() => onDecision(b, 'approve')}
                      className="rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      {busyId === b.id ? 'Updating...' : 'Approve & Welcome'}
                    </button>
                  </div>
                </div>
              )}

              {b.status !== 'pending' && b.adminNote && (
                <p className="text-xs text-sky-200/75 border-t border-white/10 pt-2.5">
                  <strong className="text-white">Admin note:</strong> {b.adminNote} ·{' '}
                  {b.approvedBy} ({formatTimestamp(b.approvedAt)})
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {proofModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#020816]/85 p-4 backdrop-blur-sm overflow-y-auto">
          <div className="relative my-auto w-full max-w-lg overflow-hidden rounded-3xl border border-white/20 bg-[#051a36] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 bg-[#031024] px-5 py-4 text-white">
              <div className="min-w-0">
                <p className="font-display text-2xl font-extrabold uppercase text-academy-lime leading-none truncate">
                  Payment Receipt Proof
                </p>
                <p className="text-[11px] text-sky-200/80 mt-0.5 truncate">
                  {proofModal.booking.userName} · ₹{proofModal.booking.amount} ·{' '}
                  <span className="font-mono">{proofModal.booking.utr || proofModal.booking.id}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={closeReceiptProof}
                className="rounded-lg p-1.5 text-sky-200 hover:bg-white/10 hover:text-white cursor-pointer"
                aria-label="Close proof viewer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              {proofModal.booking.adminNote && (
                <p className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-2.5 text-[11px] font-medium text-emerald-100">
                  {proofModal.booking.adminNote}
                </p>
              )}
              {proofModal.loading ? (
                <div className="py-12 text-center text-xs text-sky-200/75">
                  Loading receipt screenshot...
                </div>
              ) : proofModal.error ? (
                <div className="rounded-xl border border-amber-400/35 bg-amber-500/15 px-3.5 py-4 text-center text-xs text-amber-100">
                  {proofModal.error}
                </div>
              ) : proofModal.url ? (
                <img
                  src={proofModal.url}
                  alt="Uploaded UPI receipt proof"
                  className="mx-auto max-h-[65vh] w-auto rounded-2xl border border-white/20 object-contain"
                />
              ) : null}
              <div className="flex justify-end pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={closeReceiptProof}
                  className="rounded-xl border border-white/20 bg-white/8 px-4 py-2 text-xs font-bold text-white hover:bg-white/15 cursor-pointer"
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
