import { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, Clock, ShieldCheck, AlertCircle, ArrowLeft } from 'lucide-react';
import { api } from '../lib/api';
import { ACADEMY_CONFIG, formatTimestamp } from '../lib/constants';
import { BookingRecord } from '../lib/types';
import { ReceiptView } from './ReceiptView';

interface ApprovalLinkViewProps {
  bookingId: string;
  token: string;
  onExit: () => void;
}

export function ApprovalLinkView({ bookingId, token, onExit }: ApprovalLinkViewProps) {
  const [booking, setBooking] = useState<BookingRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .getBooking(bookingId, token)
      .then((res) => {
        if (active) setBooking(res.booking);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Invalid or expired approval link.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [bookingId, token]);

  const handleDecision = async (decision: 'approve' | 'reject') => {
    setError('');
    setBusy(true);
    try {
      const res = await api.decideBooking(bookingId, { decision, token, note });
      setBooking(res.booking);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update booking status.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-2xl space-y-4">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1.5 rounded-lg bg-white/80 px-3 py-1.5 text-xs font-semibold text-academy-navy hover:bg-white cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Featherstrike Academy
        </button>

        {loading ? (
          <div className="rounded-3xl bg-white p-10 text-center shadow-xl border border-academy-navy/10">
            <p className="font-display text-3xl font-extrabold italic uppercase text-academy-navy">
              Loading Approval Request...
            </p>
          </div>
        ) : error && !booking ? (
          <div className="rounded-3xl bg-white p-8 shadow-xl border border-red-200 space-y-3">
            <div className="flex items-center gap-2 text-red-700 font-bold">
              <AlertCircle className="h-5 w-5" />
              Unable to open approval link
            </div>
            <p className="text-sm text-academy-muted">{error}</p>
          </div>
        ) : booking && booking.status !== 'pending' ? (
          <ReceiptView booking={booking} />
        ) : booking ? (
          <div className="overflow-hidden rounded-3xl border border-academy-navy/10 bg-white shadow-2xl">
            <div className="bg-academy-navy px-6 py-5 text-white flex items-center justify-between gap-4">
              <div>
                <p className="font-display text-3xl font-extrabold italic uppercase text-academy-lime flex items-center gap-2 leading-none">
                  <ShieldCheck className="h-6 w-6" />
                  Admin Payment Approval
                </p>
                <p className="text-xs text-sky-200 mt-1">
                  Approving as {ACADEMY_CONFIG.adminEmail}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-400/20 border border-amber-300/40 px-2.5 py-1 text-xs font-bold text-amber-200">
                <Clock className="h-3.5 w-3.5" />
                Pending
              </span>
            </div>

            <div className="p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 rounded-2xl border border-sky-200 bg-academy-ice/50 p-4">
                {booking.userPhotoDataUrl && (
                  <img
                    src={booking.userPhotoDataUrl}
                    alt={booking.userName}
                    className="h-16 w-16 shrink-0 rounded-xl object-cover border border-academy-navy/15"
                  />
                )}
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="font-display text-2xl font-bold uppercase text-academy-navy leading-tight">
                    {booking.userName}
                  </p>
                  <p className="font-mono text-xs font-semibold text-academy-blue">{booking.memberId}</p>
                  <p className="text-xs text-academy-muted truncate">
                    {booking.userEmail} · +91 {booking.userPhone}
                  </p>
                </div>
                <div className="text-left sm:text-right shrink-0">
                  <p className="text-[11px] uppercase tracking-wide font-semibold text-academy-muted">Amount</p>
                  <p className="font-display text-4xl font-extrabold italic text-academy-blue tabular-nums leading-none">
                    ₹{booking.amount}
                  </p>
                </div>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <dt className="text-xs uppercase tracking-wide text-academy-muted font-semibold">Booking</dt>
                  <dd className="font-semibold text-academy-navy mt-0.5">{booking.title}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-academy-muted font-semibold">Payment</dt>
                  <dd className="font-mono font-semibold text-academy-navy mt-0.5">
                    {booking.paymentMethod === 'UPI' ? `UPI · UTR ${booking.utr}` : 'Cash on arrival'}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs uppercase tracking-wide text-academy-muted font-semibold">Details</dt>
                  <dd className="text-academy-navy mt-0.5">{booking.summary}</dd>
                </div>
                {booking.associationId && (
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-academy-muted font-semibold">Association ID</dt>
                    <dd className="font-mono text-academy-navy mt-0.5">{booking.associationId}</dd>
                  </div>
                )}
                {booking.level && (
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-academy-muted font-semibold">Highest Level</dt>
                    <dd className="text-academy-navy mt-0.5">{booking.level}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-xs uppercase tracking-wide text-academy-muted font-semibold">Submitted</dt>
                  <dd className="text-xs text-academy-navy mt-0.5">{formatTimestamp(booking.createdAt)}</dd>
                </div>
              </dl>

              <div>
                <label htmlFor="link-reject-note" className="block text-xs font-semibold uppercase tracking-wide text-academy-muted mb-1">
                  Optional note (shown if rejected)
                </label>
                <input
                  id="link-reject-note"
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. UTR verified / payment not received"
                  className="w-full rounded-xl border border-sky-200 bg-white px-3.5 py-2.5 text-sm text-academy-navy outline-none focus:border-academy-blue"
                />
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                  <span>{error}</span>
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-sky-100">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDecision('reject')}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-5 py-3 text-sm font-bold text-red-700 hover:bg-red-100 disabled:opacity-50 cursor-pointer"
                >
                  <XCircle className="h-4 w-4" />
                  Reject &amp; Release Slot
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDecision('approve')}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {busy ? 'Processing...' : 'Approve & Issue Receipt'}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
