import { useEffect, useState } from 'react';
import { Receipt, IdCard, ShieldCheck, LogOut, Bell, Volume2, Square } from 'lucide-react';
import { api, getSessionToken, setSessionToken } from './lib/api';
import { playWelcomeVoice, stopWelcomeVoice } from './lib/welcomeVoice';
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
import { HistorySection } from './components/HistorySection';
import { OffersSection } from './components/OffersSection';
import { HeroSection } from './components/HeroSection';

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
  const [welcomeSpeaking, setWelcomeSpeaking] = useState(false);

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
    stopWelcomeVoice();
    setWelcomeSpeaking(false);
    await api.logout();
    setProfile(null);
    setPaymentJob(null);
    setMemberPortalOpen(false);
    setActiveNotif(null);
    setReceiptBooking(null);
  };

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
          onAuthenticated={(saved, isSignup) => {
            setProfile(saved);
            void playWelcomeVoice(saved, Boolean(isSignup), setWelcomeSpeaking);
          }}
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
        <HeroSection />

        <CourtBooking
          onStartPayment={setPaymentJob}
          refreshKey={slotsRefreshKey}
        />

        <PersonalTraining onStartPayment={setPaymentJob} />

        <AcademyPlans onStartPayment={setPaymentJob} />

        <HistorySection />

        <OffersSection />

        <ReviewsSection profile={profile} />

        <TermsSection />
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

      {welcomeSpeaking && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-4 left-4 sm:bottom-6 sm:left-6 z-40 flex items-center gap-3 rounded-full border border-academy-lime/45 bg-[#041428]/95 px-4 py-2 text-xs font-medium text-white shadow-2xl"
        >
          <Volume2 className="h-4 w-4 text-academy-lime shrink-0" />
          <span className="whitespace-nowrap">Welcome to Featherstrike Academy</span>
          <button
            type="button"
            onClick={() => {
              stopWelcomeVoice();
              setWelcomeSpeaking(false);
            }}
            aria-label="Stop welcome message"
            className="inline-flex items-center gap-1 rounded-full border border-white/20 px-2 py-0.5 text-[11px] font-semibold text-sky-100 hover:border-academy-lime hover:text-academy-lime transition-colors cursor-pointer"
          >
            <Square className="h-2.5 w-2.5 fill-current" />
            Stop
          </button>
        </div>
      )}

      <AssistantChat profile={profile} />
    </div>
  );
}
