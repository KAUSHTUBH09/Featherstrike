import { CheckCircle2, PartyPopper, Printer, X, XCircle } from 'lucide-react';
import { BookingRecord } from '../lib/types';

interface NotificationPopupProps {
  booking: BookingRecord | null;
  onViewReceipt: (booking: BookingRecord) => void;
  onDismiss: (bookingId: string) => void;
}

export function NotificationPopup({
  booking,
  onViewReceipt,
  onDismiss,
}: NotificationPopupProps) {
  if (!booking) return null;

  const isApproved = booking.status === 'approved';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-academy-navy/80 p-4 backdrop-blur-xs">
      <div className="relative w-full max-w-md overflow-hidden rounded-3xl border border-white/20 bg-white shadow-2xl">
        <div
          className={`px-6 pt-8 pb-6 text-center text-white relative ${
            isApproved
              ? 'bg-gradient-to-br from-academy-navy via-[#0b4a8c] to-academy-blue'
              : 'bg-gradient-to-br from-red-900 to-red-700'
          }`}
        >
          <button
            type="button"
            onClick={() => onDismiss(booking.id)}
            aria-label="Close notification"
            className="absolute right-4 top-4 rounded-lg p-1.5 text-white/75 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>

          <div
            className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full mb-4 ${
              isApproved ? 'bg-academy-lime text-academy-navy' : 'bg-white/20 text-white'
            }`}
          >
            {isApproved ? (
              <PartyPopper className="h-8 w-8" />
            ) : (
              <XCircle className="h-8 w-8" />
            )}
          </div>

          <h2 className="font-display text-4xl font-extrabold italic uppercase leading-none text-white">
            {isApproved ? 'Congratulations!' : 'Booking Update'}
          </h2>
          <p className="mt-2 text-sm font-semibold text-academy-lime">
            {isApproved
              ? 'Welcome to Featherstrike Badminton Academy!'
              : 'Your request could not be approved'}
          </p>
        </div>

        <div className="p-6 space-y-4">
          <div className="rounded-2xl border border-sky-100 bg-academy-ice/60 p-4 space-y-1.5 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-academy-navy">{booking.title}</span>
              <span className="font-display text-2xl font-extrabold italic text-academy-blue tabular-nums">
                ₹{booking.amount}
              </span>
            </div>
            <p className="text-xs text-academy-muted">{booking.summary}</p>
            {isApproved && booking.receiptNumber && (
              <p className="flex items-center gap-1.5 pt-1 text-xs font-mono font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Receipt No: {booking.receiptNumber}
              </p>
            )}
          </div>

          {booking.adminNote && (
            <p className="text-center text-sm text-academy-navy/90 leading-relaxed">
              &ldquo;{booking.adminNote}&rdquo;
            </p>
          )}

          <div className="grid gap-2.5 sm:grid-cols-2 pt-1">
            {isApproved && (
              <button
                type="button"
                onClick={() => onViewReceipt(booking)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-academy-navy px-4 py-3 text-sm font-bold text-academy-lime hover:bg-[#0a3b6c] cursor-pointer"
              >
                <Printer className="h-4 w-4" />
                View Receipt
              </button>
            )}
            <button
              type="button"
              onClick={() => onDismiss(booking.id)}
              className={`inline-flex items-center justify-center rounded-xl px-4 py-3 text-sm font-bold cursor-pointer ${
                isApproved
                  ? 'border border-sky-200 bg-white text-academy-navy hover:bg-sky-50'
                  : 'sm:col-span-2 bg-academy-navy text-white hover:bg-[#0a3b6c]'
              }`}
            >
              {isApproved ? 'Awesome, Thanks!' : 'Close'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
