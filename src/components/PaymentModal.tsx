import { useEffect, useMemo, useState, FormEvent } from 'react';
import {
  X,
  Mail,
  Copy,
  Check,
  Smartphone,
  AlertCircle,
  Clock,
  ShieldCheck,
  Lock,
  ArrowLeft,
  ArrowRight,
  RefreshCw,
  CheckCircle2,
} from 'lucide-react';
import { api } from '../lib/api';
import { ACADEMY_CONFIG } from '../lib/constants';
import {
  BookingRecord,
  EmailDispatchResult,
  PaymentMethod,
  PendingJob,
  UserProfile,
} from '../lib/types';
import { formatUtrGroups, validateUtrClient } from '../lib/utr';
import { ReceiptView } from './ReceiptView';

interface PaymentModalProps {
  job: PendingJob | null;
  profile: UserProfile;
  onClose: () => void;
  onBookingChanged?: () => void;
  onOpenAdminApproval?: (bookingId: string) => void;
  isAdmin: boolean;
}

const SESSION_SECONDS = 600; // 10-minute checkout timer
const UPI_APPS = ['PhonePe', 'Google Pay', 'Paytm', 'BHIM / Other'] as const;

function makeOrderRef(): string {
  const rand = Math.floor(100000 + Math.random() * 899999);
  return `FSORD${rand}`;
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
  const [upiStep, setUpiStep] = useState<1 | 2>(1);
  const [upiApp, setUpiApp] = useState<(typeof UPI_APPS)[number]>('PhonePe');
  const [utr, setUtr] = useState('');
  const [utrConfirm, setUtrConfirm] = useState('');
  const [confirmedTransfer, setConfirmedTransfer] = useState(false);

  const [utrServerState, setUtrServerState] = useState<{
    status: 'idle' | 'checking' | 'ok' | 'invalid';
    message?: string;
  }>({ status: 'idle' });

  const [orderRef, setOrderRef] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(SESSION_SECONDS);

  const [associationId, setAssociationId] = useState('');
  const [level, setLevel] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [liveBooking, setLiveBooking] = useState<BookingRecord | null>(null);
  const [emailResult, setEmailResult] = useState<EmailDispatchResult | null>(null);

  const [copiedKey, setCopiedKey] = useState<'vpa' | 'amt' | 'ref' | 'link' | 'utr' | null>(null);

  useEffect(() => {
    setMethod('UPI');
    setUpiStep(1);
    setUpiApp('PhonePe');
    setUtr('');
    setUtrConfirm('');
    setConfirmedTransfer(false);
    setUtrServerState({ status: 'idle' });
    setOrderRef(makeOrderRef());
    setSecondsLeft(SESSION_SECONDS);
    setAssociationId('');
    setLevel('');
    setError('');
    setSubmitting(false);
    setLiveBooking(null);
    setEmailResult(null);
    setCopiedKey(null);
  }, [job]);

  // Countdown session timer while paying
  useEffect(() => {
    if (!job || liveBooking || secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [job, liveBooking, secondsLeft]);

  // Real-time anti-fake & duplicate UTR check once 12 digits are entered
  useEffect(() => {
    if (method !== 'UPI' || liveBooking) return;
    const clean = utr.replace(/\D/g, '');
    if (clean.length < 12) {
      setUtrServerState({ status: 'idle' });
      return;
    }

    const localCheck = validateUtrClient(clean);
    if (!localCheck.valid) {
      setUtrServerState({
        status: 'invalid',
        message: localCheck.reason || 'Invalid UTR format.',
      });
      return;
    }

    let active = true;
    setUtrServerState({ status: 'checking' });
    const debounce = window.setTimeout(() => {
      api
        .checkUtr(clean)
        .then((res) => {
          if (!active) return;
          if (res.valid && !res.duplicate) {
            setUtrServerState({
              status: 'ok',
              message: 'Valid format & unique transaction ID',
            });
          } else {
            setUtrServerState({
              status: 'invalid',
              message: res.reason || 'This UTR cannot be accepted.',
            });
          }
        })
        .catch(() => {
          if (!active) return;
          setUtrServerState({ status: 'idle' });
        });
    }, 280);

    return () => {
      active = false;
      window.clearTimeout(debounce);
    };
  }, [utr, method, liveBooking]);

  // Live poll after submitting booking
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
    }, 4000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [liveBooking?.id, liveBooking?.status, onBookingChanged]);

  const localUtr = useMemo(() => validateUtrClient(utr), [utr]);
  const cleanUtr = localUtr.normalized;
  const cleanConfirm = utrConfirm.replace(/\D/g, '');
  const utrMatched = cleanUtr.length === 12 && cleanUtr === cleanConfirm;

  if (!job) return null;

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');
  const sessionExpired = secondsLeft === 0;

  const upiHref = `upi://pay?pa=${encodeURIComponent(ACADEMY_CONFIG.upiVpa)}&pn=${encodeURIComponent(
    'Featherstrike Academy'
  )}&am=${job.amount}&cu=INR&tr=${encodeURIComponent(orderRef)}&tn=${encodeURIComponent(
    `Featherstrike ${orderRef}`
  )}`;

  const copyValue = async (key: typeof copiedKey, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard blocked in iframe
    }
  };

  const handleRefreshSession = () => {
    setOrderRef(makeOrderRef());
    setSecondsLeft(SESSION_SECONDS);
    setError('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (sessionExpired) {
      setError('Payment session expired. Refresh the session timer and try again.');
      return;
    }

    if (job.needId) {
      if (!associationId.trim()) {
        setError('Enter your badminton association ID.');
        return;
      }
      if (!['State', 'National', 'International'].includes(level)) {
        setError(
          'This programme requires State, National, or International level play. Please do not pay if ineligible.'
        );
        return;
      }
    }

    if (method === 'UPI') {
      if (upiStep === 1) {
        setUpiStep(2);
        return;
      }
      if (!localUtr.valid) {
        setError(
          localUtr.reason ||
            'Pay via UPI first, then enter the exact 12-digit UTR number from your payment receipt.'
        );
        return;
      }
      if (utrServerState.status === 'invalid') {
        setError(utrServerState.message || 'This UTR number is invalid or already used.');
        return;
      }
      if (!utrMatched) {
        setError('Both UTR fields must match exactly. Please re-check your 12-digit UTR.');
        return;
      }
      if (!confirmedTransfer) {
        setError('Please tick the confirmation box verifying that you completed the UPI transfer.');
        return;
      }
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

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-4 overflow-y-auto">
      <div className="relative my-auto w-full max-w-xl">
        {liveBooking && liveBooking.status !== 'pending' ? (
          <ReceiptView booking={liveBooking} onClose={onClose} />
        ) : liveBooking ? (
          <div className="w-full overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-[#041b33] px-6 py-4 text-white">
              <div>
                <p className="font-display text-2xl font-extrabold italic uppercase text-academy-lime leading-none">
                  Transaction Under Review
                </p>
                <p className="text-xs text-sky-200 mt-1">
                  Order Ref: <span className="font-mono font-semibold">{liveBooking.id}</span>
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
              {/* 3-Step Verification Progress */}
              <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-2.5">
                  <CheckCircle2 className="mx-auto h-4 w-4 text-emerald-600 mb-1" />
                  <p className="font-bold text-emerald-900">1. Submitted</p>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5">
                  <Clock className="mx-auto h-4 w-4 text-amber-600 mb-1" />
                  <p className="font-bold text-amber-900">2. Bank Check</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                  <ShieldCheck className="mx-auto h-4 w-4 text-slate-400 mb-1" />
                  <p className="font-semibold text-slate-500">3. Receipt</p>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">Amount</span>
                  <span className="font-mono font-bold text-academy-navy tabular-nums">
                    ₹{liveBooking.amount.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Payment Method</span>
                  <span className="font-semibold text-academy-navy">
                    {liveBooking.paymentMethod === 'UPI' ? 'UPI Transfer' : 'Cash on Arrival'}
                  </span>
                </div>
                {liveBooking.utr && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">UTR Reference</span>
                    <button
                      type="button"
                      onClick={() => copyValue('utr', liveBooking.utr!)}
                      className="inline-flex items-center gap-1 font-mono font-semibold text-academy-blue hover:underline cursor-pointer"
                    >
                      {formatUtrGroups(liveBooking.utr)}
                      {copiedKey === 'utr' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                    </button>
                  </div>
                )}
              </div>

              <p className="text-xs leading-relaxed text-slate-600">
                Your slot is held while <strong>{ACADEMY_CONFIG.adminEmail}</strong> verifies this transaction against the academy bank/PhonePe statement. This screen updates automatically once approved.
              </p>

              {emailResult?.sent ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 flex items-center gap-2">
                  <Mail className="h-4 w-4 text-emerald-600 shrink-0" />
                  Verification request emailed to <strong>{emailResult.adminEmail}</strong>.
                </div>
              ) : emailResult ? (
                <div className="rounded-xl border border-sky-200 bg-academy-ice/60 p-4 space-y-3">
                  <p className="text-xs text-academy-navy leading-relaxed">
                    Notify <strong>{emailResult.adminEmail}</strong> directly or share the one-tap approval link:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={emailResult.mailtoUrl}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-academy-blue px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-700"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      Email Admin
                    </a>
                    <button
                      type="button"
                      onClick={() => copyValue('link', emailResult.approvalUrl)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-white px-3.5 py-2 text-xs font-bold text-academy-navy hover:bg-sky-50 cursor-pointer"
                    >
                      {copiedKey === 'link' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedKey === 'link' ? 'Link copied' : 'Copy approval link'}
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

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-academy-navy hover:bg-slate-50 cursor-pointer"
                >
                  Track in My Bookings
                </button>
              </div>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="w-full overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
          >
            {/* Enterprise Checkout Header */}
            <div className="flex items-start justify-between gap-4 bg-[#041b33] px-6 py-4 text-white">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[11px] text-sky-300 font-medium">
                  <Lock className="h-3 w-3 text-academy-lime" />
                  <span>Secure Checkout</span>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={() => copyValue('ref', orderRef)}
                    className="font-mono hover:text-white cursor-pointer"
                    title="Copy order reference"
                  >
                    {orderRef}
                  </button>
                </div>
                <h3 className="font-display text-3xl font-extrabold italic uppercase text-academy-lime leading-tight mt-0.5 truncate">
                  {job.title}
                </h3>
                <p className="text-xs text-sky-200/90 truncate">{job.summary}</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-sky-200 hover:bg-white/10 hover:text-white cursor-pointer shrink-0"
                aria-label="Close payment modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-5 max-h-[80vh] overflow-y-auto">
              {/* Amount + Live Session Timer */}
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Total Payable
                  </p>
                  <p className="font-mono text-3xl font-bold text-academy-navy tabular-nums leading-tight">
                    ₹{job.amount.toLocaleString('en-IN')}
                  </p>
                  {job.discountPercent > 0 && (
                    <p className="text-[11px] text-emerald-700 font-medium">
                      {job.discountLabel}: {job.discountPercent}% off ₹{job.baseAmount}
                    </p>
                  )}
                </div>

                <div className="text-right">
                  <p className="text-[11px] text-slate-500">Session Timer</p>
                  {sessionExpired ? (
                    <button
                      type="button"
                      onClick={handleRefreshSession}
                      className="mt-0.5 inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800 hover:bg-amber-200 cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Refresh
                    </button>
                  ) : (
                    <p
                      className={`font-mono text-lg font-bold tabular-nums ${
                        secondsLeft < 60 ? 'text-red-600' : 'text-academy-blue'
                      }`}
                    >
                      {mins}:{secs}
                    </p>
                  )}
                </div>
              </div>

              {/* Payment Method Selector */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setMethod('UPI');
                    setError('');
                  }}
                  className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition cursor-pointer ${
                    method === 'UPI'
                      ? 'border-academy-navy bg-academy-navy text-academy-lime'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                  }`}
                >
                  QR / UPI Payment
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMethod('Cash');
                    setError('');
                  }}
                  className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition cursor-pointer ${
                    method === 'Cash'
                      ? 'border-academy-navy bg-academy-navy text-academy-lime'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                  }`}
                >
                  Cash on Arrival
                </button>
              </div>

              {method === 'UPI' && (
                <div className="space-y-4">
                  {/* Guided 2-Step Indicator */}
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setUpiStep(1)}
                      className={`flex-1 rounded-lg py-2 text-center transition cursor-pointer ${
                        upiStep === 1
                          ? 'bg-academy-blue text-white'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      }`}
                    >
                      1. Scan &amp; Pay ₹{job.amount}
                    </button>
                    <button
                      type="button"
                      onClick={() => setUpiStep(2)}
                      className={`flex-1 rounded-lg py-2 text-center transition cursor-pointer ${
                        upiStep === 2
                          ? 'bg-academy-blue text-white'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      2. Verify UTR ID
                    </button>
                  </div>

                  {upiStep === 1 ? (
                    <div className="rounded-2xl border border-slate-200 bg-[#050b1d] p-5 text-white space-y-4">
                      <img
                        src={ACADEMY_CONFIG.assets.qr}
                        alt="PhonePe UPI QR code for Featherstrike"
                        className="mx-auto w-48 rounded-xl border border-white/15 bg-white p-1"
                      />

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => copyValue('vpa', ACADEMY_CONFIG.upiVpa)}
                          className="flex items-center justify-between gap-2 rounded-lg border border-white/15 bg-white/8 px-3 py-2 hover:bg-white/15 cursor-pointer"
                        >
                          <span className="truncate font-mono">{ACADEMY_CONFIG.upiVpa}</span>
                          {copiedKey === 'vpa' ? (
                            <Check className="h-3.5 w-3.5 text-academy-lime shrink-0" />
                          ) : (
                            <Copy className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => copyValue('amt', String(job.amount))}
                          className="flex items-center justify-between gap-2 rounded-lg border border-white/15 bg-white/8 px-3 py-2 hover:bg-white/15 cursor-pointer"
                        >
                          <span className="font-mono font-semibold">
                            Exact Amt: ₹{job.amount}
                          </span>
                          {copiedKey === 'amt' ? (
                            <Check className="h-3.5 w-3.5 text-academy-lime shrink-0" />
                          ) : (
                            <Copy className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                          )}
                        </button>
                      </div>

                      <div className="space-y-2">
                        <p className="text-[11px] text-sky-200/80 text-center">
                          Select your app &amp; pay with auto-filled amount &amp; order ref:
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                          {UPI_APPS.map((app) => (
                            <button
                              key={app}
                              type="button"
                              onClick={() => setUpiApp(app)}
                              className={`rounded-lg py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                                upiApp === app
                                  ? 'bg-academy-lime text-academy-navy'
                                  : 'bg-white/10 text-sky-100 hover:bg-white/20'
                              }`}
                            >
                              {app}
                            </button>
                          ))}
                        </div>
                        <a
                          href={upiHref}
                          className="mt-2 w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-academy-blue px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-600 transition"
                        >
                          <Smartphone className="h-3.5 w-3.5" />
                          Pay ₹{job.amount} via {upiApp}
                        </a>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5 space-y-4">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-academy-navy">
                          Paid via {upiApp} · ₹{job.amount.toLocaleString('en-IN')}
                        </span>
                        <button
                          type="button"
                          onClick={() => setUpiStep(1)}
                          className="inline-flex items-center gap-1 font-semibold text-academy-blue hover:underline cursor-pointer"
                        >
                          <ArrowLeft className="h-3 w-3" />
                          Show QR
                        </button>
                      </div>

                      <div>
                        <label
                          htmlFor="utr-input"
                          className="flex items-center justify-between text-xs font-semibold text-academy-navy mb-1"
                        >
                          <span>12-Digit UTR / UPI Ref No.</span>
                          <span className="font-mono text-[11px] text-slate-400">
                            {cleanUtr.length}/12
                          </span>
                        </label>
                        <input
                          id="utr-input"
                          type="text"
                          inputMode="numeric"
                          maxLength={14}
                          value={formatUtrGroups(utr)}
                          onChange={(e) => setUtr(e.target.value.replace(/\D/g, '').slice(0, 12))}
                          placeholder="4283 9102 4821"
                          autoComplete="off"
                          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono tracking-wider text-academy-navy outline-none focus:border-academy-blue"
                        />
                        {utrServerState.status === 'checking' && (
                          <p className="mt-1 text-[11px] text-slate-500">
                            Checking transaction ID format &amp; uniqueness...
                          </p>
                        )}
                        {utrServerState.status === 'ok' && (
                          <p className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {utrServerState.message}
                          </p>
                        )}
                        {utrServerState.status === 'invalid' && (
                          <p className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-red-700">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                            {utrServerState.message}
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="utr-confirm"
                          className="block text-xs font-semibold text-academy-navy mb-1"
                        >
                          Re-enter 12-Digit UTR to Confirm
                        </label>
                        <input
                          id="utr-confirm"
                          type="text"
                          inputMode="numeric"
                          maxLength={14}
                          value={formatUtrGroups(utrConfirm)}
                          onChange={(e) =>
                            setUtrConfirm(e.target.value.replace(/\D/g, '').slice(0, 12))
                          }
                          placeholder="Re-enter exact 12-digit UTR"
                          autoComplete="off"
                          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono tracking-wider text-academy-navy outline-none focus:border-academy-blue"
                        />
                        {cleanConfirm.length === 12 && !utrMatched && (
                          <p className="mt-1 text-[11px] font-semibold text-red-700">
                            UTR numbers do not match.
                          </p>
                        )}
                        {utrMatched && utrServerState.status === 'ok' && (
                          <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                            UTR confirmed and matches.
                          </p>
                        )}
                      </div>

                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        Where to find UTR: Open {upiApp} → <strong>History</strong> → tap your completed payment → copy the <strong>12-digit UTR / UPI Ref ID</strong>. Dummy, sequential, and reused IDs are blocked automatically.
                      </p>

                      <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={confirmedTransfer}
                          onChange={(e) => setConfirmedTransfer(e.target.checked)}
                          className="mt-0.5 accent-academy-blue shrink-0"
                        />
                        <span>
                          I confirm I have transferred <strong>₹{job.amount.toLocaleString('en-IN')}</strong> to{' '}
                          <span className="font-mono">{ACADEMY_CONFIG.upiVpa}</span> and understand invalid or reused UTRs will be rejected.
                        </span>
                      </label>
                    </div>
                  )}
                </div>
              )}

              {job.needId && (
                <div className="grid gap-3 sm:grid-cols-2 rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                  <div className="sm:col-span-2 text-xs font-medium text-amber-900">
                    Eligibility verification: Association ID and State level or higher required.
                  </div>
                  <div>
                    <label
                      htmlFor="assoc-id"
                      className="block text-xs font-semibold text-academy-navy mb-1"
                    >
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
                    <label
                      htmlFor="assoc-level"
                      className="block text-xs font-semibold text-academy-navy mb-1"
                    >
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

              <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                <img
                  src={profile.photoDataUrl}
                  alt={profile.name}
                  className="h-9 w-9 rounded-lg object-cover border border-slate-200"
                />
                <div className="min-w-0">
                  <p className="font-semibold text-academy-navy truncate">
                    {profile.name} ·{' '}
                    <span className="font-mono text-academy-blue">{profile.memberId}</span>
                  </p>
                  <p className="truncate">
                    {profile.email} · +91 {profile.phone}
                  </p>
                </div>
              </div>

              {error && (
                <div
                  className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
                  role="alert"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-academy-navy hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                {method === 'UPI' && upiStep === 1 ? (
                  <button
                    type="submit"
                    disabled={sessionExpired}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-academy-blue px-6 py-2.5 text-sm font-bold text-white transition hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                  >
                    I Paid — Verify UTR
                    <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={
                      submitting ||
                      sessionExpired ||
                      (method === 'UPI' &&
                        (!localUtr.valid ||
                          !utrMatched ||
                          !confirmedTransfer ||
                          utrServerState.status === 'invalid' ||
                          utrServerState.status === 'checking'))
                    }
                    className="rounded-xl bg-academy-blue px-6 py-2.5 text-sm font-bold text-white transition hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {submitting ? 'Verifying & Submitting...' : 'Submit for Approval'}
                  </button>
                )}
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
