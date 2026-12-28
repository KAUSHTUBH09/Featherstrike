import { useEffect, useState, FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Eye,
  EyeOff,
  Gamepad2,
  IdCard,
  KeyRound,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { api } from '../lib/api';
import { ACADEMY_CONFIG } from '../lib/constants';
import { UserProfile } from '../lib/types';
import { CameraCapture } from './CameraCapture';
import { AcademyIdCard } from './AcademyIdCard';
import { Tilt3D } from './Tilt3D';
import { FootballGoalGame } from './FootballGoalGame';
import { unlockWelcomeAudio } from '../lib/welcomeVoice';
import coachingHero from '../assets/images/personal_coaching_hero_1798392768643.jpg';
import arenaHero from '../assets/images/academy_elite_arena_1798392766848.jpg';

interface AuthGateProps {
  onAuthenticated: (profile: UserProfile, isSignup?: boolean) => void;
  onOpenAdminPortal?: () => void;
}

type AuthMode = 'signup' | 'login' | 'forgot';

const AUTH_HIGHLIGHTS = [
  {
    id: 'courts',
    title: 'Six Synthetic Pro Courts',
    caption: 'Reserve courts in real time with automatic weekend and holiday discounts.',
    image: ACADEMY_CONFIG.assets.hero,
    alt: 'Featherstrike indoor badminton courts',
  },
  {
    id: 'coaching',
    title: 'International Coaching Staff',
    caption: 'Personal 1-on-1 training and structured batches from beginner to professional.',
    image: coachingHero,
    alt: 'One-on-one badminton coaching session inside the arena',
  },
  {
    id: 'heritage',
    title: 'Champions Since 2007',
    caption: 'Daily 5 AM sessions, verified member IDs, and transparent payment receipts.',
    image: arenaHero,
    alt: 'Featherstrike championship hall illuminated for early morning practice',
  },
];

export function AuthGate({ onAuthenticated, onOpenAdminPortal }: AuthGateProps) {
  // Interactive penalty kick game stage opens first; scoring unlocks Sign In or Sign Up
  const [stage, setStage] = useState<'game' | 'form'>('game');
  const [mode, setMode] = useState<AuthMode>('signup');
  const [step, setStep] = useState<1 | 2>(1);
  const [scoredBanner, setScoredBanner] = useState<string>('');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [photoDataUrl, setPhotoDataUrl] = useState('');

  // Forgot Password state
  const [emailResetEnabled, setEmailResetEnabled] = useState<boolean | null>(null);
  const [resetStep, setResetStep] = useState<'request' | 'code'>('request');
  const [resetCode, setResetCode] = useState('');
  const [resetMemberId, setResetMemberId] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetSuccess, setResetSuccess] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdPreview, setCreatedPreview] = useState<UserProfile | null>(null);

  const [slideIndex, setSlideIndex] = useState(0);

  useEffect(() => {
    const reduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;
    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % AUTH_HIGHLIGHTS.length);
    }, 5200);
    return () => window.clearInterval(timer);
  }, []);

  const openForgotPassword = () => {
    setMode('forgot');
    setResetStep('request');
    setResetCode('');
    setResetMemberId('');
    setNewPassword('');
    setConfirmPassword('');
    setResetSuccess('');
    setError('');
    setEmailResetEnabled(null);

    api
      .getResetStatus()
      .then((res) => setEmailResetEnabled(res.emailResetEnabled))
      .catch(() => setEmailResetEnabled(false));
  };

  const handleEnterFromGame = (targetMode: 'login' | 'signup', scored: boolean) => {
    setMode(targetMode);
    setStep(1);
    setError('');
    setResetSuccess('');
    setScoredBanner(
      scored
        ? targetMode === 'signup'
          ? 'GOAL! Sign Up unlocked — claim your Featherstrike ID.'
          : 'GOAL! Sign In unlocked — welcome back to the arena.'
        : ''
    );
    setStage('form');
  };

  const handleContinueToPhoto = (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.replace(/\D/g, '');

    if (cleanName.length < 2) {
      setError('Enter your full name (at least 2 characters).');
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail)) {
      setError('Enter a valid email address.');
      return;
    }
    if (!/^\d{10}$/.test(cleanPhone)) {
      setError('Enter a valid 10-digit mobile number.');
      return;
    }
    if (password.length < 6) {
      setError('Create a password with at least 6 characters so you can sign back in.');
      return;
    }

    setStep(2);
  };

  const handleCreateAccount = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (!photoDataUrl) {
      setError('Capture your live photo (or upload a portrait) to generate your Academy ID.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.register({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.replace(/\D/g, ''),
        password,
        photoDataUrl,
      });
      setCreatedPreview(res.profile);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not create your account. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setResetSuccess('');

    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail)) {
      setError('Enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }

    unlockWelcomeAudio();
    setSubmitting(true);
    try {
      const res = await api.login({ email: cleanEmail, password });
      onAuthenticated(res.profile, false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in. Please check your details.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendResetCode = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setResetSuccess('');

    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail)) {
      setError('Enter your registered email address.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.requestPasswordReset(cleanEmail);
      setResetSuccess(res.message);
      setResetStep('code');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Could not request a reset code right now.';
      if (message.toLowerCase().includes('not configured')) {
        setEmailResetEnabled(false);
      }
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCodeReset = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setResetSuccess('');

    const cleanCode = resetCode.replace(/\D/g, '');
    if (!/^\d{6}$/.test(cleanCode)) {
      setError('Enter the 6-digit code sent to your email.');
      return;
    }
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.resetPasswordWithCode({
        email: email.trim().toLowerCase(),
        code: cleanCode,
        newPassword,
      });
      setPassword('');
      setResetSuccess(res.message);
      setMode('login');
      setScoredBanner('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleIdentityReset = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setResetSuccess('');

    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.replace(/\D/g, '');
    const cleanMemberId = resetMemberId.trim().toUpperCase();

    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail)) {
      setError('Enter your registered email address.');
      return;
    }
    if (!/^\d{10}$/.test(cleanPhone)) {
      setError('Enter your registered 10-digit mobile number.');
      return;
    }
    if (!/^FS-[A-Z0-9]{6}$/.test(cleanMemberId)) {
      setError('Enter your Academy Member ID in the format FS-XXXXXX.');
      return;
    }
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.resetPasswordWithIdentity({
        email: cleanEmail,
        phone: cleanPhone,
        memberId: cleanMemberId,
        newPassword,
      });
      setPassword('');
      setResetSuccess(res.message);
      setMode('login');
      setScoredBanner('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Verification failed. Check your account details.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (createdPreview) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 sm:p-6">
        <div className="relative w-full max-w-xl overflow-hidden rounded-3xl border border-academy-lime/35 bg-[#051a36]/92 p-6 sm:p-9 shadow-[0_30px_90px_rgba(2,132,199,0.28)] backdrop-blur-md space-y-6 animate-fs-enter">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-academy-lime/80 to-transparent"
          />

          <div className="text-center space-y-2">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-400/40 bg-emerald-500/15 text-emerald-300">
              <BadgeCheck className="h-7 w-7" />
            </div>
            <h1 className="font-display text-4xl sm:text-5xl font-extrabold italic uppercase text-white leading-none">
              Your Academy ID Is Ready
            </h1>
            <p className="text-sm text-sky-100/80 max-w-md mx-auto">
              Save your Member ID (<span className="font-mono font-bold text-academy-lime">{createdPreview.memberId}</span>) — you can use it for check-in and account recovery.
            </p>
          </div>

          <div className="flex justify-center py-2 perspective-1400">
            <Tilt3D maxTilt={10} scale={1.03} className="rounded-2xl">
              <AcademyIdCard profile={createdPreview} />
            </Tilt3D>
          </div>

          <button
            type="button"
            onClick={() => {
              unlockWelcomeAudio();
              onAuthenticated(createdPreview, true);
            }}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-academy-lime px-6 py-3.5 text-sm font-extrabold uppercase tracking-wide text-academy-navy shadow-[0_10px_28px_rgba(216,255,62,0.28)] transition hover:bg-lime-300 cursor-pointer"
          >
            Enter Featherstrike Academy
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  if (stage === 'game') {
    return (
      <FootballGoalGame
        onScoreUnlock={(target) => handleEnterFromGame(target, true)}
        onSkipToForm={(target) => handleEnterFromGame(target, false)}
        onOpenAdminPortal={onOpenAdminPortal}
      />
    );
  }

  const activeSlide = AUTH_HIGHLIGHTS[slideIndex];

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-8 sm:px-6 lg:px-10">
      <div className="mx-auto w-full max-w-6xl grid gap-8 lg:grid-cols-12 items-center">
        {/* Left Highlight Column */}
        <div className="hidden lg:flex lg:col-span-5 flex-col justify-between gap-6 animate-fs-enter">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-display text-4xl font-extrabold italic uppercase tracking-wide text-academy-lime leading-none drop-shadow-[0_0_22px_rgba(216,255,62,0.3)]">
                  Featherstrike
                </p>
                <p className="mt-1 font-mono text-xs font-semibold uppercase tracking-[0.22em] text-sky-200/85">
                  Badminton Academy · Est. 2007
                </p>
              </div>
            </div>

            <h1 className="font-display text-5xl xl:text-6xl font-extrabold italic uppercase leading-[0.9] text-white drop-shadow-[0_6px_26px_rgba(2,132,199,0.3)] text-balance">
              {mode === 'forgot' ? (
                <>
                  Back on <span className="text-academy-lime">court</span> fast.
                </>
              ) : (
                <>
                  Train hard.
                  <br />
                  <span className="text-academy-lime">Smash harder.</span>
                </>
              )}
            </h1>

            <p className="text-sm text-sky-100/85 max-w-md leading-relaxed">
              {mode === 'forgot'
                ? 'Reset your password securely in seconds so you never miss your 5 AM session or court reservation.'
                : 'Sign in or create your verified athlete ID to reserve indoor courts, schedule coaching, and download official receipts.'}
            </p>
          </div>

          <div className="relative py-2 pr-3 perspective-1400">
            <Tilt3D maxTilt={6} scale={1.015} className="rounded-3xl">
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-3xl border border-white/20 bg-gradient-to-br from-[#07264a] to-[#030e1f] shadow-[0_26px_70px_rgba(2,132,199,0.28)]">
                {AUTH_HIGHLIGHTS.map((slide, idx) => (
                  <img
                    key={slide.id}
                    src={slide.image}
                    alt={slide.alt}
                    referrerPolicy="no-referrer"
                    className={`absolute inset-0 h-full w-full object-cover transition-all duration-700 ease-out ${
                      idx === slideIndex
                        ? 'opacity-100 scale-100'
                        : 'opacity-0 scale-105 pointer-events-none'
                    }`}
                  />
                ))}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#020a17]/95 via-[#031226]/40 to-transparent" />
                <div className="absolute bottom-0 inset-x-0 p-5 space-y-1">
                  <h2 className="font-display text-2xl font-extrabold uppercase leading-none text-white">
                    {activeSlide.title}
                  </h2>
                  <p className="text-xs text-sky-100/85 leading-snug">{activeSlide.caption}</p>
                </div>
              </div>
            </Tilt3D>
          </div>

          <button
            type="button"
            onClick={() => setStage('game')}
            className="self-start inline-flex items-center gap-2 rounded-xl border border-white/20 bg-[#051a36]/80 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-sky-100 transition hover:border-academy-lime hover:text-academy-lime cursor-pointer"
          >
            <Gamepad2 className="h-4 w-4 text-academy-lime" />
            Play Penalty Kick Game Again
          </button>
        </div>

        {/* Right 3D Dark-Glass Auth Vault */}
        <div className="lg:col-span-7 w-full max-w-lg mx-auto perspective-1400 animate-fs-enter">
          <div className="relative overflow-hidden rounded-3xl border border-white/18 bg-gradient-to-br from-[#072244]/95 via-[#051a36]/95 to-[#030e1f]/98 p-6 sm:p-8 shadow-[0_32px_90px_rgba(2,132,199,0.28)] backdrop-blur-md space-y-5">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-academy-lime/80 to-transparent"
            />

            {/* Top Utility Row */}
            <div className="flex items-center justify-between gap-3">
              <div className="lg:hidden">
                <p className="font-display text-3xl font-extrabold italic uppercase text-academy-lime leading-none">
                  Featherstrike
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStage('game')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-100 transition hover:border-academy-lime hover:text-academy-lime cursor-pointer lg:ml-auto whitespace-nowrap"
              >
                <Gamepad2 className="h-3.5 w-3.5 text-academy-lime" />
                Penalty Game
              </button>
            </div>

            {scoredBanner && mode !== 'forgot' && (
              <div className="flex items-center gap-2 rounded-xl border border-academy-lime/40 bg-academy-lime/12 px-3.5 py-2.5 text-xs font-bold text-academy-lime">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{scoredBanner}</span>
              </div>
            )}

            {/* Mode Switcher */}
            {mode !== 'forgot' && (
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/12 bg-[#030f22] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setStep(1);
                    setError('');
                    setResetSuccess('');
                  }}
                  className={`rounded-lg py-2.5 text-sm font-extrabold uppercase tracking-wide transition cursor-pointer whitespace-nowrap ${
                    mode === 'signup'
                      ? 'bg-academy-lime text-academy-navy shadow-[0_0_18px_rgba(216,255,62,0.25)]'
                      : 'text-sky-200/80 hover:text-white'
                  }`}
                >
                  Sign Up
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError('');
                  }}
                  className={`rounded-lg py-2.5 text-sm font-extrabold uppercase tracking-wide transition cursor-pointer whitespace-nowrap ${
                    mode === 'login'
                      ? 'bg-sky-400 text-academy-navy shadow-[0_0_18px_rgba(56,189,248,0.25)]'
                      : 'text-sky-200/80 hover:text-white'
                  }`}
                >
                  Sign In
                </button>
              </div>
            )}

            {mode === 'signup' && (
              <div className="flex items-center gap-3 text-xs font-mono">
                <div className="flex-1 space-y-1.5">
                  <span
                    className={`block font-bold uppercase tracking-wider ${
                      step === 1 ? 'text-academy-lime' : 'text-emerald-300'
                    }`}
                  >
                    01. Member Details
                  </span>
                  <div className="h-1 rounded-full bg-academy-lime" />
                </div>
                <div className="flex-1 space-y-1.5">
                  <span
                    className={`block font-bold uppercase tracking-wider ${
                      step === 2 ? 'text-academy-lime' : 'text-sky-200/50'
                    }`}
                  >
                    02. Live Photo ID
                  </span>
                  <div
                    className={`h-1 rounded-full transition-colors ${
                      step === 2 ? 'bg-academy-lime' : 'bg-white/15'
                    }`}
                  />
                </div>
              </div>
            )}

            {/* SIGN UP STEP 1 */}
            {mode === 'signup' && step === 1 && (
              <form onSubmit={handleContinueToPhoto} className="space-y-4">
                <div className="space-y-1">
                  <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-white leading-none">
                    Create Athlete Account
                  </h2>
                  <p className="text-sm text-sky-100/75">
                    Enter your details, then continue to capture your live Academy ID photo.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="su-name"
                    className="block text-xs font-semibold uppercase tracking-wider text-sky-200/85 mb-1.5"
                  >
                    Full name
                  </label>
                  <div className="relative">
                    <UserIcon className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-sky-300/70" />
                    <input
                      id="su-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Enter your full name"
                      className="w-full rounded-xl border border-white/15 bg-[#030f22]/90 pl-10 pr-3.5 py-3 text-sm text-white placeholder:text-sky-200/40 outline-none transition focus:border-academy-lime focus:ring-2 focus:ring-academy-lime/25"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="su-email"
                    className="block text-xs font-semibold uppercase tracking-wider text-sky-200/85 mb-1.5"
                  >
                    Valid email ID
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-sky-300/70" />
                    <input
                      id="su-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-xl border border-white/15 bg-[#030f22]/90 pl-10 pr-3.5 py-3 text-sm text-white placeholder:text-sky-200/40 outline-none transition focus:border-academy-lime focus:ring-2 focus:ring-academy-lime/25"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="su-phone"
                      className="block text-xs font-semibold uppercase tracking-wider text-sky-200/85 mb-1.5"
                    >
                      Mobile (10 digits)
                    </label>
                    <div className="relative">
                      <Phone className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-sky-300/70" />
                      <input
                        id="su-phone"
                        type="tel"
                        required
                        maxLength={10}
                        inputMode="numeric"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                        placeholder="9876543210"
                        className="w-full rounded-xl border border-white/15 bg-[#030f22]/90 pl-10 pr-3.5 py-3 text-sm font-mono tabular-nums text-white placeholder:text-sky-200/40 outline-none transition focus:border-academy-lime focus:ring-2 focus:ring-academy-lime/25"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="su-pass"
                      className="block text-xs font-semibold uppercase tracking-wider text-sky-200/85 mb-1.5"
                    >
                      Create password
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-sky-300/70" />
                      <input
                        id="su-pass"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Min 6 characters"
                        className="w-full rounded-xl border border-white/15 bg-[#030f22]/90 pl-10 pr-10 py-3 text-sm text-white placeholder:text-sky-200/40 outline-none transition focus:border-academy-lime focus:ring-2 focus:ring-academy-lime/25"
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
                </div>

                {error && (
                  <div
                    className="flex items-start gap-2 rounded-xl border border-red-400/40 bg-red-500/15 px-3.5 py-2.5 text-sm text-red-200"
                    role="alert"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-300" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-academy-lime px-6 py-3.5 text-sm font-extrabold uppercase tracking-wide text-academy-navy shadow-[0_10px_28px_rgba(216,255,62,0.22)] transition hover:bg-lime-300 cursor-pointer"
                >
                  Continue to Live Photo
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}

            {/* SIGN UP STEP 2 */}
            {mode === 'signup' && step === 2 && (
              <form onSubmit={handleCreateAccount} className="space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-white leading-none">
                      Live Photo ID
                    </h2>
                    <p className="text-sm text-sky-100/75">
                      Creating ID for <span className="font-semibold text-white">{name}</span> ({email})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setStep(1);
                      setError('');
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/20 bg-white/5 px-3 py-1.5 text-xs font-semibold text-sky-100 transition hover:border-academy-lime/60 hover:text-white cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Edit
                  </button>
                </div>

                <div className="rounded-2xl border border-white/12 bg-[#030f22]/75 p-4">
                  <CameraCapture value={photoDataUrl} onChange={setPhotoDataUrl} theme="dark" />
                </div>

                {error && (
                  <div
                    className="flex items-start gap-2 rounded-xl border border-red-400/40 bg-red-500/15 px-3.5 py-2.5 text-sm text-red-200"
                    role="alert"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-300" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-academy-lime px-6 py-3.5 text-sm font-extrabold uppercase tracking-wide text-academy-navy shadow-[0_10px_28px_rgba(216,255,62,0.22)] transition hover:bg-lime-300 disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Generating Academy ID...' : 'Generate My Featherstrike ID'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}

            {/* SIGN IN */}
            {mode === 'login' && (
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-1">
                  <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-white leading-none">
                    Welcome Back
                  </h2>
                  <p className="text-sm text-sky-100/75">
                    Sign in with your registered email ID and password.
                  </p>
                </div>

                {resetSuccess && (
                  <div className="flex items-start gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2.5 text-sm text-emerald-200">
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-300" />
                    <span>{resetSuccess}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="li-email"
                    className="block text-xs font-semibold uppercase tracking-wider text-sky-200/85 mb-1.5"
                  >
                    Registered email ID
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-sky-300/70" />
                    <input
                      id="li-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-xl border border-white/15 bg-[#030f22]/90 pl-10 pr-3.5 py-3 text-sm text-white placeholder:text-sky-200/40 outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-400/25"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="li-pass"
                      className="block text-xs font-semibold uppercase tracking-wider text-sky-200/85"
                    >
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={openForgotPassword}
                      className="text-xs font-bold text-academy-lime hover:text-lime-300 underline-offset-4 hover:underline transition cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-sky-300/70" />
                    <input
                      id="li-pass"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-xl border border-white/15 bg-[#030f22]/90 pl-10 pr-10 py-3 text-sm text-white placeholder:text-sky-200/40 outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-400/25"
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

                {error && (
                  <div
                    className="flex items-start gap-2 rounded-xl border border-red-400/40 bg-red-500/15 px-3.5 py-2.5 text-sm text-red-200"
                    role="alert"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-300" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-sky-400 px-6 py-3.5 text-sm font-extrabold uppercase tracking-wide text-academy-navy shadow-[0_10px_28px_rgba(56,189,248,0.22)] transition hover:bg-sky-300 disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Signing in...' : 'Sign In'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}

            {/* FORGOT PASSWORD */}
            {mode === 'forgot' && (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider text-academy-lime">
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>Account Recovery</span>
                    </div>
                    <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-white leading-none">
                      Reset Password
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError('');
                      setResetSuccess('');
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/20 bg-white/5 px-3 py-1.5 text-xs font-semibold text-sky-100 transition hover:border-sky-300 hover:text-white cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back
                  </button>
                </div>

                {emailResetEnabled === null && (
                  <p className="text-sm text-sky-200/75 py-4 text-center">
                    Checking recovery options...
                  </p>
                )}

                {/* Primary SMTP Email OTP Flow */}
                {emailResetEnabled === true && resetStep === 'request' && (
                  <form onSubmit={handleSendResetCode} className="space-y-4">
                    <p className="text-sm text-sky-100/80">
                      Enter your registered email ID and we will send a 6-digit verification code to
                      reset your password.
                    </p>
                    <div>
                      <label
                        htmlFor="fp-email"
                        className="block text-xs font-semibold uppercase tracking-wider text-sky-200/85 mb-1.5"
                      >
                        Registered email ID
                      </label>
                      <div className="relative">
                        <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-sky-300/70" />
                        <input
                          id="fp-email"
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full rounded-xl border border-white/15 bg-[#030f22]/90 pl-10 pr-3.5 py-3 text-sm text-white placeholder:text-sky-200/40 outline-none transition focus:border-academy-lime focus:ring-2 focus:ring-academy-lime/25"
                        />
                      </div>
                    </div>

                    {error && (
                      <div className="flex items-start gap-2 rounded-xl border border-red-400/40 bg-red-500/15 px-3.5 py-2.5 text-sm text-red-200" role="alert">
                        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-300" />
                        <span>{error}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-academy-lime px-6 py-3.5 text-sm font-extrabold uppercase tracking-wide text-academy-navy transition hover:bg-lime-300 disabled:opacity-60 cursor-pointer"
                    >
                      {submitting ? 'Sending code...' : 'Send 6-Digit Reset Code'}
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </form>
                )}

                {emailResetEnabled === true && resetStep === 'code' && (
                  <form onSubmit={handleConfirmCodeReset} className="space-y-4">
                    {resetSuccess && (
                      <div className="flex items-start gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2.5 text-xs text-emerald-200">
                        <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-300" />
                        <span>{resetSuccess}</span>
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="fp-code"
                        className="block text-xs font-semibold uppercase tracking-wider text-sky-200/85 mb-1.5"
                      >
                        6-digit email code
                      </label>
                      <input
                        id="fp-code"
                        type="text"
                        required
                        maxLength={6}
                        inputMode="numeric"
                        value={resetCode}
                        onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="000000"
                        className="w-full rounded-xl border border-white/15 bg-[#030f22]/90 px-4 py-3 text-center text-lg font-mono font-bold tracking-[0.45em] text-academy-lime placeholder:text-sky-200/30 outline-none transition focus:border-academy-lime focus:ring-2 focus:ring-academy-lime/25"
                      />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="fp-new-pass"
                          className="block text-xs font-semibold uppercase tracking-wider text-sky-200/85 mb-1.5"
                        >
                          New password
                        </label>
                        <input
                          id="fp-new-pass"
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Min 6 chars"
                          className="w-full rounded-xl border border-white/15 bg-[#030f22]/90 px-3.5 py-3 text-sm text-white placeholder:text-sky-200/40 outline-none transition focus:border-academy-lime focus:ring-2 focus:ring-academy-lime/25"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="fp-conf-pass"
                          className="block text-xs font-semibold uppercase tracking-wider text-sky-200/85 mb-1.5"
                        >
                          Confirm password
                        </label>
                        <input
                          id="fp-conf-pass"
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Re-enter password"
                          className="w-full rounded-xl border border-white/15 bg-[#030f22]/90 px-3.5 py-3 text-sm text-white placeholder:text-sky-200/40 outline-none transition focus:border-academy-lime focus:ring-2 focus:ring-academy-lime/25"
                        />
                      </div>
                    </div>

                    {error && (
                      <div className="flex items-start gap-2 rounded-xl border border-red-400/40 bg-red-500/15 px-3.5 py-2.5 text-sm text-red-200" role="alert">
                        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-300" />
                        <span>{error}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-academy-lime px-6 py-3.5 text-sm font-extrabold uppercase tracking-wide text-academy-navy transition hover:bg-lime-300 disabled:opacity-60 cursor-pointer"
                    >
                      {submitting ? 'Updating password...' : 'Save New Password'}
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </form>
                )}

                {/* Identity Verification Reset when SMTP is not configured */}
                {emailResetEnabled === false && (
                  <form onSubmit={handleIdentityReset} className="space-y-3.5">
                    <p className="text-xs text-sky-100/80 rounded-xl border border-sky-400/25 bg-sky-500/10 px-3.5 py-2.5 leading-relaxed">
                      Verify with your registered <strong className="text-white">Email ID</strong>,{' '}
                      <strong className="text-white">10-digit Mobile</strong>, and{' '}
                      <strong className="text-white">Academy Member ID</strong> to set a new
                      password right away. Need help? Call {ACADEMY_CONFIG.phoneDisplay}.
                    </p>

                    <div>
                      <label
                        htmlFor="id-email"
                        className="block text-xs font-semibold uppercase tracking-wider text-sky-200/85 mb-1"
                      >
                        Registered email ID
                      </label>
                      <div className="relative">
                        <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-sky-300/70" />
                        <input
                          id="id-email"
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full rounded-xl border border-white/15 bg-[#030f22]/90 pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-sky-200/40 outline-none transition focus:border-academy-lime focus:ring-2 focus:ring-academy-lime/25"
                        />
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="id-phone"
                          className="block text-xs font-semibold uppercase tracking-wider text-sky-200/85 mb-1"
                        >
                          Mobile (10 digits)
                        </label>
                        <div className="relative">
                          <Phone className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-sky-300/70" />
                          <input
                            id="id-phone"
                            type="tel"
                            required
                            maxLength={10}
                            inputMode="numeric"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                            placeholder="9876543210"
                            className="w-full rounded-xl border border-white/15 bg-[#030f22]/90 pl-10 pr-3 py-2.5 text-sm font-mono tabular-nums text-white placeholder:text-sky-200/40 outline-none transition focus:border-academy-lime focus:ring-2 focus:ring-academy-lime/25"
                          />
                        </div>
                      </div>
                      <div>
                        <label
                          htmlFor="id-member"
                          className="block text-xs font-semibold uppercase tracking-wider text-sky-200/85 mb-1"
                        >
                          Member ID
                        </label>
                        <div className="relative">
                          <IdCard className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-sky-300/70" />
                          <input
                            id="id-member"
                            type="text"
                            required
                            maxLength={9}
                            value={resetMemberId}
                            onChange={(e) => setResetMemberId(e.target.value.toUpperCase())}
                            placeholder="FS-AB12CD"
                            className="w-full rounded-xl border border-white/15 bg-[#030f22]/90 pl-10 pr-3 py-2.5 text-sm font-mono uppercase text-white placeholder:text-sky-200/40 outline-none transition focus:border-academy-lime focus:ring-2 focus:ring-academy-lime/25"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="id-new-pass"
                          className="block text-xs font-semibold uppercase tracking-wider text-sky-200/85 mb-1"
                        >
                          New password
                        </label>
                        <div className="relative">
                          <input
                            id="id-new-pass"
                            type={showPassword ? 'text' : 'password'}
                            required
                            minLength={6}
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            placeholder="Min 6 chars"
                            className="w-full rounded-xl border border-white/15 bg-[#030f22]/90 px-3.5 pr-9 py-2.5 text-sm text-white placeholder:text-sky-200/40 outline-none transition focus:border-academy-lime focus:ring-2 focus:ring-academy-lime/25"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-2.5 top-2.5 text-sky-300/70 hover:text-academy-lime transition cursor-pointer"
                          >
                            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>
                      <div>
                        <label
                          htmlFor="id-conf-pass"
                          className="block text-xs font-semibold uppercase tracking-wider text-sky-200/85 mb-1"
                        >
                          Confirm password
                        </label>
                        <input
                          id="id-conf-pass"
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Re-enter password"
                          className="w-full rounded-xl border border-white/15 bg-[#030f22]/90 px-3.5 py-2.5 text-sm text-white placeholder:text-sky-200/40 outline-none transition focus:border-academy-lime focus:ring-2 focus:ring-academy-lime/25"
                        />
                      </div>
                    </div>

                    {error && (
                      <div className="flex items-start gap-2 rounded-xl border border-red-400/40 bg-red-500/15 px-3.5 py-2.5 text-sm text-red-200" role="alert">
                        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-300" />
                        <span>{error}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-academy-lime px-6 py-3.5 text-sm font-extrabold uppercase tracking-wide text-academy-navy transition hover:bg-lime-300 disabled:opacity-60 cursor-pointer"
                    >
                      {submitting ? 'Verifying & updating...' : 'Reset My Password'}
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </form>
                )}
              </div>
            )}

            {onOpenAdminPortal && (
              <div className="pt-4 border-t border-white/10 flex items-center justify-between gap-3">
                <p className="text-xs text-sky-200/70">Academy administrator?</p>
                <button
                  type="button"
                  onClick={onOpenAdminPortal}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/5 px-3 py-1.5 text-xs font-bold text-white transition hover:border-academy-lime hover:bg-academy-lime hover:text-academy-navy cursor-pointer whitespace-nowrap"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Admin Portal
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
