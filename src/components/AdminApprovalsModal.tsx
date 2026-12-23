import { useEffect, useState } from 'react';
import { X, CheckCircle2, XCircle, Clock, ShieldCheck, AlertCircle } from 'lucide-react';
import { api } from '../lib/api';
import { formatTimestamp } from '../lib/constants';
import { BookingRecord } from '../lib/types';

interface AdminApprovalsModalProps {
  open: boolean;
  adminEmail: string;
  highlightedBookingId?: string | null;
  onBookingChanged?: () => void;
  onClose: () => void;
}

export function AdminApprovalsModal({
  open,
  adminEmail,
  highlightedBookingId,
  onBookingChanged,
  onClose,
}: AdminApprovalsModalProps) {
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [filter, setFilter] = useState<'pending' | 'all'>('pending');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState<Record<string, string>>({});
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (highlightedBookingId) setFilter('all');
    let active = true;

    const load = () => {
      api
        .getAdminBookings()
        .then((res) => {
          if (active) {
            setBookings(res.bookings);
            setError('');
          }
        })
        .catch((err) => {
          if (active) {
            setError(err instanceof Error ? err.message : 'Could not load bookings.');
          }
        });
    };

    load();
    const timer = window.setInterval(load, 4000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [open, highlightedBookingId]);

  if (!open) return null;

  const visibleBookings =
    filter === 'pending'
      ? bookings.filter((b) => b.status === 'pending')
      : bookings;

  const pendingCount = bookings.filter((b) => b.status === 'pending').length;

  const handleDecision = async (booking: BookingRecord, decision: 'approve' | 'reject') => {
    setError('');
    setBusyId(booking.id);
    try {
      const res = await api.decideBooking(booking.id, {
        decision,
        note: rejectNote[booking.id] || '',
      });
      setBookings((prev) => prev.map((b) => (b.id === booking.id ? res.booking : b)));
      onBookingChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update booking.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-academy-navy/75 p-4 backdrop-blur-xs overflow-y-auto">
      <div className="relative my-auto w-full max-w-3xl overflow-hidden rounded-3xl border border-academy-navy/10 bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-academy-navy px-6 py-4 text-white">
          <div className="space-y-0.5">
            <h3 className="font-display text-3xl font-extrabold italic uppercase text-academy-lime leading-none flex items-center gap-2">
              <ShieldCheck className="h-6 w-6" />
              Payment Approvals
            </h3>
            <p className="text-xs text-sky-200">
              Admin: {adminEmail} · {pendingCount} pending request{pendingCount === 1 ? '' : 's'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-sky-200 hover:bg-white/10 hover:text-white cursor-pointer"
            aria-label="Close approvals"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex border-b border-sky-100 px-6 pt-3 gap-2">
          <button
            type="button"
            onClick={() => setFilter('pending')}
            className={`border-b-2 px-3 py-2.5 text-sm font-bold cursor-pointer transition ${
              filter === 'pending'
                ? 'border-academy-blue text-academy-navy'
                : 'border-transparent text-academy-muted hover:text-academy-navy'
            }`}
          >
            Pending ({pendingCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`border-b-2 px-3 py-2.5 text-sm font-bold cursor-pointer transition ${
              filter === 'all'
                ? 'border-academy-blue text-academy-navy'
                : 'border-transparent text-academy-muted hover:text-academy-navy'
            }`}
          >
            All Bookings ({bookings.length})
          </button>
        </div>

        <div className="p-6 max-h-[72vh] overflow-y-auto space-y-4">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {visibleBookings.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-sky-200 bg-slate-50 p-10 text-center text-sm text-academy-muted">
              No {filter === 'pending' ? 'pending' : ''} booking requests right now.
            </div>
          ) : (
            visibleBookings.map((b) => {
              const isHighlighted = highlightedBookingId === b.id;
              return (
                <div
                  key={b.id}
                  className={`rounded-2xl border p-5 space-y-4 transition ${
                    isHighlighted
                      ? 'border-academy-blue bg-blue-50/40 ring-2 ring-academy-blue/30'
                      : 'border-sky-200 bg-white'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="flex items-start gap-3.5 min-w-0">
                      {b.userPhotoDataUrl && (
                        <img
                          src={b.userPhotoDataUrl}
                          alt={b.userName}
                          className="h-14 w-14 shrink-0 rounded-xl object-cover border border-academy-navy/15"
                        />
                      )}
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-display text-2xl font-bold uppercase text-academy-navy leading-none">
                            {b.title}
                          </h4>
                          {b.status === 'pending' && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                              <Clock className="h-3 w-3" />
                              Pending
                            </span>
                          )}
                          {b.status === 'approved' && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                              <CheckCircle2 className="h-3 w-3" />
                              Approved · {b.receiptNumber}
                            </span>
                          )}
                          {b.status === 'rejected' && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-800">
                              <XCircle className="h-3 w-3" />
                              Rejected
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-academy-navy/90">{b.summary}</p>
                        <p className="text-xs text-academy-muted">
                          <strong>{b.userName}</strong> ({b.memberId}) · {b.userEmail} · +91 {b.userPhone}
                        </p>
                        <p className="text-xs font-mono text-academy-navy">
                          Payment: {b.paymentMethod === 'UPI' ? `UPI · UTR ${b.utr}` : 'Cash on arrival'}
                          {b.associationId ? ` · Assoc ID: ${b.associationId} (${b.level})` : ''}
                        </p>
                        <p className="text-[11px] text-academy-muted">
                          Submitted {formatTimestamp(b.createdAt)} · ID: {b.id}
                        </p>
                      </div>
                    </div>

                    <div className="text-left sm:text-right shrink-0">
                      <p className="text-[11px] uppercase tracking-wide text-academy-muted font-semibold">Amount</p>
                      <p className="font-display text-3xl font-extrabold italic text-academy-blue tabular-nums leading-none">
                        ₹{b.amount}
                      </p>
                    </div>
                  </div>

                  {b.status === 'pending' && (
                    <div className="flex flex-col sm:flex-row gap-2.5 border-t border-sky-100 pt-3.5">
                      <input
                        type="text"
                        placeholder="Optional rejection reason..."
                        value={rejectNote[b.id] || ''}
                        onChange={(e) =>
                          setRejectNote((prev) => ({ ...prev, [b.id]: e.target.value }))
                        }
                        className="flex-1 rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs text-academy-navy outline-none focus:border-academy-blue"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={busyId === b.id}
                          onClick={() => handleDecision(b, 'reject')}
                          className="rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          disabled={busyId === b.id}
                          onClick={() => handleDecision(b, 'approve')}
                          className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          {busyId === b.id ? 'Updating...' : 'Approve & Issue Receipt'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
