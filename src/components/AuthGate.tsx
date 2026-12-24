import { useState, FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  AlertCircle,
  Lock,
  Mail,
  User as UserIcon,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../lib/api';
import { ACADEMY_CONFIG } from '../lib/constants';
import { UserProfile } from '../lib/types';
import { CameraCapture } from './CameraCapture';
import { AcademyIdCard } from './AcademyIdCard';

interface AuthGateProps {
  onAuthenticated: (profile: UserProfile) => void;
  onOpenAdminPortal?: () => void;
}

export function AuthGate({ onAuthenticated, onOpenAdminPortal }: AuthGateProps) {
  const [mode, setMode] = useState<'signup' | 'login'>('signup');
  const [step, setStep] = useState<1 | 2>(1);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdPreview, setCreatedPreview] = useState<UserProfile | null>(null);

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
      setError(err instanceof Error ? err.message : 'Could not create your account. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail)) {
      setError('Enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.login({ email: cleanEmail, password });
      onAuthenticated(res.profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in. Please check your details.');
    } finally {
      setSubmitting(false);
    }
  };

  if (createdPreview) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-lg rounded-3xl border border-academy-navy/10 bg-white/95 p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="text-center space-y-2">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <BadgeCheck className="h-7 w-7" />
            </div>
            <h1 className="font-display text-4xl font-extrabold italic uppercase text-academy-navy">
              Your Academy ID Is Ready
            </h1>
            <p className="text-sm text-academy-muted">
              Welcome to Featherstrike Badminton Academy. Use this digital ID when booking courts and checking in.
            </p>
          </div>

          <div className="flex justify-center">
            <AcademyIdCard profile={createdPreview} />
          </div>

          <button
            type="button"
            onClick={() => onAuthenticated(createdPreview)}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-academy-blue px-6 py-3.5 text-sm font-bold text-white transition hover:bg-blue-700 cursor-pointer"
          >
            Enter Featherstrike Academy
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      <div className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-academy-navy p-12 text-white">
        <img
          src={ACADEMY_CONFIG.assets.hero}
          alt="Featherstrike Badminton Academy indoor courts"
          className="absolute inset-0 h-full w-full object-cover opacity-35"
        />
        <div className="relative z-10">
          <p className="font-display text-4xl font-extrabold italic uppercase tracking-wide text-academy-lime">
            Featherstrike
          </p>
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-sky-200 mt-1">
            Badminton Academy
          </p>
        </div>
        <div className="relative z-10 space-y-5 max-w-md">
          <h1 className="font-display text-6xl font-extrabold italic uppercase leading-[0.95]">
            Train hard.
            <br />
            Smash harder.
          </h1>
          <p className="text-base text-sky-100/90 leading-relaxed">
            Register with your valid email address, mobile number, and live camera photo to receive your Featherstrike Member ID and unlock court bookings, coaching, and official payment receipts.
          </p>
          <div className="grid grid-cols-3 gap-3 pt-2">
            <div className="rounded-xl border border-white/15 bg-white/10 p-3 backdrop-blur-sm">
              <p className="font-display text-2xl font-extrabold text-academy-lime">6</p>
              <p className="text-xs text-sky-100">Indoor courts</p>
            </div>
            <div className="rounded-xl border border-white/15 bg-white/10 p-3 backdrop-blur-sm">
              <p className="font-display text-2xl font-extrabold text-academy-lime">5 AM</p>
              <p className="text-xs text-sky-100">First session</p>
            </div>
            <div className="rounded-xl border border-white/15 bg-white/10 p-3 backdrop-blur-sm">
              <p className="font-display text-2xl font-extrabold text-academy-lime">Live</p>
              <p className="text-xs text-sky-100">Receipt sync</p>
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center p-5 sm:p-8 lg:p-12">
        <div className="w-full max-w-lg rounded-3xl border border-academy-navy/10 bg-white/95 p-6 sm:p-8 shadow-xl space-y-6">
          <div className="lg:hidden">
            <p className="font-display text-3xl font-extrabold italic uppercase text-academy-navy">
              Featherstrike <span className="text-academy-blue">Academy</span>
            </p>
          </div>

          <div className="flex rounded-xl bg-academy-ice p-1 border border-sky-200/80">
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setStep(1);
                setError('');
              }}
              className={`flex-1 rounded-lg py-2 text-sm font-bold transition cursor-pointer ${
                mode === 'signup'
                  ? 'bg-academy-navy text-academy-lime shadow-sm'
                  : 'text-academy-muted hover:text-academy-navy'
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
              className={`flex-1 rounded-lg py-2 text-sm font-bold transition cursor-pointer ${
                mode === 'login'
                  ? 'bg-academy-navy text-academy-lime shadow-sm'
                  : 'text-academy-muted hover:text-academy-navy'
              }`}
            >
              Sign In
            </button>
          </div>

          {mode === 'signup' && step === 1 && (
            <form onSubmit={handleContinueToPhoto} className="space-y-4">
              <div className="space-y-1">
                <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-academy-navy leading-none">
                  Step 1: Member Details
                </h2>
                <p className="text-sm text-academy-muted">
                  Enter your name, valid email ID, and mobile number, then continue to capture your live photo.
                </p>
              </div>

              <div>
                <label htmlFor="su-name" className="block text-xs font-semibold uppercase tracking-wide text-academy-muted mb-1">
                  Full name
                </label>
                <div className="relative">
                  <UserIcon className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-academy-muted" />
                  <input
                    id="su-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full rounded-xl border border-sky-200 bg-white pl-10 pr-3.5 py-2.5 text-sm text-academy-navy outline-none transition focus:border-academy-blue focus:ring-2 focus:ring-academy-blue/20"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="su-email" className="block text-xs font-semibold uppercase tracking-wide text-academy-muted mb-1">
                  Valid email ID
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-academy-muted" />
                  <input
                    id="su-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-sky-200 bg-white pl-10 pr-3.5 py-2.5 text-sm text-academy-navy outline-none transition focus:border-academy-blue focus:ring-2 focus:ring-academy-blue/20"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="su-phone" className="block text-xs font-semibold uppercase tracking-wide text-academy-muted mb-1">
                    Mobile (10 digits)
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-academy-muted" />
                    <input
                      id="su-phone"
                      type="tel"
                      required
                      maxLength={10}
                      inputMode="numeric"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder="9876543210"
                      className="w-full rounded-xl border border-sky-200 bg-white pl-10 pr-3.5 py-2.5 text-sm font-mono text-academy-navy outline-none transition focus:border-academy-blue focus:ring-2 focus:ring-academy-blue/20"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="su-pass" className="block text-xs font-semibold uppercase tracking-wide text-academy-muted mb-1">
                    Create password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-academy-muted" />
                    <input
                      id="su-pass"
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min 6 characters"
                      className="w-full rounded-xl border border-sky-200 bg-white pl-10 pr-3.5 py-2.5 text-sm text-academy-navy outline-none transition focus:border-academy-blue focus:ring-2 focus:ring-academy-blue/20"
                    />
                  </div>
                </div>
              </div>

              <p className="text-xs text-academy-muted">
                SMS OTP is not enabled on this portal; your email ID and live captured photo are used to create your Featherstrike ID.
              </p>

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800" role="alert">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-academy-blue px-6 py-3.5 text-sm font-bold text-white transition hover:bg-blue-700 cursor-pointer"
              >
                Continue to Live Photo Capture
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}

          {mode === 'signup' && step === 2 && (
            <form onSubmit={handleCreateAccount} className="space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-academy-navy leading-none">
                    Step 2: Live Photo ID
                  </h2>
                  <p className="text-sm text-academy-muted">
                    Creating ID for <span className="font-semibold text-academy-navy">{name}</span> ({email})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStep(1);
                    setError('');
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-sky-200 px-2.5 py-1.5 text-xs font-semibold text-academy-muted hover:bg-sky-50 hover:text-academy-navy cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Edit
                </button>
              </div>

              <div className="rounded-2xl border border-sky-200 bg-academy-ice/40 p-4">
                <CameraCapture value={photoDataUrl} onChange={setPhotoDataUrl} />
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800" role="alert">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-academy-blue px-6 py-3.5 text-sm font-bold text-white transition hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Generating Academy ID...' : 'Generate My Featherstrike ID'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1">
                <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-academy-navy leading-none">
                  Welcome Back
                </h2>
                <p className="text-sm text-academy-muted">
                  Enter your registered email ID and password to open your Featherstrike account.
                </p>
              </div>

              <div>
                <label htmlFor="li-email" className="block text-xs font-semibold uppercase tracking-wide text-academy-muted mb-1">
                  Registered email ID
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-academy-muted" />
                  <input
                    id="li-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-sky-200 bg-white pl-10 pr-3.5 py-2.5 text-sm text-academy-navy outline-none transition focus:border-academy-blue focus:ring-2 focus:ring-academy-blue/20"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="li-pass" className="block text-xs font-semibold uppercase tracking-wide text-academy-muted mb-1">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-academy-muted" />
                  <input
                    id="li-pass"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-xl border border-sky-200 bg-white pl-10 pr-3.5 py-2.5 text-sm text-academy-navy outline-none transition focus:border-academy-blue focus:ring-2 focus:ring-academy-blue/20"
                  />
                </div>
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800" role="alert">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-academy-blue px-6 py-3.5 text-sm font-bold text-white transition hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Signing in...' : 'Sign In'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}

          {onOpenAdminPortal && (
            <div className="pt-4 border-t border-sky-100 flex items-center justify-between gap-3">
              <p className="text-xs text-academy-muted">
                Academy administrator?
              </p>
              <button
                type="button"
                onClick={onOpenAdminPortal}
                className="inline-flex items-center gap-1.5 rounded-lg border border-academy-navy/15 bg-academy-ice px-3 py-1.5 text-xs font-bold text-academy-navy transition hover:bg-academy-navy hover:text-academy-lime cursor-pointer"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Admin Portal
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
