import { useEffect, useRef, useState, FormEvent, ChangeEvent } from 'react';
import {
  ShieldCheck,
  Camera,
  CheckCircle2,
  XCircle,
  Clock,
  ArrowLeft,
  LogOut,
  Users,
  Receipt,
  AlertCircle,
  Lock,
  Mail,
  Upload,
  ScanFace,
  Phone,
  IndianRupee,
} from 'lucide-react';
import { api, ApiError, getAdminToken } from '../lib/api';
import { ACADEMY_CONFIG, formatTimestamp } from '../lib/constants';
import { analyzeFaceAgainstReference } from '../lib/faceScan';
import {
  AdminAuthStatus,
  AdminMemberSummary,
  AdminSessionProfile,
  BookingRecord,
} from '../lib/types';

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
  const [submitting, setSubmitting] = useState(false);

  // Dashboard state
  const [tab, setTab] = useState<'bookings' | 'members'>('bookings');
  const [filter, setFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [members, setMembers] = useState<AdminMemberSummary[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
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

  useEffect(() => {
    if (!admin) return;
    let active = true;

    const loadData = async () => {
      try {
        const [bRes, mRes] = await Promise.all([
          api.getAdminBookings(true),
          api.getAdminMembers(),
        ]);
        if (!active) return;
        setBookings(bRes.bookings);
        setMembers(mRes.members);
        setDashError('');
      } catch (err) {
        if (active) {
          setDashError(err instanceof Error ? err.message : 'Failed to load portal data.');
        }
      }
    };

    loadData();
    const timer = window.setInterval(loadData, 4000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [admin]);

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
      onBookingChanged?.();
    } catch (err) {
      setDashError(err instanceof Error ? err.message : 'Could not update booking.');
    } finally {
      setBusyId(null);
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
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-academy-navy">
        <div className="rounded-2xl bg-white/10 px-8 py-6 text-center text-white border border-white/15">
          <p className="font-display text-3xl font-extrabold italic uppercase text-academy-lime">
            Admin Portal
          </p>
          <p className="text-sm text-sky-200 mt-1">Loading secure verification...</p>
        </div>
      </div>
    );
  }

  // --- Admin Login Gate (Face Scan + Email + Password) ---
  if (!admin) {
    const isSetup = status && !status.passwordConfigured;

    return (
      <div className="min-h-screen bg-gradient-to-br from-[#031528] via-academy-navy to-[#093b6e] p-4 sm:p-8 flex items-center justify-center">
        <div className="w-full max-w-xl space-y-4">
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onExit();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Academy Website
          </button>

          <div className="overflow-hidden rounded-3xl border border-white/15 bg-white shadow-2xl">
            <div className="bg-[#041b33] px-6 py-5 text-white flex items-center justify-between gap-4">
              <div>
                <p className="font-display text-3xl font-extrabold italic uppercase text-academy-lime flex items-center gap-2 leading-none">
                  <ShieldCheck className="h-6 w-6" />
                  Featherstrike Admin Portal
                </p>
                <p className="text-xs text-sky-200 mt-1">
                  Authorized Admin Only · Face Verification + Admin Credentials
                </p>
              </div>
            </div>

            <div className="p-6 sm:p-7 space-y-6">
              {!faceToken ? (
                <div className="space-y-5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-3xl font-extrabold uppercase text-academy-navy leading-none">
                        Step 1: Live Face Scan
                      </h2>
                      <p className="text-xs text-academy-muted mt-1">
                        Scan your face to match against the registered admin photo before entering your email and password.
                      </p>
                    </div>
                    <img
                      src={status?.referencePhotoUrl || ACADEMY_CONFIG.assets.adminPhoto}
                      alt="Registered admin reference"
                      className="h-14 w-14 rounded-xl object-cover border-2 border-academy-blue shrink-0"
                      title="Registered Admin Reference Photo"
                    />
                  </div>

                  <div className="relative mx-auto aspect-square max-w-[260px] overflow-hidden rounded-2xl border-2 border-academy-blue bg-[#041b33] flex items-center justify-center">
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
                      <div className="flex flex-col items-center gap-2 text-sky-200/80 px-4 text-center">
                        <ScanFace className="h-12 w-12 text-academy-lime" />
                        <p className="text-xs font-medium">Open camera to begin face scan</p>
                      </div>
                    )}
                    {cameraActive && (
                      <div className="pointer-events-none absolute inset-6 rounded-full border-2 border-dashed border-academy-lime/80" />
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    {!cameraActive ? (
                      <button
                        type="button"
                        onClick={startCamera}
                        disabled={scanning}
                        className="inline-flex items-center gap-2 rounded-xl bg-academy-blue px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                      >
                        <Camera className="h-4 w-4" />
                        Open Live Camera
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleCaptureAndScan}
                        disabled={scanning}
                        className="inline-flex items-center gap-2 rounded-xl bg-academy-navy px-5 py-2.5 text-sm font-bold text-academy-lime hover:bg-[#0a3b6c] disabled:opacity-60 cursor-pointer"
                      >
                        <ScanFace className="h-4 w-4" />
                        {scanning ? 'Scanning face...' : 'Scan & Verify Face'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={scanning}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-white px-4 py-2.5 text-xs font-semibold text-academy-navy hover:bg-sky-50 cursor-pointer"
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

                  <p className="text-[11px] text-center text-academy-muted">
                    Browser-based visual verification checks your scan before unlocking Step 2 (server-verified email &amp; password).
                  </p>
                </div>
              ) : (
                <form onSubmit={handleCredentialsSubmit} className="space-y-4">
                  <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-900">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                    <div className="text-xs">
                      <p className="font-bold">Face scan verified ({matchPct ?? 100}% match)</p>
                      <p>Now enter your authorized admin email and password to unlock the dashboard.</p>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <h2 className="font-display text-3xl font-extrabold uppercase text-academy-navy leading-none">
                      {isSetup ? 'Step 2: Set Admin Password' : 'Step 2: Admin Sign In'}
                    </h2>
                    {isSetup && (
                      <p className="text-xs text-academy-muted">
                        First-time setup: choose a strong password (min 8 characters) to claim the Admin Portal. You can also override this anytime with <code className="font-mono">ADMIN_PORTAL_PASSWORD</code> in Render.
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="adm-email" className="block text-xs font-semibold uppercase tracking-wide text-academy-muted mb-1">
                      Admin Email ID
                    </label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-academy-muted" />
                      <input
                        id="adm-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder={status?.adminEmail || ACADEMY_CONFIG.adminPortalEmail}
                        className="w-full rounded-xl border border-sky-200 bg-white pl-10 pr-3.5 py-2.5 text-sm text-academy-navy outline-none focus:border-academy-blue focus:ring-2 focus:ring-academy-blue/20"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="adm-pass" className="block text-xs font-semibold uppercase tracking-wide text-academy-muted mb-1">
                      {isSetup ? 'Create Admin Password' : 'Admin Password'}
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-academy-muted" />
                      <input
                        id="adm-pass"
                        type="password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={isSetup ? 'Min 8 characters' : 'Enter admin password'}
                        className="w-full rounded-xl border border-sky-200 bg-white pl-10 pr-3.5 py-2.5 text-sm text-academy-navy outline-none focus:border-academy-blue focus:ring-2 focus:ring-academy-blue/20"
                      />
                    </div>
                  </div>

                  {isSetup && (
                    <div>
                      <label htmlFor="adm-pass2" className="block text-xs font-semibold uppercase tracking-wide text-academy-muted mb-1">
                        Confirm Admin Password
                      </label>
                      <div className="relative">
                        <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-academy-muted" />
                        <input
                          id="adm-pass2"
                          type="password"
                          required
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Re-enter password"
                          className="w-full rounded-xl border border-sky-200 bg-white pl-10 pr-3.5 py-2.5 text-sm text-academy-navy outline-none focus:border-academy-blue focus:ring-2 focus:ring-academy-blue/20"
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
                      className="rounded-xl border border-sky-200 bg-white px-4 py-3 text-xs font-semibold text-academy-navy hover:bg-sky-50 cursor-pointer"
                    >
                      Rescan
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex-1 rounded-xl bg-academy-navy px-5 py-3 text-sm font-bold text-academy-lime hover:bg-[#0a3b6c] disabled:opacity-60 cursor-pointer"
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
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800" role="alert">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                  <span>{authError}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // --- Authenticated Full Admin Portal Dashboard ---
  const pendingCount = bookings.filter((b) => b.status === 'pending').length;
  const approvedCount = bookings.filter((b) => b.status === 'approved').length;
  const rejectedCount = bookings.filter((b) => b.status === 'rejected').length;
  const approvedRevenue = bookings
    .filter((b) => b.status === 'approved')
    .reduce((sum, b) => sum + b.amount, 0);

  const visibleBookings =
    filter === 'all' ? bookings : bookings.filter((b) => b.status === filter);

  return (
    <div className="min-h-screen bg-[#eef6fc] flex flex-col">
      <header className="sticky top-0 z-30 bg-academy-navy text-white border-b border-white/10">
        <div className="mx-auto max-w-6xl px-4 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={ACADEMY_CONFIG.assets.adminPhoto}
              alt="Admin"
              className="h-10 w-10 rounded-xl object-cover border-2 border-academy-lime shrink-0"
            />
            <div className="min-w-0">
              <p className="font-display text-2xl font-extrabold italic uppercase text-academy-lime leading-none">
                Admin Portal
              </p>
              <p className="text-xs text-sky-200 truncate">{admin.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onExit}
              className="rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer whitespace-nowrap"
            >
              View Website
            </button>
            <button
              type="button"
              onClick={handleAdminLogout}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-500/20 border border-red-400/40 px-3 py-1.5 text-xs font-semibold text-red-100 hover:bg-red-500/30 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              Log Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 py-8 space-y-6 flex-1">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">Pending</p>
            <p className="font-display text-4xl font-extrabold text-amber-700 tabular-nums mt-1">{pendingCount}</p>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Approved</p>
            <p className="font-display text-4xl font-extrabold text-emerald-700 tabular-nums mt-1">{approvedCount}</p>
          </div>
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-red-800">Rejected</p>
            <p className="font-display text-4xl font-extrabold text-red-700 tabular-nums mt-1">{rejectedCount}</p>
          </div>
          <div className="rounded-2xl border border-sky-200 bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-academy-muted">Members</p>
            <p className="font-display text-4xl font-extrabold text-academy-navy tabular-nums mt-1">{members.length}</p>
          </div>
          <div className="rounded-2xl border border-academy-navy/15 bg-academy-navy text-white p-4 col-span-2 sm:col-span-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-sky-200 flex items-center gap-1">
              <IndianRupee className="h-3.5 w-3.5" />
              Approved Revenue
            </p>
            <p className="font-display text-4xl font-extrabold text-academy-lime tabular-nums mt-1">
              ₹{approvedRevenue}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-200 pb-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTab('bookings')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold cursor-pointer transition ${
                tab === 'bookings'
                  ? 'bg-academy-navy text-academy-lime'
                  : 'bg-white text-academy-navy border border-sky-200 hover:bg-sky-50'
              }`}
            >
              <Receipt className="h-4 w-4" />
              Bookings &amp; Approvals ({bookings.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('members')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold cursor-pointer transition ${
                tab === 'members'
                  ? 'bg-academy-navy text-academy-lime'
                  : 'bg-white text-academy-navy border border-sky-200 hover:bg-sky-50'
              }`}
            >
              <Users className="h-4 w-4" />
              Registered Members ({members.length})
            </button>
          </div>

          {tab === 'bookings' && (
            <div className="flex flex-wrap gap-1.5">
              {(['pending', 'approved', 'rejected', 'all'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold capitalize cursor-pointer transition ${
                    filter === f
                      ? 'bg-academy-blue text-white'
                      : 'bg-white text-academy-muted border border-sky-200 hover:text-academy-navy'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          )}
        </div>

        {dashMessage && (
          <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>{dashMessage}</span>
          </div>
        )}

        {dashError && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
            <span>{dashError}</span>
          </div>
        )}

        {tab === 'bookings' ? (
          visibleBookings.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-sky-300 bg-white p-12 text-center text-sm text-academy-muted">
              No {filter === 'all' ? '' : filter} bookings found.
            </div>
          ) : (
            <div className="space-y-4">
              {visibleBookings.map((b) => (
                <div
                  key={b.id}
                  className="rounded-2xl border border-sky-200 bg-white p-5 sm:p-6 shadow-sm space-y-4"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="flex items-start gap-4 min-w-0">
                      {b.userPhotoDataUrl && (
                        <img
                          src={b.userPhotoDataUrl}
                          alt={b.userName}
                          className="h-20 w-20 shrink-0 rounded-xl object-cover border-2 border-academy-navy/15"
                        />
                      )}
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-2xl sm:text-3xl font-extrabold uppercase text-academy-navy leading-none">
                            {b.title}
                          </h3>
                          <span className="rounded-md bg-sky-100 px-2 py-0.5 text-[11px] font-bold uppercase text-academy-navy">
                            {b.type}
                          </span>
                          {b.status === 'pending' && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                              <Clock className="h-3 w-3" />
                              Pending Approval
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

                        <p className="text-sm font-medium text-academy-navy">{b.summary}</p>

                        <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2 text-xs text-academy-muted pt-1">
                          <p>
                            <strong className="text-academy-navy">Member:</strong> {b.userName}{' '}
                            <span className="font-mono text-academy-blue">({b.memberId})</span>
                          </p>
                          <p>
                            <strong className="text-academy-navy">Email:</strong> {b.userEmail}
                          </p>
                          <p>
                            <strong className="text-academy-navy">Mobile:</strong> +91 {b.userPhone}
                          </p>
                          <p>
                            <strong className="text-academy-navy">Payment:</strong>{' '}
                            <span className="font-mono text-academy-navy font-semibold">
                              {b.paymentMethod === 'UPI' ? `UPI · UTR ${b.utr}` : 'Cash on arrival'}
                            </span>
                          </p>
                          {b.associationId && (
                            <p>
                              <strong className="text-academy-navy">Association ID:</strong>{' '}
                              <span className="font-mono">{b.associationId}</span>
                            </p>
                          )}
                          {b.level && (
                            <p>
                              <strong className="text-academy-navy">Level Played:</strong> {b.level}
                            </p>
                          )}
                          <p>
                            <strong className="text-academy-navy">Submitted:</strong>{' '}
                            {formatTimestamp(b.createdAt)}
                          </p>
                          <p>
                            <strong className="text-academy-navy">Booking Ref:</strong>{' '}
                            <span className="font-mono">{b.id}</span>
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="text-left lg:text-right shrink-0">
                      <p className="text-[11px] uppercase tracking-wide font-semibold text-academy-muted">
                        Amount Paid
                      </p>
                      <p className="font-display text-4xl font-extrabold italic text-academy-blue tabular-nums leading-none">
                        ₹{b.amount}
                      </p>
                      {b.discountPercent > 0 && (
                        <p className="text-xs text-emerald-700 font-medium mt-1">
                          {b.discountLabel} ({b.discountPercent}% off ₹{b.baseAmount})
                        </p>
                      )}
                    </div>
                  </div>

                  {b.status === 'pending' && (
                    <div className="flex flex-col sm:flex-row gap-2.5 border-t border-sky-100 pt-4">
                      <input
                        type="text"
                        placeholder="Optional welcome message (if approving) or rejection reason..."
                        value={notes[b.id] || ''}
                        onChange={(e) =>
                          setNotes((prev) => ({ ...prev, [b.id]: e.target.value }))
                        }
                        className="flex-1 rounded-xl border border-sky-200 bg-white px-3.5 py-2.5 text-xs text-academy-navy outline-none focus:border-academy-blue"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={busyId === b.id}
                          onClick={() => handleDecision(b, 'reject')}
                          className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          disabled={busyId === b.id}
                          onClick={() => handleDecision(b, 'approve')}
                          className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          {busyId === b.id ? 'Updating...' : 'Approve & Welcome Member'}
                        </button>
                      </div>
                    </div>
                  )}

                  {b.status !== 'pending' && b.adminNote && (
                    <p className="text-xs text-academy-muted border-t border-sky-100 pt-3">
                      <strong className="text-academy-navy">Admin note:</strong> {b.adminNote} ·{' '}
                      {b.approvedBy} ({formatTimestamp(b.approvedAt)})
                    </p>
                  )}
                </div>
              ))}
            </div>
          )
        ) : members.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-sky-300 bg-white p-12 text-center text-sm text-academy-muted">
            No registered members yet.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {members.map((m) => (
              <div
                key={m.userId}
                className="rounded-2xl border border-sky-200 bg-white p-5 shadow-sm flex items-start gap-3.5"
              >
                <img
                  src={m.photoDataUrl}
                  alt={m.name}
                  className="h-16 w-16 shrink-0 rounded-xl object-cover border border-academy-navy/15"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-mono text-[11px] font-semibold text-academy-blue">{m.memberId}</p>
                  <h3 className="font-display text-2xl font-bold uppercase text-academy-navy leading-none truncate">
                    {m.name}
                  </h3>
                  <p className="text-xs text-academy-muted truncate">{m.email}</p>
                  <p className="text-xs font-mono text-academy-navy flex items-center gap-1">
                    <Phone className="h-3 w-3 text-academy-blue" />
                    +91 {m.phone}
                  </p>
                  <p className="text-[11px] text-academy-muted pt-1">
                    {m.bookingCount} booking{m.bookingCount === 1 ? '' : 's'} · Joined{' '}
                    {formatTimestamp(m.createdAt)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
