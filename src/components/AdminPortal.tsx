import { useEffect, useRef, useState, FormEvent, ChangeEvent } from 'react';
import {
  ShieldCheck,
  Camera,
  CheckCircle2,
  ArrowLeft,
  LogOut,
  Users,
  Receipt,
  AlertCircle,
  Lock,
  Mail,
  Upload,
  ScanFace,
  LayoutDashboard,
  CalendarDays,
  CreditCard,
  Star,
  Menu,
  X,
  RefreshCw,
  Eye,
  EyeOff,
} from 'lucide-react';
import { api, ApiError, getAdminToken } from '../lib/api';
import { ACADEMY_CONFIG } from '../lib/constants';
import { analyzeFaceAgainstReference } from '../lib/faceScan';
import {
  AdminAuthStatus,
  AdminMemberSummary,
  AdminSessionProfile,
  BookingRecord,
  ReviewRecord,
} from '../lib/types';
import { ReceiptView } from './ReceiptView';
import { Space3DScene } from './Space3DScene';
import { Tilt3D } from './Tilt3D';
import { AdminOverview } from './admin/AdminOverview';
import { AdminBookingsTab } from './admin/AdminBookingsTab';
import { AdminCourtGrid } from './admin/AdminCourtGrid';
import { AdminMembersTab } from './admin/AdminMembersTab';
import { AdminPaymentsTab } from './admin/AdminPaymentsTab';
import { AdminReviewsTab } from './admin/AdminReviewsTab';

type AdminTab = 'overview' | 'bookings' | 'schedule' | 'members' | 'payments' | 'reviews';

interface AdminPortalProps {
  onExit: () => void;
  onBookingChanged?: () => void;
}

export function AdminPortal({ onExit, onBookingChanged }: AdminPortalProps) {
  const [status, setStatus] = useState<AdminAuthStatus | null>(null);
  const [admin, setAdmin] = useState<AdminSessionProfile | null>(null);
  const [loading, setLoading] = useState(true);

  // Face scan step state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [facePreview, setFacePreview] = useState('');
  const [faceToken, setFaceToken] = useState('');
  const [matchPct, setMatchPct] = useState<number | null>(null);
  const [authError, setAuthError] = useState('');

  // Credentials step state
  const [email, setEmail] = useState(ACADEMY_CONFIG.adminPortalEmail);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Dashboard state
  const [tab, setTab] = useState<AdminTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [members, setMembers] = useState<AdminMemberSummary[]>([]);
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [busyReviewId, setBusyReviewId] = useState<string | null>(null);
  const [focusBookingId, setFocusBookingId] = useState<string | null>(null);
  const [receiptBooking, setReceiptBooking] = useState<BookingRecord | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [dashError, setDashError] = useState('');
  const [dashMessage, setDashMessage] = useState('');

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const s = await api.getAdminStatus();
        if (!active) return;
        setStatus(s);
        setEmail(s.adminEmail);

        if (getAdminToken()) {
          try {
            const me = await api.adminMe();
            if (active) setAdmin(me.admin);
          } catch {
            // Token expired; proceed to login
          }
        }
      } catch (err) {
        if (active) {
          setAuthError(err instanceof Error ? err.message : 'Could not load Admin Portal.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    init();
    return () => {
      active = false;
    };
  }, []);

  const loadPortalData = async (showSpinner = false) => {
    if (showSpinner) setRefreshing(true);
    try {
      const [bRes, mRes, rRes] = await Promise.all([
        api.getAdminBookings(true),
        api.getAdminMembers(),
        api.getReviews(),
      ]);
      setBookings(bRes.bookings);
      setMembers(mRes.members);
      setReviews(rRes.reviews);
      setDashError('');
    } catch (err) {
      setDashError(err instanceof Error ? err.message : 'Failed to load portal data.');
    } finally {
      if (showSpinner) setRefreshing(false);
    }
  };

  useEffect(() => {
    if (!admin) return;
    loadPortalData(false);
    const timer = window.setInterval(() => loadPortalData(false), 6000);
    return () => {
      window.clearInterval(timer);
    };
  }, [admin, refreshTick]);

  const startCamera = async () => {
    setAuthError('');
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera API unavailable.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch {
      setAuthError('Could not open live camera. Allow camera permission or upload your photo below.');
      stopCamera();
    }
  };

  const runFaceVerification = async (source: HTMLVideoElement | HTMLImageElement) => {
    setAuthError('');
    setScanning(true);
    try {
      const refUrl = status?.referencePhotoUrl || ACADEMY_CONFIG.assets.adminPhoto;
      const analysis = await analyzeFaceAgainstReference(source, refUrl);
      setFacePreview(analysis.livePhotoDataUrl);

      const res = await api.verifyAdminFace(analysis);
      setFaceToken(res.faceVerificationToken);
      setMatchPct(res.matchScore);
      stopCamera();
    } catch (err) {
      setFaceToken('');
      setMatchPct(null);
      setAuthError(
        err instanceof Error ? err.message : 'Face scan verification failed. Try again in clear light.'
      );
    } finally {
      setScanning(false);
    }
  };

  const handleCaptureAndScan = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) {
      setAuthError('Start your camera first before scanning.');
      return;
    }
    runFaceVerification(video);
  };

  const handleUploadFace = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setAuthError('Choose a valid image file.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => runFaceVerification(img);
      img.onerror = () => setAuthError('Could not read image.');
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleCredentialsSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!faceToken) {
      setAuthError('Complete live face scan verification first.');
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    const isSetup = status && !status.passwordConfigured;

    if (isSetup) {
      if (password.length < 8) {
        setAuthError('Choose an admin password with at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setAuthError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = isSetup
        ? await api.setupAdminPassword({
            email: cleanEmail,
            password,
            faceVerificationToken: faceToken,
          })
        : await api.adminLogin({
            email: cleanEmail,
            password,
            faceVerificationToken: faceToken,
          });
      setAdmin(res.admin);
      setPassword('');
      setConfirmPassword('');
      setFaceToken('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Admin sign-in failed.';
      setAuthError(msg);
      const httpStatus = err instanceof ApiError ? err.status : 0;
      if (httpStatus === 409) {
        // Sync status so the user immediately sees the Setup vs Sign In mode
        api.getAdminStatus().then(setStatus).catch(() => {});
      }
      // Clear single-use face token only on auth/face rejection (401/403), not on 5xx/network errors
      if (httpStatus === 401 || httpStatus === 403) {
        setFaceToken('');
        setMatchPct(null);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDecision = async (booking: BookingRecord, decision: 'approve' | 'reject') => {
    setDashError('');
    setDashMessage('');
    setBusyId(booking.id);
    try {
      const noteText = (notes[booking.id] || '').trim();
      const res = await api.decideBooking(
        booking.id,
        { decision, note: noteText },
        true
      );
      setBookings((prev) => prev.map((b) => (b.id === booking.id ? res.booking : b)));
      setDashMessage(
        decision === 'approve'
          ? `Approved ${booking.userName}'s booking! A "Congratulations! Welcome to Featherstrike Academy!" pop-up notification has been triggered on their account.`
          : `Rejected ${booking.userName}'s request and released any held court slots.`
      );
      setRefreshTick((t) => t + 1);
      onBookingChanged?.();
    } catch (err) {
      setDashError(err instanceof Error ? err.message : 'Could not update booking.');
    } finally {
      setBusyId(null);
    }
  };

  const handleBulkDecision = async (
    ids: string[],
    decision: 'approve' | 'reject',
    note?: string
  ) => {
    setDashError('');
    setDashMessage('');
    setBulkBusy(true);
    try {
      const res = await api.bulkDecideBookings({ ids, decision, note });
      setDashMessage(
        decision === 'approve'
          ? `Approved ${res.updatedCount} booking${res.updatedCount === 1 ? '' : 's'}! Welcome notifications have been triggered.`
          : `Rejected ${res.updatedCount} booking${res.updatedCount === 1 ? '' : 's'} and released held slots.`
      );
      setRefreshTick((t) => t + 1);
      onBookingChanged?.();
    } catch (err) {
      setDashError(err instanceof Error ? err.message : 'Could not complete bulk action.');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    setDashError('');
    setDashMessage('');
    setBusyReviewId(reviewId);
    try {
      await api.deleteAdminReview(reviewId);
      setReviews((prev) => prev.filter((r) => r.id !== reviewId));
      setDashMessage('Review removed from the public website.');
    } catch (err) {
      setDashError(err instanceof Error ? err.message : 'Could not delete review.');
    } finally {
      setBusyReviewId(null);
    }
  };

  const handleAdminLogout = async () => {
    await api.adminLogout();
    setAdmin(null);
    setFaceToken('');
    setFacePreview('');
    setMatchPct(null);
    setBookings([]);
    setMembers([]);
    setReviews([]);
    setReceiptBooking(null);
    setFocusBookingId(null);
  };

  if (loading) {
    return (
      <div className="relative isolate min-h-screen flex items-center justify-center p-6">
        <Space3DScene />
        <div className="rounded-3xl border border-white/15 bg-[#051a36]/90 px-10 py-8 text-center text-white shadow-2xl backdrop-blur-md space-y-2 animate-fs-enter">
          <p className="font-display text-4xl font-extrabold italic uppercase text-academy-lime leading-none">
            Admin Portal
          </p>
          <p className="text-sm text-sky-200/85">Loading secure verification...</p>
        </div>
      </div>
    );
  }

  // --- Admin Login Gate (3D Biometric Face Scan + Email + Password) ---
  if (!admin) {
    const isSetup = status && !status.passwordConfigured;

    return (
      <div className="relative isolate min-h-screen p-4 sm:p-8 flex items-center justify-center overflow-x-clip">
        <Space3DScene />
        <div className="w-full max-w-xl space-y-4 animate-fs-enter">
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onExit();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-[#051a36]/85 px-4 py-2 text-xs font-bold text-white backdrop-blur-sm transition hover:border-academy-lime hover:text-academy-lime cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Academy Website
          </button>

          <Tilt3D maxTilt={3} glare={false} scale={1.006} className="rounded-3xl">
            <div className="relative overflow-hidden rounded-3xl border border-white/18 bg-gradient-to-br from-[#072244]/95 via-[#051a36]/95 to-[#030e1f]/98 shadow-[0_32px_90px_rgba(2,132,199,0.28)] backdrop-blur-md">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-academy-lime/80 to-transparent"
              />

              <div className="border-b border-white/10 bg-[#031024]/75 px-6 py-5 text-white flex items-center justify-between gap-4">
                <div>
                  <p className="font-display text-3xl sm:text-4xl font-extrabold italic uppercase text-academy-lime flex items-center gap-2 leading-none drop-shadow-[0_0_20px_rgba(216,255,62,0.3)]">
                    <ShieldCheck className="h-6 w-6 shrink-0" />
                    Featherstrike Admin
                  </p>
                  <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-sky-200/80 mt-1">
                    Authorized Command Access · 2-Step Verification
                  </p>
                </div>
              </div>

              <div className="p-6 sm:p-7 space-y-6">
                {/* Step Progress Bar */}
                <div className="flex items-center gap-3 text-xs font-mono">
                  <div className="flex-1 space-y-1.5">
                    <span
                      className={`block font-bold uppercase tracking-wider ${
                        !faceToken ? 'text-academy-lime' : 'text-emerald-300'
                      }`}
                    >
                      01. Live Face Scan
                    </span>
                    <div className="h-1 rounded-full bg-academy-lime" />
                  </div>
                  <div className="flex-1 space-y-1.5">
                    <span
                      className={`block font-bold uppercase tracking-wider ${
                        faceToken ? 'text-academy-lime' : 'text-sky-200/45'
                      }`}
                    >
                      02. Admin Credentials
                    </span>
                    <div
                      className={`h-1 rounded-full transition-colors ${
                        faceToken ? 'bg-academy-lime' : 'bg-white/15'
                      }`}
                    />
                  </div>
                </div>

                {!faceToken ? (
                  <div className="space-y-5">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h2 className="font-display text-3xl font-extrabold uppercase text-white leading-none">
                          Biometric Face Verification
                        </h2>
                        <p className="text-xs text-sky-100/75 mt-1 leading-relaxed">
                          Scan your face against the registered admin photo before unlocking your
                          email and password sign-in.
                        </p>
                      </div>
                      <img
                        src={status?.referencePhotoUrl || ACADEMY_CONFIG.assets.adminPhoto}
                        alt="Registered admin reference"
                        className="h-14 w-14 rounded-2xl object-cover border-2 border-academy-lime/65 shadow-[0_0_18px_rgba(216,255,62,0.2)] shrink-0"
                        title="Registered Admin Reference Photo"
                      />
                    </div>

                    <div className="relative mx-auto aspect-square max-w-[260px] overflow-hidden rounded-3xl border-2 border-academy-lime/60 bg-[#030f22] shadow-[0_0_40px_rgba(56,189,248,0.22)] flex items-center justify-center">
                      <video
                        ref={videoRef}
                        playsInline
                        muted
                        className={`h-full w-full object-cover scale-x-[-1] ${cameraActive ? 'block' : 'hidden'}`}
                      />
                      {!cameraActive && facePreview && (
                        <img
                          src={facePreview}
                          alt="Captured admin face"
                          className="h-full w-full object-cover"
                        />
                      )}
                      {!cameraActive && !facePreview && (
                        <div className="flex flex-col items-center gap-2.5 text-sky-200/80 px-4 text-center">
                          <ScanFace className="h-14 w-14 text-academy-lime drop-shadow-[0_0_16px_rgba(216,255,62,0.4)]" />
                          <p className="text-xs font-medium">Open camera to begin face scan</p>
                        </div>
                      )}
                      {cameraActive && (
                        <div className="pointer-events-none absolute inset-6 rounded-full border-2 border-dashed border-academy-lime/85 shadow-[0_0_24px_rgba(216,255,62,0.3)]" />
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      {!cameraActive ? (
                        <button
                          type="button"
                          onClick={startCamera}
                          disabled={scanning}
                          className="inline-flex items-center gap-2 rounded-xl bg-academy-lime px-5 py-3 text-sm font-extrabold uppercase tracking-wide text-academy-navy shadow-[0_8px_24px_rgba(216,255,62,0.22)] transition hover:bg-lime-300 disabled:opacity-60 cursor-pointer"
                        >
                          <Camera className="h-4 w-4" />
                          Open Live Camera
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleCaptureAndScan}
                          disabled={scanning}
                          className="inline-flex items-center gap-2 rounded-xl bg-academy-lime px-5 py-3 text-sm font-extrabold uppercase tracking-wide text-academy-navy shadow-[0_8px_24px_rgba(216,255,62,0.25)] transition hover:bg-lime-300 disabled:opacity-60 cursor-pointer"
                        >
                          <ScanFace className="h-4 w-4" />
                          {scanning ? 'Scanning face...' : 'Scan & Verify Face'}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={scanning}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-4 py-3 text-xs font-bold text-white transition hover:border-sky-300 hover:bg-white/10 cursor-pointer"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        Upload Admin Photo
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        capture="user"
                        onChange={handleUploadFace}
                        className="hidden"
                      />
                    </div>

                    <p className="text-[11px] text-center text-sky-200/65">
                      Browser-based visual verification checks your scan before unlocking Step 2
                      (server-verified email &amp; password).
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleCredentialsSubmit} className="space-y-4">
                    <div className="flex items-center gap-3 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-3 text-emerald-200">
                      <CheckCircle2 className="h-5 w-5 text-emerald-300 shrink-0" />
                      <div className="text-xs">
                        <p className="font-bold text-white">
                          Face scan verified ({matchPct ?? 100}% match)
                        </p>
                        <p className="text-emerald-200/85">
                          Enter your authorized admin email and password to unlock the command
                          console.
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <h2 className="font-display text-3xl font-extrabold uppercase text-white leading-none">
                        {isSetup ? 'Set Admin Password' : 'Admin Sign In'}
                      </h2>
                      {isSetup && (
                        <p className="text-xs text-sky-200/75 leading-relaxed">
                          First-time setup: choose a strong password (min 8 characters) to claim the
                          Admin Portal. You can also override this anytime with{' '}
                          <code className="font-mono text-academy-lime">ADMIN_PORTAL_PASSWORD</code>{' '}
                          in Render.
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="adm-email"
                        className="block text-xs font-semibold uppercase tracking-wider text-sky-200/85 mb-1.5"
                      >
                        Admin Email ID
                      </label>
                      <div className="relative">
                        <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-sky-300/70" />
                        <input
                          id="adm-email"
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder={status?.adminEmail || ACADEMY_CONFIG.adminPortalEmail}
                          className="w-full rounded-xl border border-white/15 bg-[#030f22]/90 pl-10 pr-3.5 py-3 text-sm text-white placeholder:text-sky-200/40 outline-none focus:border-academy-lime focus:ring-2 focus:ring-academy-lime/25"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="adm-pass"
                        className="block text-xs font-semibold uppercase tracking-wider text-sky-200/85 mb-1.5"
                      >
                        {isSetup ? 'Create Admin Password' : 'Admin Password'}
                      </label>
                      <div className="relative">
                        <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-sky-300/70" />
                        <input
                          id="adm-pass"
                          type={showPassword ? 'text' : 'password'}
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder={isSetup ? 'Min 8 characters' : 'Enter admin password'}
                          className="w-full rounded-xl border border-white/15 bg-[#030f22]/90 pl-10 pr-10 py-3 text-sm text-white placeholder:text-sky-200/40 outline-none focus:border-academy-lime focus:ring-2 focus:ring-academy-lime/25"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-3 top-3 text-sky-300/70 hover:text-academy-lime transition cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    {isSetup && (
                      <div>
                        <label
                          htmlFor="adm-pass2"
                          className="block text-xs font-semibold uppercase tracking-wider text-sky-200/85 mb-1.5"
                        >
                          Confirm Admin Password
                        </label>
                        <div className="relative">
                          <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-sky-300/70" />
                          <input
                            id="adm-pass2"
                            type={showPassword ? 'text' : 'password'}
                            required
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="Re-enter password"
                            className="w-full rounded-xl border border-white/15 bg-[#030f22]/90 pl-10 pr-3.5 py-3 text-sm text-white placeholder:text-sky-200/40 outline-none focus:border-academy-lime focus:ring-2 focus:ring-academy-lime/25"
                          />
                        </div>
                      </div>
                    )}

                    <div className="flex gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setFaceToken('');
                          setMatchPct(null);
                        }}
                        className="rounded-xl border border-white/20 bg-white/5 px-4 py-3 text-xs font-bold text-white hover:bg-white/10 cursor-pointer"
                      >
                        Rescan
                      </button>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="flex-1 rounded-xl bg-academy-lime px-5 py-3 text-sm font-extrabold uppercase tracking-wide text-academy-navy shadow-[0_8px_24px_rgba(216,255,62,0.22)] hover:bg-lime-300 disabled:opacity-60 cursor-pointer"
                      >
                        {submitting
                          ? 'Verifying...'
                          : isSetup
                          ? 'Save Password & Enter Portal'
                          : 'Unlock Admin Portal'}
                      </button>
                    </div>
                  </form>
                )}

                {authError && (
                  <div
                    className="flex items-start gap-2 rounded-xl border border-red-400/40 bg-red-500/15 px-3.5 py-2.5 text-sm text-red-200"
                    role="alert"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-300" />
                    <span>{authError}</span>
                  </div>
                )}
              </div>
            </div>
          </Tilt3D>
        </div>
      </div>
    );
  }

  // --- Authenticated Enterprise Admin Console ---
  const pendingCount = bookings.filter((b) => b.status === 'pending').length;

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'bookings', label: 'Bookings & Approvals', icon: Receipt, count: pendingCount },
    { id: 'schedule', label: 'Court Schedule', icon: CalendarDays },
    { id: 'members', label: 'Members', icon: Users, count: members.length },
    { id: 'payments', label: 'Payments & Receipts', icon: CreditCard },
    { id: 'reviews', label: 'Reviews', icon: Star, count: reviews.length },
  ];

  const activeNav = navItems.find((n) => n.id === tab) || navItems[0];

  const selectTab = (next: AdminTab) => {
    setTab(next);
    setMobileNavOpen(false);
    if (next !== 'bookings') setFocusBookingId(null);
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col bg-[#031126]/92 text-white backdrop-blur-xl">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-5 py-5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-academy-lime/40 bg-academy-lime/12 shadow-[0_0_18px_rgba(216,255,62,0.2)]">
            <ShieldCheck className="h-5 w-5 text-academy-lime" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-2xl font-extrabold italic uppercase leading-none text-academy-lime truncate">
              Featherstrike
            </p>
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-sky-200/75 mt-0.5 truncate">
              Command Console
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close sidebar"
          className="lg:hidden rounded-lg p-1 text-sky-200 hover:bg-white/10 cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectTab(item.id)}
              className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition cursor-pointer ${
                active
                  ? 'border border-academy-lime/40 bg-gradient-to-r from-academy-lime/18 to-sky-500/10 text-academy-lime shadow-[0_0_18px_rgba(216,255,62,0.12)]'
                  : 'border border-transparent text-sky-100/80 hover:border-white/10 hover:bg-white/6 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.count === 'number' && (
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    item.id === 'bookings' && item.count > 0
                      ? 'font-bold text-amber-300'
                      : active
                      ? 'text-academy-lime'
                      : 'text-sky-200/60'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-4 space-y-3 bg-[#020c1c]/60">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={ACADEMY_CONFIG.assets.adminPhoto}
            alt="Academy Admin"
            className="h-10 w-10 rounded-xl object-cover border border-academy-lime/55 shrink-0"
          />
          <div className="min-w-0">
            <p className="text-xs font-bold text-white truncate">Academy Admin</p>
            <p className="text-[11px] text-sky-200/70 truncate">{admin.email}</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onExit}
            className="rounded-xl border border-white/15 bg-white/8 px-2.5 py-2 text-xs font-bold text-white transition hover:border-sky-300 hover:bg-white/15 cursor-pointer whitespace-nowrap"
          >
            Website
          </button>
          <button
            type="button"
            onClick={handleAdminLogout}
            className="inline-flex items-center justify-center gap-1 rounded-xl border border-red-400/40 bg-red-500/15 px-2.5 py-2 text-xs font-bold text-red-200 transition hover:bg-red-500/25 cursor-pointer whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" />
            Log Out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="relative isolate min-h-screen flex overflow-x-clip">
      <Space3DScene />

      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen border-r border-white/12 z-20">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 max-w-[82vw] h-full shadow-2xl border-r border-white/15">
            {renderSidebarContent()}
          </div>
          <button
            type="button"
            aria-label="Close navigation backdrop"
            onClick={() => setMobileNavOpen(false)}
            className="flex-1 bg-[#020816]/75 backdrop-blur-xs"
          />
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-white/12 bg-[#041428]/88 px-4 sm:px-6 py-3.5 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open menu"
              className="lg:hidden rounded-xl border border-white/20 bg-white/5 p-2 text-white hover:bg-white/10 cursor-pointer shrink-0"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <span className="hidden sm:inline font-mono text-xs uppercase tracking-[0.18em] text-sky-300/75 whitespace-nowrap">
                Command Console
              </span>
              <span className="hidden sm:inline text-white/25">/</span>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold uppercase italic tracking-wide text-white leading-none truncate">
                {activeNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => loadPortalData(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-3.5 py-2 text-xs font-bold text-white transition hover:border-sky-300 hover:bg-white/10 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={onExit}
              className="rounded-xl bg-academy-lime px-3.5 py-2 text-xs font-extrabold uppercase tracking-wide text-academy-navy transition hover:bg-lime-300 cursor-pointer whitespace-nowrap"
            >
              View Website
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-5 animate-fs-enter">
          {dashMessage && (
            <div className="flex items-start justify-between gap-3 rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-3 text-xs text-emerald-100 backdrop-blur-sm">
              <span className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-300" />
                <span>{dashMessage}</span>
              </span>
              <button
                type="button"
                onClick={() => setDashMessage('')}
                className="text-emerald-200 hover:text-white cursor-pointer shrink-0"
                aria-label="Dismiss message"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {dashError && (
            <div className="flex items-start justify-between gap-3 rounded-2xl border border-red-400/40 bg-red-500/15 px-4 py-3 text-xs text-red-100 backdrop-blur-sm">
              <span className="flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-300" />
                <span>{dashError}</span>
              </span>
              <button
                type="button"
                onClick={() => setDashError('')}
                className="text-red-200 hover:text-white cursor-pointer shrink-0"
                aria-label="Dismiss error"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {tab === 'overview' && (
            <AdminOverview
              bookings={bookings}
              members={members}
              reviews={reviews}
              busyId={busyId}
              onQuickDecision={handleDecision}
              onNavigate={(next) => selectTab(next)}
            />
          )}

          {tab === 'bookings' && (
            <AdminBookingsTab
              bookings={bookings}
              busyId={busyId}
              bulkBusy={bulkBusy}
              notes={notes}
              focusBookingId={focusBookingId}
              onClearFocus={() => setFocusBookingId(null)}
              onNoteChange={(id, val) => setNotes((prev) => ({ ...prev, [id]: val }))}
              onDecision={handleDecision}
              onBulkDecision={handleBulkDecision}
              onViewReceipt={setReceiptBooking}
            />
          )}

          {tab === 'schedule' && (
            <AdminCourtGrid
              refreshKey={refreshTick}
              onSelectBooking={(bookingId) => {
                setFocusBookingId(bookingId);
                setTab('bookings');
              }}
            />
          )}

          {tab === 'members' && (
            <AdminMembersTab
              members={members}
              bookings={bookings}
              onViewReceipt={setReceiptBooking}
            />
          )}

          {tab === 'payments' && (
            <AdminPaymentsTab
              bookings={bookings}
              onViewReceipt={setReceiptBooking}
            />
          )}

          {tab === 'reviews' && (
            <AdminReviewsTab
              reviews={reviews}
              busyReviewId={busyReviewId}
              onDeleteReview={handleDeleteReview}
            />
          )}
        </main>
      </div>

      {receiptBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#020816]/80 p-4 backdrop-blur-sm overflow-y-auto">
          <div className="my-auto w-full max-w-xl">
            <ReceiptView
              booking={receiptBooking}
              onClose={() => setReceiptBooking(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
