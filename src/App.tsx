import { useEffect, useState } from 'react';
import { Receipt, IdCard, ShieldCheck, LogOut, Bell } from 'lucide-react';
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
import { MyBookingsModal } from './components/MyBookingsModal';
import { AdminPortal } from './components/AdminPortal';
import { ApprovalLinkView } from './components/ApprovalLinkModal';
import { NotificationPopup } from './components/NotificationPopup';
import { ReceiptView } from './components/ReceiptView';
import { AssistantChat } from './components/AssistantChat';
import { TermsSection } from './components/TermsSection';
import { Space3DScene } from './components/Space3DScene';
import { Tilt3D } from './components/Tilt3D';
import { Reveal3D } from './components/Reveal3D';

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
  const [memberPortalTab, setMemberPortalTab] = useState<'bookings' | 'id'>('bookings');
  const [slotsRefreshKey, setSlotsRefreshKey] = useState(0);

  // Live approval/welcome notifications state
  const [ackIds, setAckIds] = useState<Set<string>>(() => loadAckIds());
  const [activeNotif, setActiveNotif] = useState<BookingRecord | null>(null);
  const [receiptBooking, setReceiptBooking] = useState<BookingRecord | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);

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

  // Poll member bookings every 4s to trigger "Congratulations! Welcome to Featherstrike Academy!" popup
  useEffect(() => {
    if (!profile || adminPortalOpen || approvalLink) return;
    let active = true;

    const checkUpdates = () => {
      api
        .getMyBookings()
        .then((res) => {
          if (!active) return;
          const decided = res.bookings.filter(
            (b) => b.status === 'approved' || b.status === 'rejected'
          );
          const unacked = decided.filter((b) => !ackIds.has(`${b.id}:${b.status}`));
          setUnreadCount(unacked.length);

          if (unacked.length > 0 && !paymentJob && !receiptBooking) {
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
  }, [profile, adminPortalOpen, approvalLink, ackIds, paymentJob, receiptBooking]);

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
    setActiveNotif(null);
    setReceiptBooking(null);
  };

  const occasionList = Object.values(ACADEMY_CONFIG.occasions).join(', ') + '.';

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
      <div className="relative isolate min-h-screen flex items-center justify-center p-6">
        <Space3DScene />
        <div className="rounded-2xl bg-white/95 px-8 py-6 text-center shadow-2xl border border-white/20 space-y-2">
          <p className="font-display text-3xl font-extrabold italic uppercase text-academy-navy">
            Featherstrike
          </p>
          <p className="text-sm text-academy-muted">Loading your academy session...</p>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="relative isolate min-h-screen">
        <Space3DScene />
        <AuthGate
          onAuthenticated={(saved) => setProfile(saved)}
          onOpenAdminPortal={() => setAdminPortalOpen(true)}
        />
      </div>
    );
  }

  return (
    <div className="relative isolate min-h-screen flex flex-col">
      <Space3DScene />
      <header className="no-print sticky top-0 z-30 border-b border-white/15 bg-[#040b24]/92 text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <a
            href="#top"
            className="font-display text-2xl sm:text-3xl font-extrabold italic uppercase tracking-wide text-academy-lime whitespace-nowrap shrink-0"
          >
            Featherstrike
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-sky-100">
            <a href="#book" className="hover:text-academy-lime transition whitespace-nowrap shrink-0">
              Book court
            </a>
            <a href="#coach" className="hover:text-academy-lime transition whitespace-nowrap shrink-0">
              Personal training
            </a>
            <a href="#join" className="hover:text-academy-lime transition whitespace-nowrap shrink-0">
              Join academy
            </a>
            <a href="#history" className="hover:text-academy-lime transition whitespace-nowrap shrink-0">
              History
            </a>
            <a href="#offers" className="hover:text-academy-lime transition whitespace-nowrap shrink-0">
              Offers
            </a>
            <a href="#reviews" className="hover:text-academy-lime transition whitespace-nowrap shrink-0">
              Reviews
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setAdminPortalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-academy-lime px-3 py-1.5 text-xs font-bold text-academy-navy transition hover:bg-lime-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Admin Portal</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMemberPortalTab('bookings');
                setMemberPortalOpen(true);
              }}
              className="relative inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20 whitespace-nowrap shrink-0 cursor-pointer"
              title="My Bookings & Notifications"
            >
              {unreadCount > 0 ? (
                <Bell className="h-3.5 w-3.5 text-academy-lime" />
              ) : (
                <Receipt className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">My Bookings</span>
              {unreadCount > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setMemberPortalTab('id');
                setMemberPortalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-2 py-1 text-xs font-semibold text-white transition hover:bg-white/20 whitespace-nowrap shrink-0 cursor-pointer"
              title="View Academy ID Card"
            >
              <img
                src={profile.photoDataUrl}
                alt={profile.name}
                className="h-6 w-6 rounded-md object-cover border border-academy-lime/60"
              />
              <IdCard className="h-3.5 w-3.5 hidden sm:block text-academy-lime" />
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="rounded-lg border border-white/20 p-1.5 text-sky-200 transition hover:bg-white/10 hover:text-white cursor-pointer"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        <section className="mx-auto max-w-6xl px-4 pt-12 pb-10 sm:pt-16 sm:pb-14 grid gap-10 lg:grid-cols-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <h1 className="font-display text-6xl sm:text-7xl lg:text-8xl font-extrabold italic uppercase leading-[0.92] text-white drop-shadow-[0_4px_24px_rgba(56,189,248,0.28)]">
              Train hard.
              <br />
              <span className="text-academy-lime">Smash harder.</span>
            </h1>
            <p className="text-base sm:text-lg text-sky-100/90 max-w-lg leading-relaxed">
              Featherstrike Badminton Academy. Real-time court booking, personal coaching, and structured training programmes from beginner to professional.
            </p>
            <div className="flex flex-wrap gap-3">
              <a
                href="#book"
                className="rounded-xl bg-academy-lime px-6 py-3.5 text-sm font-bold text-academy-navy shadow-lg transition hover:bg-lime-300 whitespace-nowrap"
              >
                Book a court
              </a>
              <a
                href="#join"
                className="rounded-xl border border-white/30 bg-[#0b1739]/80 px-6 py-3.5 text-sm font-bold text-white transition hover:bg-[#132659] whitespace-nowrap"
              >
                Join the academy
              </a>
            </div>
            <div className="grid grid-cols-3 gap-3 max-w-md pt-2">
              <Tilt3D maxTilt={10} scale={1.04} className="rounded-2xl">
                <div className="rounded-2xl border border-academy-navy/10 bg-white/95 px-4 py-3 shadow-lg">
                  <p className="font-display text-3xl font-extrabold text-academy-blue leading-none">6</p>
                  <p className="text-xs font-medium text-academy-muted mt-1">indoor courts</p>
                </div>
              </Tilt3D>
              <Tilt3D maxTilt={10} scale={1.04} className="rounded-2xl">
                <div className="rounded-2xl border border-academy-navy/10 bg-white/95 px-4 py-3 shadow-lg">
                  <p className="font-display text-3xl font-extrabold text-academy-blue leading-none">4</p>
                  <p className="text-xs font-medium text-academy-muted mt-1">training levels</p>
                </div>
              </Tilt3D>
              <Tilt3D maxTilt={10} scale={1.04} className="rounded-2xl">
                <div className="rounded-2xl border border-academy-navy/10 bg-white/95 px-4 py-3 shadow-lg">
                  <p className="font-display text-3xl font-extrabold text-academy-blue leading-none">5 AM</p>
                  <p className="text-xs font-medium text-academy-muted mt-1">first session</p>
                </div>
              </Tilt3D>
            </div>
          </div>

          <div className="lg:col-span-6">
            <Tilt3D maxTilt={7} scale={1.02} className="rounded-3xl">
              <div className="aspect-[4/3] w-full overflow-hidden rounded-3xl border border-white/25 shadow-[0_24px_70px_rgba(2,132,199,0.28)]">
                <img
                  src={ACADEMY_CONFIG.assets.hero}
                  alt="Featherstrike indoor badminton hall"
                  className="h-full w-full object-cover"
                />
              </div>
            </Tilt3D>
          </div>
        </section>

        <CourtBooking
          onStartPayment={setPaymentJob}
          refreshKey={slotsRefreshKey}
        />

        <PersonalTraining onStartPayment={setPaymentJob} />

        <AcademyPlans onStartPayment={setPaymentJob} />

        <Reveal3D>
          <section id="history" className="mx-auto max-w-6xl px-4 py-14 sm:py-16">
            <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.5)] mb-6">
              Our academy
            </h2>
            <Tilt3D maxTilt={4} scale={1.01} className="rounded-3xl">
              <div className="grid gap-6 lg:grid-cols-12 items-center rounded-3xl border border-white/15 bg-white/97 p-5 sm:p-7 shadow-2xl">
                <div className="lg:col-span-7 overflow-hidden rounded-2xl">
                  <img
                    src={ACADEMY_CONFIG.assets.history}
                    alt="The full Featherstrike academy hall"
                    className="w-full max-h-[460px] object-cover"
                  />
                </div>
                <div className="lg:col-span-5 space-y-4">
                  <h3 className="font-display text-3xl font-bold uppercase text-academy-navy">
                    Our story
                  </h3>
                  <p className="text-sm sm:text-base text-academy-muted leading-relaxed">
                    {ACADEMY_CONFIG.story}
                  </p>
                  <div className="border-t border-sky-100 pt-4 text-xs text-academy-muted space-y-1">
                    <p className="font-semibold text-academy-navy">Admin Verification &amp; Official Receipts</p>
                    <p>
                      Every payment is reviewed inside the dedicated Featherstrike Admin Portal. Once approved, you receive an instant welcome notification and printable receipt.
                    </p>
                  </div>
                </div>
              </div>
            </Tilt3D>
          </section>
        </Reveal3D>

        <Reveal3D>
          <section id="offers" className="mx-auto max-w-6xl px-4 py-14 sm:py-16">
            <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.5)] mb-6">
              Offers
            </h2>
            <div className="grid gap-5 md:grid-cols-2">
              <Tilt3D maxTilt={7} scale={1.02} className="rounded-2xl">
                <div className="h-full rounded-2xl border border-white/15 bg-white/97 p-6 shadow-xl space-y-2">
                  <h3 className="font-display text-2xl font-bold uppercase text-academy-navy">
                    Weekend special
                  </h3>
                  <p className="font-display text-5xl font-extrabold italic text-academy-blue leading-none">
                    15% off
                  </p>
                  <p className="text-sm text-academy-muted">
                    Saturday and Sunday, on court bookings and single personal training sessions.
                  </p>
                </div>
              </Tilt3D>
              <Tilt3D maxTilt={7} scale={1.02} className="rounded-2xl">
                <div className="h-full rounded-2xl border border-white/15 bg-white/97 p-6 shadow-xl space-y-2">
                  <h3 className="font-display text-2xl font-bold uppercase text-academy-navy">
                    Occasion offer
                  </h3>
                  <p className="font-display text-5xl font-extrabold italic text-academy-blue leading-none">
                    Flat 29% off
                  </p>
                  <p className="text-sm text-academy-muted">{occasionList}</p>
                </div>
              </Tilt3D>
            </div>
            <p className="mt-3 text-xs text-sky-200/85">
              Offers apply to the actual slot price and are not combined.
            </p>
          </section>
        </Reveal3D>

        <Reveal3D>
          <ReviewsSection profile={profile} />
        </Reveal3D>

        <Reveal3D>
          <TermsSection />
        </Reveal3D>
      </main>

      <footer className="no-print border-t border-white/15 bg-[#040b24]/92">
        <div className="mx-auto max-w-6xl px-4 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-sky-200/90">
          <p className="font-semibold text-white">
            {ACADEMY_CONFIG.name} · {ACADEMY_CONFIG.address}
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <span>Contact: {ACADEMY_CONFIG.phoneDisplay}</span>
            <a
              href="#terms"
              className="font-semibold text-white hover:text-academy-lime hover:underline"
            >
              Terms &amp; Conditions
            </a>
            <button
              type="button"
              onClick={() => setAdminPortalOpen(true)}
              className="font-semibold text-academy-lime hover:underline cursor-pointer"
            >
              Admin Portal
            </button>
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

      <MyBookingsModal
        open={memberPortalOpen}
        initialTab={memberPortalTab}
        profile={profile}
        onClose={() => setMemberPortalOpen(false)}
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-academy-navy/75 p-4 backdrop-blur-xs overflow-y-auto">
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
