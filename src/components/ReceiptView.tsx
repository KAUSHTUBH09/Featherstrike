import { CheckCircle2, Printer, X, Clock, XCircle } from 'lucide-react';
import { BookingRecord } from '../lib/types';
import { ACADEMY_CONFIG, formatTimestamp } from '../lib/constants';

interface ReceiptViewProps {
  booking: BookingRecord;
  onClose?: () => void;
}

export function ReceiptView({ booking, onClose }: ReceiptViewProps) {
  const isApproved = booking.status === 'approved';
  const isRejected = booking.status === 'rejected';

  return (
    <div className="print-only-card w-full overflow-hidden rounded-2xl border border-academy-navy/15 bg-white shadow-xl">
      <div
        className={`px-6 py-5 text-white flex items-start justify-between gap-4 ${
          isApproved
            ? 'bg-academy-navy'
            : isRejected
            ? 'bg-red-900'
            : 'bg-[#0b3e72]'
        }`}
      >
        <div className="space-y-1">
          <p className="font-display text-3xl font-extrabold italic uppercase tracking-wide text-academy-lime leading-none">
            Featherstrike
          </p>
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-sky-200">
            {isApproved ? 'Official Booking Receipt' : isRejected ? 'Booking Declined' : 'Booking Request Submitted'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isApproved && (
            <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-1 text-xs font-bold text-emerald-200">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Confirmed
            </span>
          )}
          {!isApproved && !isRejected && (
            <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-400/20 border border-amber-300/40 px-2.5 py-1 text-xs font-bold text-amber-200">
              <Clock className="h-3.5 w-3.5" />
              Awaiting Approval
            </span>
          )}
          {isRejected && (
            <span className="inline-flex items-center gap-1.5 rounded-md bg-red-500/20 border border-red-300/40 px-2.5 py-1 text-xs font-bold text-red-100">
              <XCircle className="h-3.5 w-3.5" />
              Rejected
            </span>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="no-print rounded-lg p-1.5 text-sky-200 hover:bg-white/10 hover:text-white cursor-pointer"
              aria-label="Close receipt"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>

      <div className="p-6 space-y-5">
        {isApproved && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            <strong className="font-bold">Your booking is done and confirmed.</strong>{' '}
            Show this receipt and your digital Academy ID card at the front desk.
          </div>
        )}

        {isRejected && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
            <strong className="font-bold">This request was not approved.</strong>{' '}
            {booking.adminNote ? booking.adminNote : 'If you completed a UPI transfer, contact the academy desk.'}
          </div>
        )}

        <div className="flex items-center gap-4 rounded-xl border border-sky-100 bg-academy-ice/50 p-4">
          {booking.userPhotoDataUrl && (
            <img
              src={booking.userPhotoDataUrl}
              alt={booking.userName}
              className="h-14 w-14 shrink-0 rounded-lg object-cover border border-academy-navy/15"
            />
          )}
          <div className="min-w-0 flex-1">
            <p className="font-display text-2xl font-bold uppercase text-academy-navy leading-tight truncate">
              {booking.userName}
            </p>
            <p className="text-xs font-mono text-academy-blue font-semibold">{booking.memberId}</p>
            <p className="text-xs text-academy-muted truncate">
              {booking.userEmail} · +91 {booking.userPhone}
            </p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-[11px] uppercase tracking-wide text-academy-muted font-semibold">Amount</p>
            <p className="font-display text-3xl font-extrabold italic text-academy-blue tabular-nums leading-none">
              ₹{booking.amount}
            </p>
          </div>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm border-t border-sky-100 pt-4">
          <div>
            <dt className="text-xs uppercase tracking-wide text-academy-muted font-semibold">Booking Item</dt>
            <dd className="font-semibold text-academy-navy mt-0.5">{booking.title}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-academy-muted font-semibold">
              {isApproved ? 'Receipt Number' : 'Booking Reference'}
            </dt>
            <dd className="font-mono font-semibold text-academy-navy mt-0.5">
              {booking.receiptNumber || booking.id}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs uppercase tracking-wide text-academy-muted font-semibold">Details</dt>
            <dd className="text-academy-navy mt-0.5">{booking.summary}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-academy-muted font-semibold">Payment Mode</dt>
            <dd className="font-semibold text-academy-navy mt-0.5">
              {booking.paymentMethod === 'UPI' ? `UPI (UTR: ${booking.utr || '—'})` : 'Cash on arrival'}
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-academy-muted font-semibold">Pricing Breakdown</dt>
            <dd className="text-academy-navy mt-0.5 tabular-nums">
              Base ₹{booking.baseAmount}
              {booking.discountPercent > 0
                ? ` · ${booking.discountLabel || 'Offer'} (${booking.discountPercent}% off)`
                : ''}
            </dd>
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
            <dt className="text-xs uppercase tracking-wide text-academy-muted font-semibold">Submitted At</dt>
            <dd className="text-academy-navy mt-0.5 text-xs">{formatTimestamp(booking.createdAt)}</dd>
          </div>
          {isApproved && (
            <div>
              <dt className="text-xs uppercase tracking-wide text-academy-muted font-semibold">Approved By</dt>
              <dd className="text-academy-navy mt-0.5 text-xs truncate">
                {booking.approvedBy || ACADEMY_CONFIG.adminEmail} · {formatTimestamp(booking.approvedAt)}
              </dd>
            </div>
          )}
        </dl>

        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-t border-sky-100 pt-4">
          <p className="text-xs text-academy-muted">
            {ACADEMY_CONFIG.name} · {ACADEMY_CONFIG.phoneDisplay}
          </p>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl bg-academy-navy px-4 py-2.5 text-xs font-bold text-academy-lime transition hover:bg-[#0a3b6c] cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            Print Receipt
          </button>
        </div>
      </div>
    </div>
  );
}
