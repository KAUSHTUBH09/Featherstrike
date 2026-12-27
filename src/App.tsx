import { useEffect, useState } from 'react';
import {
  ShieldCheck,
  LogOut,
  Bell,
  Menu,
  X,
  ArrowRight,
  Clock,
  MapPin,
  Phone,
  ExternalLink,
  CalendarCheck,
  Receipt,
  Award,
  Layers,
  IdCard,
} from 'lucide-react';
import { api, getSessionToken, setSessionToken } from './lib/api';
import { ACADEMY_CONFIG } from './lib/constants';
import { BookingRecord, PendingJob, UserProfile } from './lib/types';
import { IntroAnimation } from './components/IntroAnimation';
import { AuthGate } from './components/AuthGate';
import { CourtBooking } from './components/CourtBooking';
import { PersonalTraining } from './components/PersonalTraining';
import { AcademyPlans } from './components/AcademyPlans';
import { ReviewsSection } from './components/ReviewsSection';
import { PaymentModal } from './components/PaymentModal';
import { MemberPortal, MemberPortalTab } from './components/MemberPortal';
import { AdminPortal } from './components/AdminPortal';
import { ApprovalLinkView } from './components/ApprovalLinkModal';
import { NotificationPopup } from './components/NotificationPopup';
import { ReceiptView } from './components/ReceiptView';
import { AssistantChat } from './components/AssistantChat';
import { TermsSection } from './components/TermsSection';

const INTRO_STORAGE_KEY = 'fs_intro_done';
const ACK_NOTIF_KEY = 'fs_ack_booking_notifs_v1';

function readInitialApprovalParams(): { id: string; token: string } | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('approve');
    const token = params.get('token');
    if (id && token) return { id, token };
  } catch {
    // Ignore
  }
  return null;
}

function readInitialAdminFlag(): boolean {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('admin') === '1' || window.location.pathname === '/admin';
  } catch {
    return false;
  }
}

function wasIntroPlayed(): boolean {
  try {
    return window.sessionStorage.getItem(INTRO_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function loadAckIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(ACK_NOTIF_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function saveAckIds(ids: Set<string>) {
  try {
    window.localStorage.setItem(ACK_NOTIF_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // Ignore storage errors
  }
}

const CAPABILITIES = [
  {
    number: '01',
    icon: CalendarCheck,
    title: 'Real-Time Slot Locking',
    description:
      'Every reservation request immediately holds your court slot across all six indoor synthetic courts so double-bookings never happen.',
  },
  {
    number: '02',
    icon: Award,
    title: 'Structured Pathway Coaching',
    description:
      'Progress from Beginner and Intermediate fundamentals up to Advanced and Professional batches led by national and international coaches.',
  },
  {
    number: '03',
    icon: Receipt,
    title: 'Verified Payments & Receipts',
    description:
      'Pay via PhonePe UPI (12-digit UTR) or Cash on arrival. Approved bookings generate instant welcome notifications and printable receipts.',
  },
  {
    number: '04',
    icon: Layers,
    title: 'Member Workspace & Digital ID',
    description:
      'Manage your booking history, export payment statements as CSV, track approval updates, and carry your photo-verified Academy ID card.',
  },
];

export default function App() {
  const [approvalLink, setApprovalLink] = useState<{ id: string; token: string } | null>(() =>
    readInitialApprovalParams()
  );
  const [adminPortalOpen, setAdminPortalOpen] = useState<boolean>(() => readInitialAdminFlag());
  const [introDone, setIntroDone] = useState<boolean>(() => {
    if (readInitialApprovalParams() || readInitialAdminFlag()) return true;
    if (getSessionToken()) return true;
    return wasIntroPlayed();
  });

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(() => Boolean(getSessionToken()));
  const [paymentJob, setPaymentJob] = useState<PendingJob | null>(null);
  const [memberPortalOpen, setMemberPortalOpen] = useState(false);
  const [memberPortalTab, setMemberPortalTab] = useState<MemberPortalTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [slotsRefreshKey, setSlotsRefreshKey] = useState(0);

  // Live approval/welcome notifications state
  const [ackIds, setAckIds] = useState<Set<string>>(() => loadAckIds());
  const [activeNotif, setActiveNotif] = useState<BookingRecord | null>(null);
  const [receiptBooking, setReceiptBooking] = useState<BookingRecord | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    if (!getSessionToken()) {
      setAuthChecking(false);
      return;
    }
    let active = true;
    api
      .me()
      .then((res) => {
        if (active) setProfile(res.profile);
      })
      .catch(() => {
        setSessionToken(null);
        if (active) setProfile(null);
      })
      .finally(() => {
        if (active) setAuthChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Poll member bookings every 4s to trigger welcome popup & keep counts fresh
  useEffect(() => {
    if (!profile || adminPortalOpen || approvalLink) return;
    let active = true;

    const checkUpdates = () => {
      api
        .getMyBookings()
        .then((res) => {
          if (!active) return;
          setPendingCount(res.bookings.filter((b) => b.status === 'pending').length);
          const decided = res.bookings.filter(
            (b) => b.status === 'approved' || b.status === 'rejected'
          );
          const unacked = decided.filter((b) => !ackIds.has(`${b.id}:${b.status}`));
          setUnreadCount(unacked.length);

          if (unacked.length > 0 && !paymentJob && !receiptBooking && !memberPortalOpen) {
            setActiveNotif(unacked[0]);
          }
        })
        .catch(() => {
          // Keep polling silently
        });
    };

    checkUpdates();
    const timer = window.setInterval(checkUpdates, 4000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [profile, adminPortalOpen, approvalLink, ackIds, paymentJob, receiptBooking, memberPortalOpen]);

  const handleDismissNotif = (booking: BookingRecord) => {
    const key = `${booking.id}:${booking.status}`;
    setAckIds((prev) => {
      const next = new Set(prev);
      next.add(key);
      saveAckIds(next);
      return next;
    });
    setActiveNotif(null);
  };

  const handleMarkAllRead = (items: BookingRecord[]) => {
    setAckIds((prev) => {
      const next = new Set(prev);
      items.forEach((b) => next.add(`${b.id}:${b.status}`));
      saveAckIds(next);
      return next;
    });
    setActiveNotif(null);
  };

  const handleIntroComplete = () => {
    try {
      window.sessionStorage.setItem(INTRO_STORAGE_KEY, '1');
    } catch {
      // Ignore storage restrictions
    }
    setIntroDone(true);
  };

  const handleSignOut = async () => {
    await api.logout();
    setProfile(null);
    setPaymentJob(null);
    setMemberPortalOpen(false);
    setMobileMenuOpen(false);
    setActiveNotif(null);
    setReceiptBooking(null);
  };

  const openMemberPortal = (tab: MemberPortalTab = 'overview') => {
    setMemberPortalTab(tab);
    setMemberPortalOpen(true);
    setMobileMenuOpen(false);
  };

  const scrollToSection = (sectionId: string) => {
    setMobileMenuOpen(false);
    window.setTimeout(() => {
      const el = document.getElementById(sectionId);
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  };

  const occasionEntries = Object.entries(ACADEMY_CONFIG.occasions);
  const mapsHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${ACADEMY_CONFIG.name} ${ACADEMY_CONFIG.address}`
  )}`;

  if (adminPortalOpen) {
    return (
      <AdminPortal
        onExit={() => {
          window.history.replaceState({}, '', '/');
          setAdminPortalOpen(false);
        }}
        onBookingChanged={() => setSlotsRefreshKey((n) => n + 1)}
      />
    );
  }

  if (approvalLink) {
    return (
      <ApprovalLinkView
        bookingId={approvalLink.id}
        token={approvalLink.token}
        onExit={() => {
          window.history.replaceState({}, '', '/');
          setApprovalLink(null);
        }}
      />
    );
  }

  if (!introDone) {
    return <IntroAnimation onComplete={handleIntroComplete} />;
  }

  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f4f7fb] p-6">
        <div className="rounded-xl border border-slate-200 bg-white px-8 py-6 text-center space-y-2">
          <p className="font-display text-3xl font-extrabold italic uppercase text-academy-navy">
            Featherstrike
          </p>
          <p className="text-sm text-slate-500">Loading your academy session...</p>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <AuthGate
        onAuthenticated={(saved) => setProfile(saved)}
        onOpenAdminPortal={() => setAdminPortalOpen(true)}
      />
    );
  }

  const navLinks = [
    { label: 'Book Court', href: '#book' },
    { label: 'Coaching', href: '#coach' },
    { label: 'Plans', href: '#join' },
    { label: 'Offers', href: '#offers' },
    { label: 'Reviews', href: '#reviews' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f7fb] text-academy-navy">
      {/* Clean 3-Zone Executive Top Bar */}
      <header className="no-print sticky top-0 z-30 border-b border-white/10 bg-[#041b33]/95 text-white backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 py-3.5">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#top"
            className="font-display text-2xl sm:text-3xl font-extrabold italic uppercase tracking-wide text-academy-lime whitespace-nowrap shrink-0 leading-none"
          >
            Featherstrike
          </a>

          {/* Zone 2: 5 concise single-line text nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-sky-100/85">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                {link.label}
              </a>
            ))}
          </nav>

          {/* Zone 3: 1 Primary Action + Mobile Menu Trigger */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => openMemberPortal('overview')}
              className="relative inline-flex items-center gap-2 rounded-lg bg-academy-lime px-4 py-2 text-xs font-bold text-academy-navy transition hover:bg-lime-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Member Portal</span>
              {unreadCount > 0 && (
                <span className="font-mono text-[10px] font-bold bg-academy-navy text-academy-lime rounded px-1.5 py-0.5 tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="rounded-lg border border-white/15 p-2 text-sky-100 hover:bg-white/10 md:hidden cursor-pointer"
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Slide-down Menu */}
        {mobileMenuOpen && (
          <div className="border-t border-white/10 bg-[#041b33] px-4 py-4 space-y-3 md:hidden">
            <div className="flex flex-col space-y-1">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-sky-100 hover:bg-white/10 hover:text-white"
                >
                  {link.label}
                </a>
              ))}
              <a
                href="#terms"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-sky-100 hover:bg-white/10 hover:text-white"
              >
                Terms &amp; Conditions
              </a>
            </div>
            <div className="border-t border-white/10 pt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => openMemberPortal('id')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
              >
                <IdCard className="h-3.5 w-3.5 text-academy-lime" />
                Academy ID
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setAdminPortalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-academy-lime" />
                Admin Portal
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/30 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/20 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        )}
      </header>

      <main id="top" className="flex-1">
        {/* Executive Deep-Navy Split Hero */}
        <section className="bg-[#041b33] text-white border-b border-white/10">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-12 pb-12 sm:pt-16 sm:pb-16 grid gap-10 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <p className="text-xs font-medium text-sky-300/90">
                {ACADEMY_CONFIG.address} · Open daily from 5 AM
              </p>
              <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl font-extrabold italic uppercase leading-[0.94] tracking-tight text-white [text-wrap:balance]">
                Train hard.
                <br />
                <span className="text-academy-lime">Smash harder.</span>
              </h1>
              <p className="text-base text-sky-100/80 max-w-lg leading-relaxed">
                Six indoor synthetic courts, live slot reservation, national-level personal coaching, and structured training plans built for first-time players and tournament competitors.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#book"
                  className="inline-flex items-center gap-2 rounded-lg bg-academy-blue px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-600 whitespace-nowrap"
                >
                  Book a Court
                  <ArrowRight className="h-4 w-4" />
                </a>
                <a
                  href="#join"
                  className="rounded-lg border border-white/20 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/10 whitespace-nowrap"
                >
                  Explore Academy Plans
                </a>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[280px] sm:min-h-[340px] w-full overflow-hidden rounded-xl border border-white/10">
                <img
                  src={ACADEMY_CONFIG.assets.hero}
                  alt="Featherstrike indoor synthetic badminton hall"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#041b33]/75 via-transparent to-transparent" />
                <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-4 text-xs text-white/90">
                  <p className="font-medium">Featherstrike Indoor Arena · Courts C1–C6</p>
                  <p className="font-mono text-academy-lime whitespace-nowrap tabular-nums">
                    5 AM – 11 PM
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Slim Signed-In Member & Portal Utility Bar */}
          <div className="border-t border-white/10 bg-[#031426]">
            <div className="mx-auto max-w-6xl px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={profile.photoDataUrl}
                  alt={profile.name}
                  className="h-7 w-7 rounded-md object-cover border border-academy-lime/60 shrink-0"
                />
                <div className="min-w-0">
                  <span className="text-sky-200/80">Signed in as </span>
                  <span className="font-semibold text-white">{profile.name}</span>
                  <span className="mx-1.5 text-white/25" aria-hidden="true">·</span>
                  <span className="font-mono text-academy-lime tabular-nums">{profile.memberId}</span>
                  {pendingCount > 0 && (
                    <>
                      <span className="mx-1.5 text-white/25" aria-hidden="true">·</span>
                      <span className="text-amber-300 font-medium">
                        {pendingCount} pending approval
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-sky-200 shrink-0">
                <button
                  type="button"
                  onClick={() => openMemberPortal('bookings')}
                  className="inline-flex items-center gap-1.5 hover:text-white transition cursor-pointer whitespace-nowrap"
                >
                  <Receipt className="h-3.5 w-3.5 text-academy-lime" />
                  <span>My Bookings</span>
                </button>
                <button
                  type="button"
                  onClick={() => openMemberPortal('id')}
                  className="inline-flex items-center gap-1.5 hover:text-white transition cursor-pointer whitespace-nowrap"
                >
                  <IdCard className="h-3.5 w-3.5 text-academy-lime" />
                  <span>Academy ID</span>
                </button>
                <button
                  type="button"
                  onClick={() => openMemberPortal('notifications')}
                  className="inline-flex items-center gap-1.5 hover:text-white transition cursor-pointer whitespace-nowrap"
                >
                  <Bell className="h-3.5 w-3.5 text-academy-lime" />
                  <span>Alerts{unreadCount > 0 ? ` (${unreadCount})` : ''}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAdminPortalOpen(true)}
                  className="inline-flex items-center gap-1.5 font-semibold text-academy-lime hover:text-lime-200 transition cursor-pointer whitespace-nowrap"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Admin Portal</span>
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1.5 text-sky-300/80 hover:text-white transition cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Full-Width 4-Column Key Facts Strip */}
        <section className="border-b border-slate-200 bg-white">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
            <div className="py-6 pr-4 lg:pr-8">
              <p className="font-mono text-3xl font-bold text-academy-navy tabular-nums">6</p>
              <p className="mt-1 text-xs font-medium text-slate-500">Indoor Synthetic Courts</p>
            </div>
            <div className="py-6 pl-4 lg:px-8">
              <p className="font-mono text-3xl font-bold text-academy-navy tabular-nums">5 AM</p>
              <p className="mt-1 text-xs font-medium text-slate-500">Daily First Session</p>
            </div>
            <div className="py-6 pr-4 lg:px-8">
              <p className="font-mono text-3xl font-bold text-academy-navy tabular-nums">4</p>
              <p className="mt-1 text-xs font-medium text-slate-500">Structured Training Levels</p>
            </div>
            <div className="py-6 pl-4 lg:pl-8">
              <p className="font-mono text-3xl font-bold text-academy-blue tabular-nums">29%</p>
              <p className="mt-1 text-xs font-medium text-slate-500">Festival Offer Savings</p>
            </div>
          </div>
        </section>

        {/* Core Capabilities Bento Strip */}
        <section className="mx-auto max-w-6xl px-4 sm:px-6 pt-16 pb-6">
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <div
                  key={cap.number}
                  className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-academy-blue tabular-nums">
                      {cap.number}
                    </span>
                    <Icon className="h-4 w-4 text-slate-400" />
                  </div>
                  <h3 className="text-sm font-bold text-academy-navy">{cap.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{cap.description}</p>
                </div>
              );
            })}
          </div>
        </section>

        <CourtBooking onStartPayment={setPaymentJob} refreshKey={slotsRefreshKey} />

        <PersonalTraining onStartPayment={setPaymentJob} />

        <AcademyPlans onStartPayment={setPaymentJob} />

        {/* Our Academy Story + Facility Highlights */}
        <section id="history" className="border-y border-slate-200 bg-white">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-20">
            <div className="mb-10 space-y-2">
              <p className="text-xs font-semibold text-academy-blue">About the Facility</p>
              <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-tight text-academy-navy">
                Our academy
              </h2>
            </div>

            <div className="grid gap-8 lg:grid-cols-12 items-stretch">
              <div className="lg:col-span-7 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                <img
                  src={ACADEMY_CONFIG.assets.history}
                  alt="The full Featherstrike indoor badminton academy hall"
                  className="h-full w-full max-h-[460px] object-cover"
                />
              </div>

              <div className="lg:col-span-5 flex flex-col justify-between gap-6 rounded-xl border border-slate-200 bg-[#f8fafc] p-6 sm:p-7">
                <div className="space-y-4">
                  <h3 className="font-display text-3xl font-bold uppercase tracking-wide text-academy-navy">
                    Built for serious play
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {ACADEMY_CONFIG.story}
                  </p>
                </div>

                <dl className="divide-y divide-slate-200 border-t border-slate-200 text-xs">
                  <div className="flex items-center justify-between py-3 gap-3">
                    <dt className="inline-flex items-center gap-1.5 text-slate-500">
                      <Clock className="h-3.5 w-3.5 text-academy-blue" />
                      Operating Hours
                    </dt>
                    <dd className="font-mono font-semibold text-academy-navy">5 AM – 11 PM daily</dd>
                  </div>
                  <div className="flex items-center justify-between py-3 gap-3">
                    <dt className="inline-flex items-center gap-1.5 text-slate-500">
                      <Phone className="h-3.5 w-3.5 text-academy-blue" />
                      Academy Desk
                    </dt>
                    <dd className="font-mono font-semibold text-academy-navy tabular-nums">
                      {ACADEMY_CONFIG.phoneDisplay}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-3 gap-3">
                    <dt className="inline-flex items-center gap-1.5 text-slate-500">
                      <MapPin className="h-3.5 w-3.5 text-academy-blue" />
                      Location
                    </dt>
                    <dd className="text-right">
                      <a
                        href={mapsHref}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-academy-blue hover:underline"
                      >
                        Directions
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </dd>
                  </div>
                  <div className="pt-3 space-y-1">
                    <dt className="font-semibold text-academy-navy">
                      Official Verification &amp; Receipts
                    </dt>
                    <dd className="text-slate-600 leading-relaxed">
                      Every payment is reviewed inside the Featherstrike Admin Portal. Once approved, you receive an instant welcome notification and printable receipt inside your Member Portal.
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        </section>

        {/* Offers & Official Hourly Rate Card */}
        <section id="offers" className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-20">
          <div className="mb-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-academy-blue">Discounts &amp; Tariff Schedule</p>
              <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-tight text-academy-navy">
                Offers &amp; rate card
              </h2>
            </div>
            <p className="text-xs text-slate-500 max-w-sm">
              Offers apply automatically at checkout based on your selected date. Offers apply to base slot pricing and are not combined.
            </p>
          </div>

          <div className="grid gap-6 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-5 flex flex-col gap-5">
              <div className="flex-1 rounded-xl border border-slate-200 bg-white p-6 space-y-2">
                <p className="text-xs font-medium text-slate-500">Every Saturday &amp; Sunday</p>
                <div className="flex items-baseline justify-between gap-4">
                  <h3 className="font-display text-3xl font-bold uppercase tracking-wide text-academy-navy">
                    Weekend special
                  </h3>
                  <span className="font-mono text-3xl font-bold text-academy-blue tabular-nums">
                    15% off
                  </span>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Applies to court reservations and single 1-hour personal training sessions on weekends.
                </p>
              </div>

              <div className="flex-1 rounded-xl bg-[#041b33] p-6 text-white space-y-3">
                <p className="text-xs font-medium text-sky-300/80">National &amp; Holiday Dates</p>
                <div className="flex items-baseline justify-between gap-4">
                  <h3 className="font-display text-3xl font-bold uppercase tracking-wide text-white">
                    Occasion offer
                  </h3>
                  <span className="font-mono text-3xl font-bold text-academy-lime tabular-nums">
                    29% off
                  </span>
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-sky-100/85 pt-1">
                  {occasionEntries.map(([mmdd, label]) => (
                    <span key={mmdd}>
                      {label} <span className="font-mono text-sky-300/70">({mmdd})</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col">
              <div className="border-b border-slate-200 px-6 py-4 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-academy-navy">Standard Hourly Court Rates</h3>
                  <p className="text-xs text-slate-500">Per court, per hour (INR)</p>
                </div>
                <a
                  href="#book"
                  className="text-xs font-semibold text-academy-blue hover:underline whitespace-nowrap"
                >
                  Reserve slot
                </a>
              </div>
              <div className="overflow-x-auto flex-1">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="px-6 py-3">Player Category</th>
                      <th className="px-4 py-3 text-right">Morning (AM)</th>
                      <th className="px-6 py-3 text-right">Evening (PM)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {Object.entries(ACADEMY_CONFIG.rates).map(([cat, [am, pm]]) => (
                      <tr key={cat} className="hover:bg-slate-50/70">
                        <td className="px-6 py-3.5 font-medium text-academy-navy">{cat}</td>
                        <td className="px-4 py-3.5 text-right font-mono font-semibold text-academy-navy tabular-nums">
                          ₹{am}/hr
                        </td>
                        <td className="px-6 py-3.5 text-right font-mono font-semibold text-academy-blue tabular-nums">
                          ₹{pm}/hr
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        <ReviewsSection profile={profile} />

        <TermsSection />
      </main>

      {/* Deep-Navy Executive Multi-Column Footer */}
      <footer className="no-print bg-[#041b33] text-sky-100/80 border-t border-white/10">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 grid gap-10 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <div className="space-y-3">
            <p className="font-display text-2xl font-extrabold italic uppercase tracking-wide text-academy-lime leading-none">
              Featherstrike
            </p>
            <p className="leading-relaxed text-sky-200/75">
              {ACADEMY_CONFIG.address}. Six dedicated indoor synthetic courts open daily from 5 AM.
            </p>
          </div>

          <div className="space-y-2.5">
            <p className="font-semibold text-white">Academy</p>
            <ul className="space-y-2">
              <li>
                <a href="#book" className="hover:text-white transition">Book a Court</a>
              </li>
              <li>
                <a href="#coach" className="hover:text-white transition">Personal Training</a>
              </li>
              <li>
                <a href="#join" className="hover:text-white transition">Membership Plans</a>
              </li>
              <li>
                <a href="#offers" className="hover:text-white transition">Offers &amp; Rate Card</a>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <p className="font-semibold text-white">Portals &amp; Policies</p>
            <ul className="space-y-2">
              <li>
                <button
                  type="button"
                  onClick={() => openMemberPortal('overview')}
                  className="hover:text-white transition cursor-pointer"
                >
                  Member Portal
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openMemberPortal('id')}
                  className="hover:text-white transition cursor-pointer"
                >
                  Digital Academy ID
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setAdminPortalOpen(true)}
                  className="text-academy-lime hover:text-lime-200 transition font-medium cursor-pointer"
                >
                  Admin Portal
                </button>
              </li>
              <li>
                <a href="#terms" className="hover:text-white transition">Terms &amp; Conditions</a>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <p className="font-semibold text-white">Contact</p>
            <ul className="space-y-2">
              <li className="font-mono tabular-nums">{ACADEMY_CONFIG.phoneDisplay}</li>
              <li className="break-all">{ACADEMY_CONFIG.adminEmail}</li>
              <li>
                <a
                  href={mapsHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-sky-300 hover:text-white transition"
                >
                  Google Maps Directions
                  <ExternalLink className="h-3 w-3" />
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-white/10">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-sky-200/60">
            <p>© {new Date().getFullYear()} {ACADEMY_CONFIG.name}. All rights reserved.</p>
            <p>Payments verified securely via official academy receipts.</p>
          </div>
        </div>
      </footer>

      <PaymentModal
        job={paymentJob}
        profile={profile}
        isAdmin={false}
        onClose={() => setPaymentJob(null)}
        onBookingChanged={() => setSlotsRefreshKey((n) => n + 1)}
      />

      <MemberPortal
        open={memberPortalOpen}
        initialTab={memberPortalTab}
        profile={profile}
        unreadCount={unreadCount}
        ackIds={ackIds}
        onMarkRead={handleDismissNotif}
        onMarkAllRead={handleMarkAllRead}
        onNavigateSection={scrollToSection}
        onClose={() => setMemberPortalOpen(false)}
        onSignOut={handleSignOut}
      />

      <NotificationPopup
        booking={activeNotif}
        onDismiss={() => activeNotif && handleDismissNotif(activeNotif)}
        onViewReceipt={(b) => {
          handleDismissNotif(b);
          setReceiptBooking(b);
        }}
      />

      {receiptBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs overflow-y-auto">
          <div className="my-auto w-full max-w-xl">
            <ReceiptView
              booking={receiptBooking}
              onClose={() => setReceiptBooking(null)}
            />
          </div>
        </div>
      )}

      <AssistantChat profile={profile} />
    </div>
  );
}
