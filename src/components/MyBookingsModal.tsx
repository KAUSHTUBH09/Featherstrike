import { useEffect, useState } from 'react';
import { X, Receipt, Clock, CheckCircle2, XCircle, IdCard } from 'lucide-react';
import { api } from '../lib/api';
import { formatTimestamp } from '../lib/constants';
import { BookingRecord, UserProfile } from '../lib/types';
import { AcademyIdCard } from './AcademyIdCard';
import { ReceiptView } from './ReceiptView';

interface MyBookingsModalProps {
  open: boolean;
  initialTab?: 'bookings' | 'id';
  profile: UserProfile;
  onClose: () => void;
}

export function MyBookingsModal({
  open,
  initialTab = 'bookings',
  profile,
  onClose,
}: MyBookingsModalProps) {
  const [tab, setTab] = useState<'bookings' | 'id'>(initialTab);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [selectedBooking, setSelectedBooking] = useState<BookingRecord | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  useEffect(() => {
    if (!open) return;
    let active = true;

    const load = () => {
      api
        .getMyBookings()
        .then((res) => {
          if (!active) return;
          setBookings(res.bookings);
          setSelectedBooking((prev) =>
            prev ? res.bookings.find((b) => b.id === prev.id) || prev : null
          );
        })
        .catch(() => {
          // Keep current list
        });
    };

    load();
    const timer = window.setInterval(load, 4000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-academy-navy/75 p-4 backdrop-blur-xs overflow-y-auto">
      <div className="relative my-auto w-full max-w-2xl">
        {selectedBooking ? (
          <ReceiptView
            booking={selectedBooking}
            onClose={() => setSelectedBooking(null)}
          />
        ) : (
          <div className="w-full overflow-hidden rounded-3xl border border-academy-navy/10 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-academy-navy px-6 py-4 text-white">
              <div>
                <h3 className="font-display text-3xl font-extrabold italic uppercase text-academy-lime leading-none">
                  Member Portal
                </h3>
                <p className="text-xs text-sky-200 mt-0.5">
                  {profile.name} · {profile.memberId}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-sky-200 hover:bg-white/10 hover:text-white cursor-pointer"
                aria-label="Close member portal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex border-b border-sky-100 px-6 pt-3 gap-2">
              <button
                type="button"
                onClick={() => setTab('bookings')}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-bold transition cursor-pointer ${
                  tab === 'bookings'
                    ? 'border-academy-blue text-academy-navy'
                    : 'border-transparent text-academy-muted hover:text-academy-navy'
                }`}
              >
                <Receipt className="h-4 w-4" />
                My Bookings &amp; Receipts
              </button>
              <button
                type="button"
                onClick={() => setTab('id')}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-bold transition cursor-pointer ${
                  tab === 'id'
                    ? 'border-academy-blue text-academy-navy'
                    : 'border-transparent text-academy-muted hover:text-academy-navy'
                }`}
              >
                <IdCard className="h-4 w-4" />
                Academy ID Card
              </button>
            </div>

            <div className="p-6 max-h-[70vh] overflow-y-auto">
              {tab === 'id' ? (
                <div className="flex flex-col items-center gap-4">
                  <AcademyIdCard profile={profile} showPrintButton />
                </div>
              ) : bookings.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-sky-200 bg-slate-50 p-10 text-center space-y-2">
                  <p className="font-bold text-academy-navy">No bookings yet</p>
                  <p className="text-sm text-academy-muted">
                    Book a court, request personal training, or join a plan to see your status and receipts here.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {bookings.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-2xl border border-sky-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-academy-blue/50 transition"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-display text-2xl font-bold uppercase text-academy-navy leading-none">
                            {b.title}
                          </p>
                          {b.status === 'approved' && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                              <CheckCircle2 className="h-3 w-3" />
                              Confirmed
                            </span>
                          )}
                          {b.status === 'pending' && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                              <Clock className="h-3 w-3" />
                              Pending Approval
                            </span>
                          )}
                          {b.status === 'rejected' && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-800">
                              <XCircle className="h-3 w-3" />
                              Declined
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-academy-muted">{b.summary}</p>
                        <p className="text-[11px] font-mono text-academy-muted">
                          Ref: {b.receiptNumber || b.id} · {formatTimestamp(b.createdAt)}
                        </p>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                        <p className="font-display text-2xl font-extrabold italic text-academy-blue tabular-nums leading-none">
                          ₹{b.amount}
                        </p>
                        <button
                          type="button"
                          onClick={() => setSelectedBooking(b)}
                          className="rounded-lg bg-academy-navy px-3 py-1.5 text-xs font-bold text-academy-lime hover:bg-[#0a3b6c] cursor-pointer whitespace-nowrap"
                        >
                          {b.status === 'approved' ? 'View Receipt' : 'View Status'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
