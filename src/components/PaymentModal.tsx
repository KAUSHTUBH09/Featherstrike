import { useEffect, useState, FormEvent } from 'react';
import { X, Mail, Copy, Check, Smartphone, AlertCircle, Clock, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { ACADEMY_CONFIG } from '../lib/constants';
import { BookingRecord, EmailDispatchResult, PaymentMethod, PendingJob, UserProfile } from '../lib/types';
import { ReceiptView } from './ReceiptView';

interface PaymentModalProps {
  job: PendingJob | null;
  profile: UserProfile;
  onClose: () => void;
  onBookingChanged?: () => void;
  onOpenAdminApproval?: (bookingId: string) => void;
  isAdmin: boolean;
}

export function PaymentModal({
  job,
  profile,
  onClose,
  onBookingChanged,
  onOpenAdminApproval,
  isAdmin,
}: PaymentModalProps) {
  const [method, setMethod] = useState<PaymentMethod>('UPI');
  const [utr, setUtr] = useState('');
  const [associationId, setAssociationId] = useState('');
  const [level, setLevel] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [liveBooking, setLiveBooking] = useState<BookingRecord | null>(null);
  const [emailResult, setEmailResult] = useState<EmailDispatchResult | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setMethod('UPI');
    setUtr('');
    setAssociationId('');
    setLevel('');
    setError('');
    setSubmitting(false);
    setLiveBooking(null);
    setEmailResult(null);
    setCopied(false);
  }, [job]);

  useEffect(() => {
    if (!liveBooking || liveBooking.status !== 'pending') return;
    let active = true;
    const timer = window.setInterval(() => {
      api
        .getBooking(liveBooking.id)
        .then((res) => {
          if (active) {
            setLiveBooking(res.booking);
            if (res.booking.status !== 'pending') {
              onBookingChanged?.();
            }
          }
        })
        .catch(() => {
          // Keep polling
        });
    }, 3000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [liveBooking?.id, liveBooking?.status, onBookingChanged]);

  if (!job) return null;

  const upiHref = `upi://pay?pa=${encodeURIComponent(ACADEMY_CONFIG.upiVpa)}&pn=${encodeURIComponent(
    'Featherstrike'
  )}&am=${job.amount}&cu=INR`;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (job.needId) {
      if (!associationId.trim()) {
        setError('Enter your badminton association ID.');
        return;
      }
      if (!['State', 'National', 'International'].includes(level)) {
        setError('This programme requires State, National, or International level play. Please do not pay if ineligible.');
        return;
      }
    }

    const cleanUtr = utr.replace(/\D/g, '');
    if (method === 'UPI' && !/^\d{12}$/.test(cleanUtr)) {
      setError('Pay via UPI first, then enter the exact 12-digit UTR number from your payment app.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.createBooking({
        ...job,
        paymentMethod: method,
        utr: method === 'UPI' ? cleanUtr : undefined,
        associationId: job.needId ? associationId.trim() : undefined,
        level: job.needId ? level : undefined,
      });
      setLiveBooking(res.booking);
      setEmailResult(res.emailResult);
      onBookingChanged?.();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not submit your booking request. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyLink = async () => {
    if (!emailResult?.approvalUrl) return;
    try {
      await navigator.clipboard.writeText(emailResult.approvalUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in iframe
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-academy-navy/75 p-4 backdrop-blur-xs overflow-y-auto">
      <div className="relative my-auto w-full max-w-xl">
        {liveBooking && liveBooking.status !== 'pending' ? (
          <ReceiptView booking={liveBooking} onClose={onClose} />
        ) : liveBooking ? (
          <div className="w-full overflow-hidden rounded-3xl border border-academy-navy/10 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-academy-navy px-6 py-4 text-white">
              <div>
                <p className="font-display text-2xl font-extrabold italic uppercase text-academy-lime leading-none">
                  Payment Submitted
                </p>
                <p className="text-xs text-sky-200 mt-0.5">
                  Awaiting approval from {ACADEMY_CONFIG.adminEmail}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-sky-200 hover:bg-white/10 hover:text-white cursor-pointer"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
                <Clock className="h-5 w-5 shrink-0 mt-0.5 text-amber-600" />
                <div className="space-y-1">
                  <p className="font-bold">Waiting for academy approval</p>
                  <p className="text-xs leading-relaxed text-amber-900">
                    Your booking (<span className="font-mono font-semibold">{liveBooking.id}</span>) is saved and your slot is held. This window updates automatically to show <strong>Booking Confirmed</strong> and your printable receipt once <strong>{ACADEMY_CONFIG.adminEmail}</strong> taps Approve.
                  </p>
                </div>
              </div>

              {emailResult?.sent ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-center gap-2">
                  <Mail className="h-4 w-4 text-emerald-600 shrink-0" />
                  Approval email automatically sent to <strong>{emailResult.adminEmail}</strong>.
                </div>
              ) : emailResult ? (
                <div className="rounded-xl border border-sky-200 bg-academy-ice/60 p-4 space-y-3">
                  <p className="text-xs text-academy-navy leading-relaxed">
                    Automatic SMTP email is not configured on the server yet. Send the pre-filled approval email directly to <strong>{emailResult.adminEmail}</strong> or share the one-tap approval link below:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={emailResult.mailtoUrl}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-academy-blue px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-700"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      Email {emailResult.adminEmail}
                    </a>
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-white px-3.5 py-2 text-xs font-bold text-academy-navy hover:bg-sky-50 cursor-pointer"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? 'Link copied' : 'Copy approval link'}
                    </button>
                  </div>
                </div>
              ) : null}

              {isAdmin && onOpenAdminApproval && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAdminApproval(liveBooking.id);
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-academy-navy/15 bg-academy-lime px-4 py-3 text-sm font-bold text-academy-navy hover:bg-lime-300 cursor-pointer"
                >
                  <ShieldCheck className="h-4 w-4" />
                  Open in Admin Approvals
                </button>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-sky-100">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-sky-200 bg-white px-5 py-2.5 text-sm font-semibold text-academy-navy hover:bg-sky-50 cursor-pointer"
                >
                  Track in My Bookings
                </button>
              </div>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="w-full overflow-hidden rounded-3xl border border-academy-navy/10 bg-white shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 bg-academy-navy px-6 py-4 text-white">
              <div>
                <h3 className="font-display text-3xl font-extrabold italic uppercase text-academy-lime leading-none">
                  {job.title}
                </h3>
                <p className="text-xs text-sky-200 mt-1">{job.summary}</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-sky-200 hover:bg-white/10 hover:text-white cursor-pointer"
                aria-label="Close payment modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
              <div className="flex items-center justify-between rounded-2xl border border-sky-200 bg-academy-ice/60 px-4 py-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-academy-muted">
                    Total Payable
                  </p>
                  {job.discountPercent > 0 && (
                    <p className="text-xs text-emerald-700 font-medium">
                      {job.discountLabel}: {job.discountPercent}% off (actual ₹{job.baseAmount})
                    </p>
                  )}
                </div>
                <p className="font-display text-4xl font-extrabold italic text-academy-blue tabular-nums leading-none">
                  ₹{job.amount}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label
                  className={`flex items-center gap-2.5 rounded-xl border p-3 text-sm font-semibold cursor-pointer transition ${
                    method === 'UPI'
                      ? 'border-academy-blue bg-blue-50 text-academy-navy'
                      : 'border-sky-200 bg-white text-academy-muted'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={method === 'UPI'}
                    onChange={() => setMethod('UPI')}
                    className="accent-academy-blue"
                  />
                  QR / UPI Payment
                </label>
                <label
                  className={`flex items-center gap-2.5 rounded-xl border p-3 text-sm font-semibold cursor-pointer transition ${
                    method === 'Cash'
                      ? 'border-academy-blue bg-blue-50 text-academy-navy'
                      : 'border-sky-200 bg-white text-academy-muted'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={method === 'Cash'}
                    onChange={() => setMethod('Cash')}
                    className="accent-academy-blue"
                  />
                  Cash on Arrival
                </label>
              </div>

              {method === 'UPI' && (
                <div className="rounded-2xl border border-sky-200 bg-[#070a10] p-5 text-white space-y-4">
                  <img
                    src={ACADEMY_CONFIG.assets.qr}
                    alt="PhonePe UPI QR code for Featherstrike"
                    className="mx-auto w-56 rounded-xl"
                  />
                  <div className="text-center space-y-2">
                    <p className="font-mono text-sm font-semibold text-white">
                      {ACADEMY_CONFIG.upiVpa}
                    </p>
                    <a
                      href={upiHref}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-4 py-2 text-xs font-semibold text-white hover:bg-white/25 transition"
                    >
                      <Smartphone className="h-3.5 w-3.5" />
                      Open UPI app on phone
                    </a>
                  </div>
                  <div>
                    <label htmlFor="utr-input" className="block text-xs font-semibold text-sky-200 mb-1">
                      UPI Transaction ID (UTR, 12 digits)
                    </label>
                    <input
                      id="utr-input"
                      type="text"
                      inputMode="numeric"
                      maxLength={12}
                      value={utr}
                      onChange={(e) => setUtr(e.target.value.replace(/\D/g, '').slice(0, 12))}
                      placeholder="Enter 12-digit UTR after paying"
                      className="w-full rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-sm font-mono text-white placeholder:text-slate-400 outline-none focus:border-academy-lime"
                    />
                  </div>
                </div>
              )}

              {job.needId && (
                <div className="grid gap-3 sm:grid-cols-2 rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                  <div className="sm:col-span-2 text-xs font-medium text-amber-900">
                    Eligibility verification: Association ID and State level or higher required.
                  </div>
                  <div>
                    <label htmlFor="assoc-id" className="block text-xs font-semibold text-academy-navy mb-1">
                      Badminton Association ID
                    </label>
                    <input
                      id="assoc-id"
                      type="text"
                      value={associationId}
                      onChange={(e) => setAssociationId(e.target.value)}
                      placeholder="e.g. BAI-2026-1042"
                      className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm text-academy-navy outline-none focus:border-academy-blue"
                    />
                  </div>
                  <div>
                    <label htmlFor="assoc-level" className="block text-xs font-semibold text-academy-navy mb-1">
                      Highest Level Played
                    </label>
                    <select
                      id="assoc-level"
                      value={level}
                      onChange={(e) => setLevel(e.target.value)}
                      className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm text-academy-navy outline-none focus:border-academy-blue"
                    >
                      <option value="">Choose level</option>
                      <option value="District or below">District or below</option>
                      <option value="State">State</option>
                      <option value="National">National</option>
                      <option value="International">International</option>
                    </select>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-3 rounded-xl border border-sky-100 bg-slate-50 px-3.5 py-2.5 text-xs text-academy-muted">
                <img
                  src={profile.photoDataUrl}
                  alt={profile.name}
                  className="h-9 w-9 rounded-lg object-cover border border-sky-200"
                />
                <div className="min-w-0">
                  <p className="font-semibold text-academy-navy truncate">
                    {profile.name} · <span className="font-mono text-academy-blue">{profile.memberId}</span>
                  </p>
                  <p className="truncate">{profile.email} · +91 {profile.phone}</p>
                </div>
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800" role="alert">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-sky-100">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-sky-200 bg-white px-5 py-2.5 text-sm font-semibold text-academy-navy hover:bg-sky-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-academy-blue px-6 py-2.5 text-sm font-bold text-white transition hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Submitting for approval...' : 'Submit for Approval'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
