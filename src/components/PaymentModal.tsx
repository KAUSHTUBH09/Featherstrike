import { useEffect, useRef, useState, FormEvent, ChangeEvent } from 'react';
import {
  X,
  Mail,
  Copy,
  Check,
  AlertCircle,
  Clock,
  ShieldCheck,
  Lock,
  ArrowLeft,
  ArrowRight,
  RefreshCw,
  CheckCircle2,
  CreditCard,
  Banknote,
  QrCode,
  UserCheck,
  Award,
  Upload,
  Smartphone,
  ScanSearch,
  XCircle,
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
import { loadRazorpayCheckout } from '../lib/razorpay';
import { compressReceiptImage } from '../lib/receiptImage';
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
const PLAYING_LEVELS = [
  'Beginner / Recreational',
  'District',
  'State',
  'National',
  'International',
] as const;

const STATE_PLUS_LEVELS = new Set(['State', 'National', 'International']);

interface ReceiptCheck {
  key: string;
  label: string;
  passed: boolean;
  detail: string;
}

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
  // Strictly Step 1 (Player Details) -> Step 2 (Payment QR & Receipt Proof)
  const [step, setStep] = useState<1 | 2>(1);
  const [associationId, setAssociationId] = useState('');
  const [level, setLevel] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('UPI');
  const [upiApp, setUpiApp] = useState<(typeof UPI_APPS)[number]>('PhonePe');

  const [gateway, setGateway] = useState<{
    loading: boolean;
    razorpayEnabled: boolean;
    screenshotVerifyEnabled: boolean;
    expectedUpiId: string;
  }>({
    loading: true,
    razorpayEnabled: false,
    screenshotVerifyEnabled: true,
    expectedUpiId: ACADEMY_CONFIG.upiVpa,
  });

  // Receipt screenshot upload & AI verification state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [screenshotDataUrl, setScreenshotDataUrl] = useState<string | null>(null);
  const [screenshotName, setScreenshotName] = useState('');
  const [verifyingReceipt, setVerifyingReceipt] = useState(false);
  const [receiptToken, setReceiptToken] = useState<string | null>(null);
  const [receiptChecks, setReceiptChecks] = useState<ReceiptCheck[]>([]);
  const [receiptVerified, setReceiptVerified] = useState(false);
  const [extractedInfo, setExtractedInfo] = useState<{
    appDetected: string | null;
    amountFound: number | null;
    upiIdFound: string | null;
    utrFound: string | null;
    dateTimeFound: string | null;
    status: string;
  } | null>(null);

  const [orderRef, setOrderRef] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(SESSION_SECONDS);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [verifyingText, setVerifyingText] = useState('');
  const [liveBooking, setLiveBooking] = useState<BookingRecord | null>(null);
  const [emailResult, setEmailResult] = useState<EmailDispatchResult | null>(null);
  const [copiedKey, setCopiedKey] = useState<'vpa' | 'amt' | 'ref' | 'link' | null>(null);

  useEffect(() => {
    setStep(1);
    setAssociationId('');
    setLevel('');
    setMethod('UPI');
    setUpiApp('PhonePe');
    setScreenshotDataUrl(null);
    setScreenshotName('');
    setVerifyingReceipt(false);
    setReceiptToken(null);
    setReceiptChecks([]);
    setReceiptVerified(false);
    setExtractedInfo(null);
    setOrderRef(makeOrderRef());
    setSecondsLeft(SESSION_SECONDS);
    setError('');
    setSubmitting(false);
    setVerifyingText('');
    setLiveBooking(null);
    setEmailResult(null);
    setCopiedKey(null);

    if (!job) return;
    let active = true;
    setGateway((g) => ({ ...g, loading: true }));
    api
      .getPaymentConfig()
      .then((cfg) => {
        if (!active) return;
        setGateway({
          loading: false,
          razorpayEnabled: cfg.razorpayEnabled,
          screenshotVerifyEnabled: cfg.screenshotVerifyEnabled,
          expectedUpiId: cfg.expectedUpiId || ACADEMY_CONFIG.upiVpa,
        });
      })
      .catch(() => {
        if (!active) return;
        setGateway({
          loading: false,
          razorpayEnabled: false,
          screenshotVerifyEnabled: true,
          expectedUpiId: ACADEMY_CONFIG.upiVpa,
        });
      });
    return () => {
      active = false;
    };
  }, [job]);

  // Countdown session timer
  useEffect(() => {
    if (!job || liveBooking || secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [job, liveBooking, secondsLeft]);

  // Live poll after submitting booking for final admin confirmation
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

  if (!job) return null;

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');
  const sessionExpired = secondsLeft === 0;
  const requiresHighLevel = Boolean(job.needId);
  const levelSelected = Boolean(level);
  const levelEligible = !requiresHighLevel || !level || STATE_PLUS_LEVELS.has(level);
  const discountAmount = Math.max(0, job.baseAmount - job.amount);
  const targetUpiId = gateway.expectedUpiId || ACADEMY_CONFIG.upiVpa;

  const upiHref = `upi://pay?pa=${encodeURIComponent(targetUpiId)}&pn=${encodeURIComponent(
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

  const handleProceedToPayment = (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!level) {
      setError('Please select your playing level (required) before viewing payment QR.');
      return;
    }
    if (requiresHighLevel && !STATE_PLUS_LEVELS.has(level)) {
      setError(
        'This programme requires State, National, or International level play. Select an eligible level or choose Beginner / Intermediate.'
      );
      return;
    }
    setStep(2);
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setReceiptToken(null);
    setReceiptVerified(false);
    setReceiptChecks([]);
    setExtractedInfo(null);
    try {
      const compressed = await compressReceiptImage(file);
      setScreenshotDataUrl(compressed);
      setScreenshotName(file.name);
    } catch (err) {
      setScreenshotDataUrl(null);
      setScreenshotName('');
      setError(err instanceof Error ? err.message : 'Could not load screenshot.');
    }
  };

  const handleVerifyScreenshot = async () => {
    if (!screenshotDataUrl) {
      setError('Upload your UPI payment receipt screenshot first.');
      return;
    }
    setError('');
    setVerifyingReceipt(true);
    setReceiptToken(null);
    setReceiptVerified(false);
    setReceiptChecks([]);
    setExtractedInfo(null);

    try {
      const res = await api.verifyReceiptScreenshot({
        ...job,
        level,
        associationId: associationId.trim() || undefined,
        screenshotDataUrl,
      });
      setReceiptChecks(res.checks || []);
      setExtractedInfo(res.extracted || null);
      if (res.verified && res.receiptToken) {
        setReceiptVerified(true);
        setReceiptToken(res.receiptToken);
      } else {
        setReceiptVerified(false);
        setReceiptToken(null);
        setError(
          res.error ||
            `Verification failed. Make sure the receipt clearly shows Successful status, ₹${job.amount}, and UPI ID ${targetUpiId}.`
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not verify the screenshot right now. Please try again.'
      );
    } finally {
      setVerifyingReceipt(false);
    }
  };

  const handleSubmitVerifiedUpi = async () => {
    setError('');
    if (sessionExpired) {
      setError('Session expired. Refresh the timer and verify your receipt again.');
      return;
    }
    if (!receiptVerified || !receiptToken) {
      setError('Verify your payment receipt screenshot first before submitting your booking.');
      return;
    }
    setSubmitting(true);
    setVerifyingText('Submitting verified receipt for confirmation...');
    try {
      const res = await api.createBooking({
        ...job,
        paymentMethod: 'UPI',
        receiptToken,
        associationId: associationId.trim() || undefined,
        level,
      });
      setLiveBooking(res.booking);
      setEmailResult(res.emailResult);
      onBookingChanged?.();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not submit your booking. Please try again.'
      );
    } finally {
      setSubmitting(false);
      setVerifyingText('');
    }
  };

  const handleRazorpayPay = async () => {
    setError('');
    if (sessionExpired) {
      setError('Session expired. Refresh the timer and try again.');
      return;
    }
    setSubmitting(true);
    setVerifyingText('Opening secure Razorpay checkout...');

    try {
      const sdkLoaded = await loadRazorpayCheckout();
      if (!sdkLoaded || !window.Razorpay) {
        throw new Error(
          'Could not load Razorpay checkout script. Check your internet connection or try again.'
        );
      }

      const order = await api.createRazorpayOrder({
        ...job,
        level,
        associationId: associationId.trim() || undefined,
      });

      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: ACADEMY_CONFIG.name,
        description: `${job.title} (${order.orderRef})`,
        order_id: order.orderId,
        prefill: {
          name: profile.name,
          email: profile.email,
          contact: profile.phone,
        },
        notes: {
          memberId: profile.memberId,
          level,
          ...(associationId.trim() ? { baiId: associationId.trim() } : {}),
        },
        theme: { color: '#1d4ed8' },
        modal: {
          ondismiss: () => {
            setSubmitting(false);
            setVerifyingText('');
            setError('Payment window closed before completing payment. No booking was created.');
          },
        },
        handler: async (response) => {
          setVerifyingText('Verifying payment directly with bank...');
          try {
            const verified = await api.verifyRazorpayPayment({
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
            setLiveBooking(verified.booking);
            onBookingChanged?.();
          } catch (verifyErr) {
            setError(
              verifyErr instanceof Error
                ? verifyErr.message
                : 'Payment verification failed. Contact the academy with your payment ID.'
            );
          } finally {
            setSubmitting(false);
            setVerifyingText('');
          }
        },
      });

      rzp.on('payment.failed', (evt) => {
        setSubmitting(false);
        setVerifyingText('');
        setError(evt.error?.description || 'Payment failed at the bank. No booking was created.');
      });

      rzp.open();
    } catch (err) {
      setSubmitting(false);
      setVerifyingText('');
      setError(
        err instanceof Error ? err.message : 'Unable to start Razorpay checkout right now.'
      );
    }
  };

  const handleCashReserve = async () => {
    setError('');
    if (sessionExpired) {
      setError('Session expired. Refresh the timer and try again.');
      return;
    }
    setSubmitting(true);
    setVerifyingText('Reserving slot for cash payment...');
    try {
      const res = await api.createBooking({
        ...job,
        paymentMethod: 'Cash',
        associationId: associationId.trim() || undefined,
        level,
      });
      setLiveBooking(res.booking);
      setEmailResult(res.emailResult);
      onBookingChanged?.();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not reserve your slot. Please try again.'
      );
    } finally {
      setSubmitting(false);
      setVerifyingText('');
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-3 sm:p-4 overflow-y-auto">
      <div className="relative my-auto w-full max-w-2xl">
        {liveBooking && liveBooking.status !== 'pending' ? (
          <ReceiptView booking={liveBooking} onClose={onClose} />
        ) : liveBooking ? (
          <div className="w-full overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-[#041b33] px-6 py-4 text-white">
              <div>
                <p className="font-display text-2xl font-extrabold italic uppercase text-academy-lime leading-none">
                  {liveBooking.paymentMethod === 'UPI'
                    ? 'Verified Receipt Submitted'
                    : 'Cash Reservation Pending'}
                </p>
                <p className="text-xs text-sky-200 mt-1">
                  Booking Ref: <span className="font-mono font-semibold">{liveBooking.id}</span>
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
              <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-2.5">
                  <CheckCircle2 className="mx-auto h-4 w-4 text-emerald-600 mb-1" />
                  <p className="font-bold text-emerald-900">
                    {liveBooking.paymentMethod === 'UPI' ? '1. Receipt Verified' : '1. Reserved'}
                  </p>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5">
                  <Clock className="mx-auto h-4 w-4 text-amber-600 mb-1" />
                  <p className="font-bold text-amber-900">
                    {liveBooking.paymentMethod === 'UPI' ? '2. Admin Confirm' : '2. Pay Cash'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                  <ShieldCheck className="mx-auto h-4 w-4 text-slate-400 mb-1" />
                  <p className="font-semibold text-slate-500">3. Official Receipt</p>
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
                    {liveBooking.paymentMethod === 'UPI'
                      ? 'UPI (AI-Verified Receipt Attached)'
                      : 'Cash on Arrival'}
                  </span>
                </div>
                {liveBooking.utr && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Extracted Ref / UTR</span>
                    <span className="font-mono font-semibold text-academy-blue">
                      {liveBooking.utr}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-500">Playing Level</span>
                  <span className="font-semibold text-academy-navy">{liveBooking.level || '—'}</span>
                </div>
                {liveBooking.associationId && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Badminton India ID</span>
                    <span className="font-mono font-semibold text-academy-navy">
                      {liveBooking.associationId}
                    </span>
                  </div>
                )}
              </div>

              <p className="text-xs leading-relaxed text-slate-600">
                {liveBooking.paymentMethod === 'UPI' ? (
                  <>
                    Your receipt passed all automated checks (including matching UPI ID{' '}
                    <span className="font-mono font-semibold">{targetUpiId}</span> and exact
                    amount). <strong>{ACADEMY_CONFIG.adminEmail}</strong> will perform the final
                    bank confirmation and issue your receipt. This screen updates automatically.
                  </>
                ) : (
                  <>
                    Please pay <strong>₹{liveBooking.amount.toLocaleString('en-IN')} cash</strong>{' '}
                    at the academy counter. <strong>{ACADEMY_CONFIG.adminEmail}</strong> will
                    confirm your booking and issue your official receipt.
                  </>
                )}
              </p>

              {emailResult?.sent ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 flex items-center gap-2">
                  <Mail className="h-4 w-4 text-emerald-600 shrink-0" />
                  Verification request emailed to <strong>{emailResult.adminEmail}</strong>.
                </div>
              ) : emailResult ? (
                <div className="rounded-xl border border-sky-200 bg-academy-ice/60 p-4 space-y-3">
                  <p className="text-xs text-academy-navy leading-relaxed">
                    Notify <strong>{emailResult.adminEmail}</strong> directly:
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

              <div className="flex justify-end pt-2 border-t border-slate-100">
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
          <div className="w-full overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            {/* Checkout Header */}
            <div className="flex items-start justify-between gap-4 bg-[#041b33] px-5 sm:px-6 py-4 text-white">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-sky-300 font-medium">
                  <Lock className="h-3 w-3 text-academy-lime" />
                  <span>Featherstrike Secure Checkout</span>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={() => copyValue('ref', orderRef)}
                    className="font-mono hover:text-white cursor-pointer"
                    title="Copy order reference"
                  >
                    {orderRef}
                    {copiedKey === 'ref' ? ' (copied)' : ''}
                  </button>
                </div>
                <h3 className="font-display text-2xl sm:text-3xl font-extrabold italic uppercase text-academy-lime leading-tight mt-0.5 truncate">
                  {job.title}
                </h3>
                <p className="text-xs text-sky-200/90 truncate">{job.summary}</p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <div className="hidden sm:block text-right">
                  <p className="text-[10px] uppercase tracking-wide text-sky-300/80">Session</p>
                  {sessionExpired ? (
                    <button
                      type="button"
                      onClick={handleRefreshSession}
                      className="inline-flex items-center gap-1 text-xs font-bold text-amber-300 hover:text-amber-200 cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Refresh
                    </button>
                  ) : (
                    <p
                      className={`font-mono text-sm font-bold tabular-nums ${
                        secondsLeft < 60 ? 'text-red-300' : 'text-academy-lime'
                      }`}
                    >
                      {mins}:{secs}
                    </p>
                  )}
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
            </div>

            {/* 3-Stage Stepper */}
            <div className="grid grid-cols-3 border-b border-slate-200 bg-slate-50 px-4 sm:px-6 py-2.5 text-[11px] font-semibold">
              <div
                className={`flex items-center gap-1.5 ${
                  step === 1 ? 'text-academy-blue' : 'text-emerald-700'
                }`}
              >
                {step === 2 ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <UserCheck className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>1. Player Details</span>
              </div>
              <div
                className={`flex items-center justify-center gap-1.5 ${
                  step === 2 ? 'text-academy-blue' : 'text-slate-400'
                }`}
              >
                <CreditCard className="h-3.5 w-3.5 shrink-0" />
                <span>2. Pay &amp; Verify</span>
              </div>
              <div className="flex items-center justify-end gap-1.5 text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                <span>3. Confirmed</span>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-5 max-h-[78vh] overflow-y-auto">
              {/* Itemized Order Overview Card */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/90 p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between text-slate-600">
                  <span>Base Fee ({job.title})</span>
                  <span className="font-mono tabular-nums font-medium text-slate-800">
                    ₹{job.baseAmount.toLocaleString('en-IN')}
                  </span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex items-center justify-between text-emerald-700 font-medium">
                    <span>
                      Discount ({job.discountLabel || 'Special'} · {job.discountPercent}%)
                    </span>
                    <span className="font-mono tabular-nums">
                      −₹{discountAmount.toLocaleString('en-IN')}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between text-slate-500">
                  <span>Convenience / Platform Fee</span>
                  <span className="font-mono font-semibold text-emerald-700">₹0</span>
                </div>
                <div className="border-t border-slate-200 pt-2.5 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wide text-academy-navy">
                    Total Payable
                  </span>
                  <span className="font-mono text-2xl font-bold text-academy-navy tabular-nums">
                    ₹{job.amount.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              {step === 1 ? (
                /* STEP 1: Player Details FIRST (BAI ID Optional, Playing Level Required) */
                <form onSubmit={handleProceedToPayment} className="space-y-4">
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label
                          htmlFor="bai-id-input"
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-academy-navy"
                        >
                          <Award className="h-3.5 w-3.5 text-academy-blue" />
                          Badminton India (BAI) ID
                        </label>
                        <span className="text-[11px] font-medium text-slate-400">Optional</span>
                      </div>
                      <input
                        id="bai-id-input"
                        type="text"
                        maxLength={40}
                        value={associationId}
                        onChange={(e) => setAssociationId(e.target.value)}
                        placeholder="e.g. BAI-2026-1042 (leave blank if you don't have one)"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-academy-navy outline-none focus:border-academy-blue"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <label
                          htmlFor="level-group"
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-academy-navy"
                        >
                          <UserCheck className="h-3.5 w-3.5 text-academy-blue" />
                          Your Playing Level
                        </label>
                        <span className="text-[11px] font-semibold text-red-600">Required</span>
                      </div>
                      <div
                        id="level-group"
                        className="grid grid-cols-1 sm:grid-cols-2 gap-2"
                        role="radiogroup"
                        aria-label="Playing Level"
                      >
                        {PLAYING_LEVELS.map((opt) => {
                          const active = level === opt;
                          const ineligible = requiresHighLevel && !STATE_PLUS_LEVELS.has(opt);
                          return (
                            <button
                              key={opt}
                              type="button"
                              role="radio"
                              aria-checked={active}
                              onClick={() => {
                                setLevel(opt);
                                setError('');
                              }}
                              className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition cursor-pointer ${
                                active
                                  ? ineligible
                                    ? 'border-amber-500 bg-amber-50 text-amber-900'
                                    : 'border-academy-blue bg-academy-blue text-white'
                                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white'
                              }`}
                            >
                              <span>{opt}</span>
                              {active && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>

                      {requiresHighLevel && (
                        <p className="mt-2.5 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                          <strong>Eligibility:</strong> {job.title} requires{' '}
                          <strong>State, National, or International</strong> level play. Badminton
                          India ID is optional.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Member Profile Summary */}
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

                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
                    <p className="text-[11px] text-slate-500">
                      Payment QR opens after you select your playing level.
                    </p>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={onClose}
                        className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-academy-navy hover:bg-slate-50 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={!levelSelected || !levelEligible}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-academy-blue px-6 py-2.5 text-sm font-bold text-white transition hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        Continue to Payment QR
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </form>
              ) : (
                /* STEP 2: Payment QR + Mandatory Screenshot Proof Verification */
                <div className="space-y-4">
                  {/* Entered Player Details Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-2.5 text-xs">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-academy-navy">
                      <span>
                        Level: <strong>{level}</strong>
                      </span>
                      <span>
                        BAI ID:{' '}
                        <strong className="font-mono">
                          {associationId.trim() || 'Not provided'}
                        </strong>
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setStep(1);
                        setError('');
                      }}
                      className="inline-flex items-center gap-1 font-semibold text-academy-blue hover:underline cursor-pointer"
                    >
                      <ArrowLeft className="h-3 w-3" />
                      Edit
                    </button>
                  </div>

                  {/* Payment Method Selector */}
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setMethod('UPI');
                        setError('');
                      }}
                      className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                        method === 'UPI'
                          ? 'border-academy-navy bg-academy-navy text-academy-lime'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <QrCode className="h-4 w-4 shrink-0" />
                      <span>UPI QR + Receipt Proof</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMethod('Cash');
                        setError('');
                      }}
                      className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                        method === 'Cash'
                          ? 'border-academy-navy bg-academy-navy text-academy-lime'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <Banknote className="h-4 w-4 shrink-0" />
                      <span>Cash on Arrival</span>
                    </button>
                  </div>

                  {method === 'UPI' ? (
                    gateway.loading ? (
                      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center text-xs text-slate-500">
                        Loading secure payment options...
                      </div>
                    ) : gateway.razorpayEnabled ? (
                      /* LIVE RAZORPAY AUTOMATIC GATEWAY (takes priority when configured) */
                      <div className="rounded-2xl border border-emerald-200 bg-[#041b33] p-5 text-white space-y-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-academy-lime">
                              <ShieldCheck className="h-4 w-4" />
                              Verified Live Payment Gateway — Razorpay
                            </p>
                            <p className="text-xs text-sky-200/90 mt-1">
                              Real bank verification enabled. Instant receipt generated upon payment.
                            </p>
                          </div>
                          <Lock className="h-5 w-5 text-emerald-400 shrink-0" />
                        </div>
                        <button
                          type="button"
                          onClick={handleRazorpayPay}
                          disabled={submitting || sessionExpired}
                          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-academy-lime px-5 py-3.5 text-sm font-extrabold text-academy-navy hover:bg-lime-300 transition disabled:opacity-50 cursor-pointer"
                        >
                          <Lock className="h-4 w-4" />
                          {submitting
                            ? verifyingText || 'Processing...'
                            : `Pay ₹${job.amount.toLocaleString('en-IN')} Securely via Razorpay`}
                        </button>
                      </div>
                    ) : (
                      /* UPI QR + MANDATORY SCREENSHOT PROOF + AI VERIFICATION */
                      <div className="space-y-4">
                        {/* Step A: Scan QR & Pay */}
                        <div className="rounded-2xl border border-slate-200 bg-[#041b33] p-4 sm:p-5 text-white space-y-4">
                          <div className="flex flex-col sm:flex-row items-center gap-4">
                            <img
                              src={ACADEMY_CONFIG.assets.qr}
                              alt="Featherstrike PhonePe UPI QR code"
                              className="w-36 sm:w-40 rounded-xl border border-white/20 bg-white p-1 shrink-0"
                            />
                            <div className="space-y-2.5 w-full text-xs">
                              <div>
                                <p className="font-bold text-academy-lime text-sm">
                                  Step A — Pay ₹{job.amount.toLocaleString('en-IN')} via UPI
                                </p>
                                <p className="text-sky-200/85 mt-0.5 leading-relaxed">
                                  Scan this QR or copy the UPI ID below. After paying, take a{' '}
                                  <strong>full screenshot</strong> showing the UPI ID{' '}
                                  <span className="font-mono text-white">{targetUpiId}</span>.
                                </p>
                              </div>

                              <div className="grid grid-cols-1 gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => copyValue('vpa', targetUpiId)}
                                  className="w-full flex items-center justify-between gap-2 rounded-lg border border-white/15 bg-white/10 px-3 py-2 hover:bg-white/15 cursor-pointer"
                                >
                                  <span className="truncate font-mono">{targetUpiId}</span>
                                  {copiedKey === 'vpa' ? (
                                    <Check className="h-3.5 w-3.5 text-academy-lime shrink-0" />
                                  ) : (
                                    <Copy className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => copyValue('amt', String(job.amount))}
                                  className="w-full flex items-center justify-between gap-2 rounded-lg border border-white/15 bg-white/10 px-3 py-2 hover:bg-white/15 cursor-pointer"
                                >
                                  <span className="font-mono font-semibold">
                                    Exact Amount: ₹{job.amount.toLocaleString('en-IN')}
                                  </span>
                                  {copiedKey === 'amt' ? (
                                    <Check className="h-3.5 w-3.5 text-academy-lime shrink-0" />
                                  ) : (
                                    <Copy className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                                  )}
                                </button>
                              </div>

                              <div className="flex flex-wrap gap-1.5 pt-0.5">
                                {UPI_APPS.map((app) => (
                                  <button
                                    key={app}
                                    type="button"
                                    onClick={() => setUpiApp(app)}
                                    className={`rounded-md px-2 py-1 text-[10px] font-semibold transition cursor-pointer ${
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
                                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-academy-blue px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-600 transition"
                              >
                                <Smartphone className="h-3.5 w-3.5" />
                                Open {upiApp} to Pay ₹{job.amount.toLocaleString('en-IN')}
                              </a>
                            </div>
                          </div>
                        </div>

                        {/* Step B: Mandatory Receipt Screenshot Upload & Verification */}
                        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5 space-y-4">
                          <div>
                            <p className="font-bold text-academy-navy text-sm flex items-center gap-1.5">
                              <ScanSearch className="h-4 w-4 text-academy-blue" />
                              Step B — Upload &amp; Verify Payment Receipt Screenshot
                            </p>
                            <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                              Manual 12-digit UTR typing is disabled. Upload your clear{' '}
                              <strong>{upiApp} payment receipt screenshot</strong> — our verifier
                              checks that it is genuine, marked <strong>Successful</strong>, paid
                              to <span className="font-mono font-semibold">{targetUpiId}</span>,
                              for exactly{' '}
                              <strong>₹{job.amount.toLocaleString('en-IN')}</strong>, and never used
                              before.
                            </p>
                          </div>

                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            onChange={handleFileChange}
                            className="hidden"
                          />

                          {!screenshotDataUrl ? (
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              className="w-full rounded-xl border-2 border-dashed border-sky-300 bg-white px-4 py-6 text-center hover:border-academy-blue hover:bg-sky-50/50 transition cursor-pointer"
                            >
                              <Upload className="mx-auto h-7 w-7 text-academy-blue mb-2" />
                              <p className="text-xs font-bold text-academy-navy">
                                Click to upload payment receipt screenshot
                              </p>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                JPG, PNG, or WebP · Must show UPI ID{' '}
                                <span className="font-mono">{targetUpiId}</span> &amp; ₹{job.amount}
                              </p>
                            </button>
                          ) : (
                            <div className="flex flex-col sm:flex-row items-center gap-4 rounded-xl border border-slate-200 bg-white p-3">
                              <img
                                src={screenshotDataUrl}
                                alt="Uploaded payment receipt preview"
                                className="h-32 w-24 rounded-lg object-cover border border-slate-200 shrink-0"
                              />
                              <div className="flex-1 min-w-0 space-y-2 text-xs w-full">
                                <p className="font-semibold text-academy-navy truncate">
                                  {screenshotName || 'payment-receipt.jpg'}
                                </p>
                                <div className="flex flex-wrap gap-2">
                                  <button
                                    type="button"
                                    onClick={handleVerifyScreenshot}
                                    disabled={verifyingReceipt || receiptVerified}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-academy-blue px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                                  >
                                    <ScanSearch className="h-3.5 w-3.5" />
                                    {verifyingReceipt
                                      ? 'Verifying Receipt...'
                                      : receiptVerified
                                      ? 'Verified!'
                                      : 'Verify Receipt Screenshot'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    disabled={verifyingReceipt}
                                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                                  >
                                    Change Image
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Live 6-Point Verification Checklist */}
                          {receiptChecks.length > 0 && (
                            <div
                              className={`rounded-xl border p-3.5 space-y-2 text-xs ${
                                receiptVerified
                                  ? 'border-emerald-200 bg-emerald-50/70'
                                  : 'border-red-200 bg-red-50/70'
                              }`}
                            >
                              <p
                                className={`font-bold ${
                                  receiptVerified ? 'text-emerald-900' : 'text-red-900'
                                }`}
                              >
                                {receiptVerified
                                  ? 'All Verification Checks Passed'
                                  : 'Verification Failed — Booking Blocked'}
                              </p>
                              <ul className="space-y-1.5">
                                {receiptChecks.map((c) => (
                                  <li key={c.key} className="flex items-start gap-2">
                                    {c.passed ? (
                                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                    ) : (
                                      <XCircle className="h-3.5 w-3.5 text-red-600 shrink-0 mt-0.5" />
                                    )}
                                    <div className="min-w-0">
                                      <span
                                        className={`font-semibold ${
                                          c.passed ? 'text-emerald-900' : 'text-red-900'
                                        }`}
                                      >
                                        {c.label}:
                                      </span>{' '}
                                      <span className="text-slate-700">{c.detail}</span>
                                    </div>
                                  </li>
                                ))}
                              </ul>
                              {extractedInfo && (extractedInfo.utrFound || extractedInfo.dateTimeFound) && (
                                <p className="pt-1.5 border-t border-black/10 text-[11px] text-slate-600 font-mono">
                                  {extractedInfo.appDetected ? `${extractedInfo.appDetected} · ` : ''}
                                  {extractedInfo.utrFound ? `UTR ${extractedInfo.utrFound} · ` : ''}
                                  {extractedInfo.dateTimeFound || ''}
                                </p>
                              )}
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={handleSubmitVerifiedUpi}
                            disabled={!receiptVerified || !receiptToken || submitting || sessionExpired}
                            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-700 transition disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <ShieldCheck className="h-4 w-4" />
                            {submitting
                              ? verifyingText || 'Submitting...'
                              : receiptVerified
                              ? 'Confirm & Submit Verified Booking'
                              : 'Verify Screenshot Above to Unlock Booking'}
                          </button>
                        </div>
                      </div>
                    )
                  ) : (
                    /* CASH ON ARRIVAL */
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 space-y-4">
                      <div className="flex items-start gap-3">
                        <Banknote className="h-5 w-5 text-academy-blue shrink-0 mt-0.5" />
                        <div className="space-y-1 text-xs text-slate-700">
                          <p className="font-bold text-academy-navy text-sm">
                            Pay ₹{job.amount.toLocaleString('en-IN')} Cash at Academy Counter
                          </p>
                          <p className="leading-relaxed">
                            Your booking will be marked strictly as{' '}
                            <strong>Pending — Cash Due on Arrival</strong> (no online payment is
                            claimed). The admin issues your official receipt once cash is collected.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleCashReserve}
                        disabled={submitting || sessionExpired}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-academy-blue px-5 py-3 text-sm font-bold text-white hover:bg-blue-700 transition disabled:opacity-50 cursor-pointer"
                      >
                        <Clock className="h-4 w-4" />
                        {submitting
                          ? verifyingText || 'Reserving...'
                          : `Reserve Slot — Pay ₹${job.amount.toLocaleString('en-IN')} Cash`}
                      </button>
                    </div>
                  )}

                  {error && (
                    <div
                      className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
                      role="alert"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                      <span>{error}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setStep(1);
                        setError('');
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-academy-navy hover:bg-slate-50 cursor-pointer"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Back to Details
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
