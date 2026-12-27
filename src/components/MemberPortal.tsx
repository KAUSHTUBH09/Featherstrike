import { useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  CalendarCheck,
  CreditCard,
  IdCard,
  Bell,
  LogOut,
  Menu,
  X,
  ArrowLeft,
  RefreshCw,
  Search,
  Download,
  Receipt,
  CheckCircle2,
  Clock,
  XCircle,
  CalendarDays,
  ChevronRight,
  Mail,
  Phone,
  ShieldCheck,
  ArrowUpRight,
} from 'lucide-react';
import { api } from '../lib/api';
import { ACADEMY_CONFIG, SLOTS, formatTimestamp, isWeekendDate, makeSlotKey } from '../lib/constants';
import { BookingRecord, BookingStatus, BookingType, TakenSlotRecord, UserProfile } from '../lib/types';
import { AcademyIdCard } from './AcademyIdCard';
import { ReceiptView } from './ReceiptView';
import { downloadCSV, formatINR, getIndiaTodayISO } from './admin/adminUtils';

export type MemberPortalTab = 'overview' | 'bookings' | 'payments' | 'id' | 'notifications';

interface MemberPortalProps {
  open: boolean;
  initialTab?: MemberPortalTab;
  profile: UserProfile;
  unreadCount: number;
  ackIds: Set<string>;
  onMarkRead: (booking: BookingRecord) => void;
  onMarkAllRead: (bookings: BookingRecord[]) => void;
  onNavigateSection: (sectionId: string) => void;
  onClose: () => void;
  onSignOut: () => void;
}

const STATUS_LABEL: Record<BookingStatus, string> = {
  approved: 'Confirmed',
  pending: 'Pending Review',
  rejected: 'Declined',
};

const TYPE_LABEL: Record<BookingType, string> = {
  court: 'Court Booking',
  personal: 'Personal Training',
  membership: 'Membership Plan',
};

export function MemberPortal({
  open,
  initialTab = 'overview',
  profile,
  unreadCount,
  ackIds,
  onMarkRead,
  onMarkAllRead,
  onNavigateSection,
  onClose,
  onSignOut,
}: MemberPortalProps) {
  const [tab, setTab] = useState<MemberPortalTab>(initialTab);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [todaySlots, setTodaySlots] = useState<Map<string, TakenSlotRecord>>(new Map());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [receiptBooking, setReceiptBooking] = useState<BookingRecord | null>(null);

  // Filters for Bookings & Payments tabs
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | BookingStatus>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | BookingType>('all');
  const [methodFilter, setMethodFilter] = useState<'all' | 'UPI' | 'Cash'>('all');

  const todayISO = useMemo(() => getIndiaTodayISO(), []);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setMobileNavOpen(false);
    }
  }, [initialTab, open]);

  const loadData = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const [bRes, sRes] = await Promise.all([
        api.getMyBookings(),
        api.getSlots(todayISO).catch(() => ({ slots: [] as TakenSlotRecord[] })),
      ]);
      setBookings(bRes.bookings);
      const map = new Map<string, TakenSlotRecord>();
      sRes.slots.forEach((s) => map.set(s.slotKey, s));
      setTodaySlots(map);
      setReceiptBooking((prev) =>
        prev ? bRes.bookings.find((b) => b.id === prev.id) || prev : null
      );
      setLoadError('');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to sync your bookings right now.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    loadData(false);
    const timer = window.setInterval(() => loadData(false), 5000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, todayISO]);

  // Derived analytics from real member records
  const stats = useMemo(() => {
    const approved = bookings.filter((b) => b.status === 'approved');
    const pending = bookings.filter((b) => b.status === 'pending');
    const rejected = bookings.filter((b) => b.status === 'rejected');
    const totalSpent = approved.reduce((sum, b) => sum + (b.amount || 0), 0);
    const pendingAmount = pending.reduce((sum, b) => sum + (b.amount || 0), 0);
    const totalSaved = approved.reduce(
      (sum, b) => sum + Math.max(0, (b.baseAmount || b.amount) - b.amount),
      0
    );

    const upcoming = approved
      .filter((b) => b.date && b.date >= todayISO)
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''))[0];

    return {
      total: bookings.length,
      approvedCount: approved.length,
      pendingCount: pending.length,
      rejectedCount: rejected.length,
      totalSpent,
      pendingAmount,
      totalSaved,
      upcoming,
    };
  }, [bookings, todayISO]);

  // Live availability count per court for today
  const courtAvailability = useMemo(() => {
    const set = SLOTS[isWeekendDate(todayISO) ? 'weekend' : 'weekday'];
    const currentHour = new Date().getHours();
    return [1, 2, 3, 4, 5, 6].map((courtNum) => {
      const slots = courtNum <= 4 ? [...set.am, ...set.pm] : [...set.am];
      const bookable = slots.filter((s) => s.hour > currentHour);
      const openCount = bookable.filter(
        (s) => !todaySlots.has(makeSlotKey(todayISO, courtNum, s.hour))
      ).length;
      return {
        court: courtNum,
        hoursLabel: courtNum <= 4 ? 'AM & PM' : 'AM only',
        openCount,
        totalUpcoming: bookable.length,
      };
    });
  }, [todayISO, todaySlots]);

  const filteredBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (typeFilter !== 'all' && b.type !== typeFilter) return false;
      if (q) {
        const hay = [
          b.title,
          b.summary,
          b.receiptNumber || '',
          b.id,
          b.utr || '',
          b.date || '',
          b.category || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bookings, searchQuery, statusFilter, typeFilter]);

  const filteredPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bookings.filter((b) => {
      if (methodFilter !== 'all' && b.paymentMethod !== methodFilter) return false;
      if (q) {
        const hay = [
          b.receiptNumber || '',
          b.utr || '',
          b.id,
          b.title,
          b.paymentMethod,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bookings, searchQuery, methodFilter]);

  const notificationItems = useMemo(
    () => bookings.filter((b) => b.status === 'approved' || b.status === 'rejected'),
    [bookings]
  );

  const exportBookingsCSV = () => {
    downloadCSV(
      `featherstrike-bookings-${profile.memberId}.csv`,
      [
        'Reference',
        'Type',
        'Title',
        'Details',
        'Session Date',
        'Status',
        'Payment Method',
        'UTR',
        'Base Amount (INR)',
        'Discount (%)',
        'Final Amount (INR)',
        'Submitted',
      ],
      filteredBookings.map((b) => [
        b.receiptNumber || b.id,
        TYPE_LABEL[b.type],
        b.title,
        b.summary,
        b.date || '',
        STATUS_LABEL[b.status],
        b.paymentMethod,
        b.utr || '',
        b.baseAmount,
        b.discountPercent,
        b.amount,
        formatTimestamp(b.createdAt),
      ])
    );
  };

  const exportPaymentsCSV = () => {
    downloadCSV(
      `featherstrike-statement-${profile.memberId}.csv`,
      [
        'Receipt / Ref',
        'Booking',
        'Method',
        'UTR Reference',
        'Base Fee (INR)',
        'Discount Saved (INR)',
        'Net Paid (INR)',
        'Status',
        'Date',
      ],
      filteredPayments.map((b) => [
        b.receiptNumber || b.id,
        b.title,
        b.paymentMethod,
        b.utr || '',
        b.baseAmount,
        Math.max(0, (b.baseAmount || b.amount) - b.amount),
        b.amount,
        STATUS_LABEL[b.status],
        formatTimestamp(b.createdAt),
      ])
    );
  };

  const selectTab = (next: MemberPortalTab) => {
    setTab(next);
    setMobileNavOpen(false);
    setSearchQuery('');
  };

  const jumpToWebsite = (sectionId: string) => {
    onClose();
    onNavigateSection(sectionId);
  };

  if (!open) return null;

  const navItems: Array<{
    id: MemberPortalTab;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    {
      id: 'bookings',
      label: 'My Bookings',
      icon: CalendarCheck,
      badge: stats.pendingCount > 0 ? stats.pendingCount : undefined,
    },
    { id: 'payments', label: 'Payments & Receipts', icon: CreditCard },
    { id: 'id', label: 'Academy ID & Profile', icon: IdCard },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: Bell,
      badge: unreadCount > 0 ? unreadCount : undefined,
    },
  ];

  const activeTitle = navItems.find((n) => n.id === tab)?.label || 'Overview';

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col bg-[#041b33] text-white">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <button
          type="button"
          onClick={onClose}
          className="text-left cursor-pointer"
        >
          <p className="font-display text-2xl font-extrabold italic uppercase tracking-wide text-academy-lime leading-none">
            Featherstrike
          </p>
          <p className="mt-1 text-[11px] font-medium tracking-wider text-sky-300/80 uppercase">
            Member Workspace
          </p>
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="rounded-lg p-1.5 text-sky-200 hover:bg-white/10 lg:hidden cursor-pointer"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Member identity strip */}
      <div className="border-b border-white/10 px-5 py-4 flex items-center gap-3">
        <img
          src={profile.photoDataUrl}
          alt={profile.name}
          className="h-10 w-10 rounded-lg object-cover border border-academy-lime/60 shrink-0"
        />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-white">{profile.name}</p>
          <p className="truncate font-mono text-[11px] text-sky-300/90 tabular-nums">
            {profile.memberId}
          </p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectTab(item.id)}
              className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-academy-blue text-white'
                  : 'text-sky-100/80 hover:bg-white/8 hover:text-white'
              }`}
            >
              <span className="inline-flex items-center gap-2.5 truncate">
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-academy-lime' : 'text-sky-300/80'}`} />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge !== undefined && (
                <span
                  className={`font-mono text-[11px] font-bold px-1.5 py-0.5 rounded tabular-nums ${
                    active ? 'bg-academy-lime text-academy-navy' : 'bg-white/15 text-academy-lime'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}

        <div className="pt-4 mt-4 border-t border-white/10 space-y-1">
          <p className="px-3 pb-1 text-[11px] font-medium text-sky-300/60">Quick Booking</p>
          <button
            type="button"
            onClick={() => jumpToWebsite('book')}
            className="w-full flex items-center justify-between rounded-lg px-3 py-2 text-sm text-sky-100/80 hover:bg-white/8 hover:text-white cursor-pointer whitespace-nowrap"
          >
            <span>Book a Court</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-sky-300/70" />
          </button>
          <button
            type="button"
            onClick={() => jumpToWebsite('coach')}
            className="w-full flex items-center justify-between rounded-lg px-3 py-2 text-sm text-sky-100/80 hover:bg-white/8 hover:text-white cursor-pointer whitespace-nowrap"
          >
            <span>Personal Training</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-sky-300/70" />
          </button>
          <button
            type="button"
            onClick={() => jumpToWebsite('join')}
            className="w-full flex items-center justify-between rounded-lg px-3 py-2 text-sm text-sky-100/80 hover:bg-white/8 hover:text-white cursor-pointer whitespace-nowrap"
          >
            <span>Academy Plans</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-sky-300/70" />
          </button>
        </div>
      </nav>

      <div className="border-t border-white/10 p-3 space-y-1">
        <button
          type="button"
          onClick={onClose}
          className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-sky-100/90 hover:bg-white/10 hover:text-white transition cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft className="h-4 w-4 text-sky-300" />
          <span>Back to Website</span>
        </button>
        <button
          type="button"
          onClick={onSignOut}
          className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-rose-200 hover:bg-rose-500/15 hover:text-white transition cursor-pointer whitespace-nowrap"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-40 flex bg-[#f4f7fb] text-academy-navy">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:block lg:w-64 shrink-0 border-r border-slate-200">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 max-w-[82vw] h-full shadow-2xl">
            {renderSidebarContent()}
          </div>
          <div
            className="flex-1 bg-slate-950/60"
            onClick={() => setMobileNavOpen(false)}
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        {/* Top Breadcrumb Bar */}
        <header className="no-print flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 py-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-academy-navy hover:bg-slate-50 lg:hidden cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <span>Member Portal</span>
                <ChevronRight className="h-3 w-3" />
                <span className="font-medium text-academy-navy truncate">{activeTitle}</span>
              </div>
              <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-academy-navy leading-tight truncate">
                {activeTitle}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => loadData(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-academy-navy hover:bg-slate-50 transition cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-lg bg-academy-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0a3b6c] transition cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>View Website</span>
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Body */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="mx-auto max-w-6xl space-y-6">
            {loadError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {loadError}
              </div>
            )}

            {/* OVERVIEW TAB */}
            {tab === 'overview' && (
              <div className="space-y-6">
                {/* Welcome Header Band */}
                <div className="rounded-xl bg-[#041b33] p-6 text-white flex flex-col md:flex-row md:items-center justify-between gap-5">
                  <div className="flex items-center gap-4 min-w-0">
                    <img
                      src={profile.photoDataUrl}
                      alt={profile.name}
                      className="h-14 w-14 rounded-xl object-cover border-2 border-academy-lime shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs text-sky-300">
                        Verified Member · {profile.memberId}
                      </p>
                      <h3 className="font-display text-3xl font-extrabold uppercase tracking-wide text-white leading-tight truncate">
                        Welcome back, {profile.name.split(' ')[0]}
                      </h3>
                      <p className="text-xs text-sky-100/80 mt-0.5">
                        Track live booking approvals, download official receipts, and check open courts today.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => jumpToWebsite('book')}
                      className="rounded-lg bg-academy-lime px-4 py-2.5 text-xs font-bold text-academy-navy hover:bg-lime-300 transition cursor-pointer whitespace-nowrap"
                    >
                      Book a Court
                    </button>
                    <button
                      type="button"
                      onClick={() => selectTab('id')}
                      className="rounded-lg border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/20 transition cursor-pointer whitespace-nowrap"
                    >
                      Show Academy ID
                    </button>
                  </div>
                </div>

                {/* KPI Strip */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-xl border border-slate-200 bg-white p-5">
                    <p className="text-xs font-medium text-slate-500">Confirmed Bookings</p>
                    <p className="mt-2 font-mono text-3xl font-bold text-academy-navy tabular-nums">
                      {stats.approvedCount}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {stats.total} total requests submitted
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-5">
                    <p className="text-xs font-medium text-slate-500">Pending Review</p>
                    <p className="mt-2 font-mono text-3xl font-bold text-amber-600 tabular-nums">
                      {stats.pendingCount}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {stats.pendingAmount > 0
                        ? `${formatINR(stats.pendingAmount)} awaiting approval`
                        : 'All requests reviewed'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-5">
                    <p className="text-xs font-medium text-slate-500">Total Invested</p>
                    <p className="mt-2 font-mono text-3xl font-bold text-academy-blue tabular-nums">
                      {formatINR(stats.totalSpent)}
                    </p>
                    <p className="mt-1 text-xs text-emerald-700">
                      {stats.totalSaved > 0
                        ? `${formatINR(stats.totalSaved)} saved via offers`
                        : 'Approved receipts ledger'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-5">
                    <p className="text-xs font-medium text-slate-500">Next Upcoming Session</p>
                    <p className="mt-2 font-display text-2xl font-extrabold uppercase text-academy-navy leading-tight truncate">
                      {stats.upcoming ? stats.upcoming.date : 'None scheduled'}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 truncate">
                      {stats.upcoming ? stats.upcoming.title : 'Reserve a court or session'}
                    </p>
                  </div>
                </div>

                {/* Two-column workspace grid */}
                <div className="grid gap-6 lg:grid-cols-12">
                  {/* Recent Bookings Feed */}
                  <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
                    <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                      <div>
                        <h3 className="text-sm font-bold text-academy-navy">Recent Bookings</h3>
                        <p className="text-xs text-slate-500">Latest court, coaching, and membership records</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => selectTab('bookings')}
                        className="text-xs font-semibold text-academy-blue hover:underline cursor-pointer whitespace-nowrap"
                      >
                        View all
                      </button>
                    </div>

                    {loading && bookings.length === 0 ? (
                      <div className="p-8 text-center text-sm text-slate-500">
                        Loading your booking history...
                      </div>
                    ) : bookings.length === 0 ? (
                      <div className="p-8 text-center space-y-2">
                        <p className="text-sm font-semibold text-academy-navy">No bookings yet</p>
                        <p className="text-xs text-slate-500">
                          Reserve a court, book personal training, or enroll in a plan to see it here.
                        </p>
                        <button
                          type="button"
                          onClick={() => jumpToWebsite('book')}
                          className="mt-2 rounded-lg bg-academy-blue px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                        >
                          Book Your First Court
                        </button>
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {bookings.slice(0, 5).map((b) => (
                          <div
                            key={b.id}
                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50 transition"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <p className="text-sm font-semibold text-academy-navy truncate">
                                  {b.title}
                                </p>
                                <span className="text-xs text-slate-400">·</span>
                                <span
                                  className={`text-xs font-semibold ${
                                    b.status === 'approved'
                                      ? 'text-emerald-700'
                                      : b.status === 'pending'
                                      ? 'text-amber-700'
                                      : 'text-red-700'
                                  }`}
                                >
                                  {STATUS_LABEL[b.status]}
                                </span>
                              </div>
                              <p className="text-xs text-slate-500 truncate">{b.summary}</p>
                            </div>
                            <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                              <span className="font-mono text-sm font-bold text-academy-navy tabular-nums">
                                {formatINR(b.amount)}
                              </span>
                              <button
                                type="button"
                                onClick={() => setReceiptBooking(b)}
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-academy-navy hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                              >
                                {b.status === 'approved' ? 'Receipt' : 'Details'}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Live Court Availability Snapshot */}
                  <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white overflow-hidden">
                    <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                      <div>
                        <h3 className="text-sm font-bold text-academy-navy">Today&apos;s Court Snapshot</h3>
                        <p className="text-xs text-slate-500 flex items-center gap-1">
                          <CalendarDays className="h-3.5 w-3.5" />
                          <span>{todayISO}</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => jumpToWebsite('book')}
                        className="text-xs font-semibold text-academy-blue hover:underline cursor-pointer whitespace-nowrap"
                      >
                        Book now
                      </button>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {courtAvailability.map((c) => (
                        <button
                          key={c.court}
                          type="button"
                          onClick={() => jumpToWebsite('book')}
                          className="w-full flex items-center justify-between px-5 py-3 text-left hover:bg-slate-50 transition cursor-pointer"
                        >
                          <div>
                            <p className="text-sm font-semibold text-academy-navy">
                              Court {c.court}
                            </p>
                            <p className="text-xs text-slate-500">{c.hoursLabel}</p>
                          </div>
                          <div className="text-right">
                            <p
                              className={`font-mono text-xs font-bold tabular-nums ${
                                c.totalUpcoming === 0
                                  ? 'text-slate-400'
                                  : c.openCount > 0
                                  ? 'text-emerald-700'
                                  : 'text-amber-700'
                              }`}
                            >
                              {c.totalUpcoming === 0
                                ? 'Closed today'
                                : c.openCount > 0
                                ? `${c.openCount} open slot${c.openCount === 1 ? '' : 's'}`
                                : 'Fully booked'}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* BOOKINGS TAB */}
            {tab === 'bookings' && (
              <div className="space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
                  <div className="relative flex-1 max-w-md">
                    <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search court, receipt, date, UTR..."
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm text-academy-navy outline-none focus:border-academy-blue focus:bg-white"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={typeFilter}
                      onChange={(e) => setTypeFilter(e.target.value as 'all' | BookingType)}
                      aria-label="Filter by booking type"
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-academy-navy outline-none focus:border-academy-blue"
                    >
                      <option value="all">All Types</option>
                      <option value="court">Court Bookings</option>
                      <option value="personal">Personal Training</option>
                      <option value="membership">Memberships</option>
                    </select>
                    <button
                      type="button"
                      onClick={exportBookingsCSV}
                      disabled={filteredBookings.length === 0}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-academy-navy hover:bg-slate-50 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export CSV
                    </button>
                  </div>
                </div>

                {/* Status filter segmented control */}
                <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 w-fit">
                  {(['all', 'approved', 'pending', 'rejected'] as const).map((st) => {
                    const active = statusFilter === st;
                    const count =
                      st === 'all'
                        ? bookings.length
                        : bookings.filter((b) => b.status === st).length;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatusFilter(st)}
                        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-white text-academy-navy shadow-xs'
                            : 'text-slate-600 hover:text-academy-navy'
                        }`}
                      >
                        {st === 'all' ? 'All' : STATUS_LABEL[st]} ({count})
                      </button>
                    );
                  })}
                </div>

                <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  {filteredBookings.length === 0 ? (
                    <div className="p-10 text-center text-sm text-slate-500">
                      No matching bookings found.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse min-w-[680px]">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                            <th className="px-5 py-3">Booking</th>
                            <th className="px-4 py-3">Type</th>
                            <th className="px-4 py-3">Reference</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3 text-right">Amount</th>
                            <th className="px-5 py-3 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-sm">
                          {filteredBookings.map((b) => (
                            <tr key={b.id} className="hover:bg-slate-50/70 transition">
                              <td className="px-5 py-3.5 max-w-[260px]">
                                <p className="font-semibold text-academy-navy truncate">{b.title}</p>
                                <p className="text-xs text-slate-500 truncate">{b.summary}</p>
                                <p className="text-[11px] text-slate-400 mt-0.5">
                                  {formatTimestamp(b.createdAt)}
                                </p>
                              </td>
                              <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                                {TYPE_LABEL[b.type]}
                              </td>
                              <td className="px-4 py-3.5 font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
                                {b.receiptNumber || b.id.slice(0, 10)}
                              </td>
                              <td className="px-4 py-3.5 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center gap-1 text-xs font-semibold ${
                                    b.status === 'approved'
                                      ? 'text-emerald-700'
                                      : b.status === 'pending'
                                      ? 'text-amber-700'
                                      : 'text-red-700'
                                  }`}
                                >
                                  {b.status === 'approved' && <CheckCircle2 className="h-3.5 w-3.5" />}
                                  {b.status === 'pending' && <Clock className="h-3.5 w-3.5" />}
                                  {b.status === 'rejected' && <XCircle className="h-3.5 w-3.5" />}
                                  {STATUS_LABEL[b.status]}
                                </span>
                              </td>
                              <td className="px-4 py-3.5 text-right font-mono text-sm font-bold text-academy-navy tabular-nums whitespace-nowrap">
                                {formatINR(b.amount)}
                              </td>
                              <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => setReceiptBooking(b)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-academy-navy px-3 py-1.5 text-xs font-semibold text-academy-lime hover:bg-[#0a3b6c] cursor-pointer"
                                >
                                  <Receipt className="h-3 w-3" />
                                  {b.status === 'approved' ? 'Receipt' : 'Status'}
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* PAYMENTS & RECEIPTS TAB */}
            {tab === 'payments' && (
              <div className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 bg-white p-5">
                    <p className="text-xs font-medium text-slate-500">Total Paid (Approved)</p>
                    <p className="mt-1.5 font-mono text-3xl font-bold text-emerald-700 tabular-nums">
                      {formatINR(stats.totalSpent)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-5">
                    <p className="text-xs font-medium text-slate-500">Pending Verification</p>
                    <p className="mt-1.5 font-mono text-3xl font-bold text-amber-600 tabular-nums">
                      {formatINR(stats.pendingAmount)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-5">
                    <p className="text-xs font-medium text-slate-500">Total Discounts Saved</p>
                    <p className="mt-1.5 font-mono text-3xl font-bold text-academy-blue tabular-nums">
                      {formatINR(stats.totalSaved)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
                  <div className="relative flex-1 max-w-md">
                    <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search receipt #, UTR, booking..."
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm text-academy-navy outline-none focus:border-academy-blue focus:bg-white"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={methodFilter}
                      onChange={(e) => setMethodFilter(e.target.value as 'all' | 'UPI' | 'Cash')}
                      aria-label="Filter by payment method"
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-academy-navy outline-none focus:border-academy-blue"
                    >
                      <option value="all">All Methods</option>
                      <option value="UPI">UPI</option>
                      <option value="Cash">Cash</option>
                    </select>
                    <button
                      type="button"
                      onClick={exportPaymentsCSV}
                      disabled={filteredPayments.length === 0}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-academy-navy hover:bg-slate-50 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Statement CSV
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  {filteredPayments.length === 0 ? (
                    <div className="p-10 text-center text-sm text-slate-500">
                      No payment entries recorded yet.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse min-w-[680px]">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                            <th className="px-5 py-3">Receipt / Ref</th>
                            <th className="px-4 py-3">Description</th>
                            <th className="px-4 py-3">Method &amp; UTR</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3 text-right">Amount</th>
                            <th className="px-5 py-3 text-right">Receipt</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-sm">
                          {filteredPayments.map((b) => (
                            <tr key={b.id} className="hover:bg-slate-50/70 transition">
                              <td className="px-5 py-3.5 font-mono text-xs font-semibold text-academy-navy tabular-nums whitespace-nowrap">
                                {b.receiptNumber || 'Pending'}
                              </td>
                              <td className="px-4 py-3.5 max-w-[230px]">
                                <p className="font-medium text-academy-navy truncate">{b.title}</p>
                                <p className="text-[11px] text-slate-400">
                                  {formatTimestamp(b.createdAt)}
                                </p>
                              </td>
                              <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                                <span className="font-semibold text-academy-navy">{b.paymentMethod}</span>
                                {b.utr && (
                                  <span className="block font-mono text-[11px] text-slate-500 tabular-nums">
                                    UTR: {b.utr}
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3.5 text-xs font-semibold whitespace-nowrap">
                                <span
                                  className={
                                    b.status === 'approved'
                                      ? 'text-emerald-700'
                                      : b.status === 'pending'
                                      ? 'text-amber-700'
                                      : 'text-red-700'
                                  }
                                >
                                  {STATUS_LABEL[b.status]}
                                </span>
                              </td>
                              <td className="px-4 py-3.5 text-right font-mono text-sm font-bold text-academy-navy tabular-nums whitespace-nowrap">
                                {formatINR(b.amount)}
                                {b.discountPercent > 0 && (
                                  <span className="block text-[11px] font-medium text-emerald-700">
                                    -{b.discountPercent}% offer
                                  </span>
                                )}
                              </td>
                              <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => setReceiptBooking(b)}
                                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-academy-navy hover:bg-slate-100 cursor-pointer"
                                >
                                  Open
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ACADEMY ID & PROFILE TAB */}
            {tab === 'id' && (
              <div className="grid gap-6 lg:grid-cols-12 items-start">
                <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6 flex flex-col items-center">
                  <AcademyIdCard profile={profile} showPrintButton />
                </div>

                <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6 space-y-5">
                  <div>
                    <h3 className="text-base font-bold text-academy-navy">Account Profile</h3>
                    <p className="text-xs text-slate-500">
                      Registered member details used for court check-in and official receipts.
                    </p>
                  </div>

                  <dl className="divide-y divide-slate-100 text-sm">
                    <div className="flex items-center justify-between py-3 gap-4">
                      <dt className="text-slate-500">Full Name</dt>
                      <dd className="font-semibold text-academy-navy text-right">{profile.name}</dd>
                    </div>
                    <div className="flex items-center justify-between py-3 gap-4">
                      <dt className="text-slate-500">Member ID</dt>
                      <dd className="font-mono font-semibold text-academy-blue tabular-nums">{profile.memberId}</dd>
                    </div>
                    <div className="flex items-center justify-between py-3 gap-4">
                      <dt className="inline-flex items-center gap-1.5 text-slate-500">
                        <Mail className="h-3.5 w-3.5" />
                        Email
                      </dt>
                      <dd className="font-medium text-academy-navy truncate max-w-[260px]">{profile.email}</dd>
                    </div>
                    <div className="flex items-center justify-between py-3 gap-4">
                      <dt className="inline-flex items-center gap-1.5 text-slate-500">
                        <Phone className="h-3.5 w-3.5" />
                        Mobile
                      </dt>
                      <dd className="font-mono font-medium text-academy-navy tabular-nums">+91 {profile.phone}</dd>
                    </div>
                    <div className="flex items-center justify-between py-3 gap-4">
                      <dt className="inline-flex items-center gap-1.5 text-slate-500">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Verification
                      </dt>
                      <dd className="font-semibold text-emerald-700">Live Photo Verified</dd>
                    </div>
                    <div className="flex items-center justify-between py-3 gap-4">
                      <dt className="text-slate-500">Home Facility</dt>
                      <dd className="text-right font-medium text-academy-navy">{ACADEMY_CONFIG.address}</dd>
                    </div>
                  </dl>
                </div>
              </div>
            )}

            {/* NOTIFICATIONS TAB */}
            {tab === 'notifications' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-slate-500">
                    {unreadCount > 0
                      ? `${unreadCount} unread status update${unreadCount === 1 ? '' : 's'}`
                      : 'You are all caught up on booking updates.'}
                  </p>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => onMarkAllRead(notificationItems)}
                      className="text-xs font-semibold text-academy-blue hover:underline cursor-pointer"
                    >
                      Mark all as read
                    </button>
                  )}
                </div>

                {notificationItems.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                    Approval and welcome notifications will appear here once an administrator reviews your bookings.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {notificationItems.map((b) => {
                      const isUnread = !ackIds.has(`${b.id}:${b.status}`);
                      return (
                        <div
                          key={`${b.id}:${b.status}`}
                          className={`rounded-xl border bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                            isUnread ? 'border-academy-blue/50 bg-sky-50/40' : 'border-slate-200'
                          }`}
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span
                                className={`font-semibold ${
                                  b.status === 'approved' ? 'text-emerald-700' : 'text-red-700'
                                }`}
                              >
                                {b.status === 'approved'
                                  ? 'Congratulations — Booking Approved'
                                  : 'Booking Declined'}
                              </span>
                              <span className="text-slate-400">·</span>
                              <span className="text-slate-500">
                                {formatTimestamp(b.approvedAt || b.updatedAt || b.createdAt)}
                              </span>
                              {isUnread && (
                                <>
                                  <span className="text-slate-400">·</span>
                                  <span className="font-semibold text-academy-blue">New</span>
                                </>
                              )}
                            </div>
                            <p className="text-sm font-bold text-academy-navy">{b.title}</p>
                            <p className="text-xs text-slate-600">
                              {b.adminNote ||
                                (b.status === 'approved'
                                  ? 'Welcome to Featherstrike Academy! Your official receipt is ready.'
                                  : 'Your held court slots have been released. Please contact the desk for help.')}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {isUnread && (
                              <button
                                type="button"
                                onClick={() => onMarkRead(b)}
                                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                Mark Read
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                onMarkRead(b);
                                setReceiptBooking(b);
                              }}
                              className="rounded-lg bg-academy-navy px-3 py-1.5 text-xs font-semibold text-academy-lime hover:bg-[#0a3b6c] cursor-pointer whitespace-nowrap"
                            >
                              {b.status === 'approved' ? 'View Receipt' : 'View Details'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Receipt Modal inside Portal */}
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
    </div>
  );
}
