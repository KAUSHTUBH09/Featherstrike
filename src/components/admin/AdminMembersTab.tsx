import { useMemo, useState } from 'react';
import { Download, Phone, Search, X } from 'lucide-react';
import { AdminMemberSummary, BookingRecord } from '../../lib/types';
import { formatTimestamp } from '../../lib/constants';
import { downloadCSV, formatINR } from './adminUtils';

interface AdminMembersTabProps {
  members: AdminMemberSummary[];
  bookings: BookingRecord[];
  onViewReceipt: (booking: BookingRecord) => void;
}

export function AdminMembersTab({ members, bookings, onViewReceipt }: AdminMembersTabProps) {
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'spent' | 'bookings'>('newest');
  const [selected, setSelected] = useState<AdminMemberSummary | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = members.filter((m) => {
      if (!q) return true;
      return [m.name, m.email, m.phone, m.memberId].some((v) => v.toLowerCase().includes(q));
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'spent') return (b.totalSpent ?? 0) - (a.totalSpent ?? 0);
      if (sortBy === 'bookings') return b.bookingCount - a.bookingCount;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
  }, [members, search, sortBy]);

  const selectedBookings = useMemo(() => {
    if (!selected) return [];
    return bookings.filter((b) => b.userId === selected.userId);
  }, [selected, bookings]);

  const handleExport = () => {
    downloadCSV(
      `featherstrike-members-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Member ID', 'Name', 'Email', 'Phone', 'Bookings', 'Approved', 'Pending', 'Total Spent (INR)', 'Joined At'],
      filtered.map((m) => [
        m.memberId,
        m.name,
        m.email,
        m.phone,
        m.bookingCount,
        m.approvedCount ?? 0,
        m.pendingCount ?? 0,
        m.totalSpent ?? 0,
        m.createdAt || '',
      ])
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-white/14 bg-[#051a36]/88 p-4 shadow-xl backdrop-blur-md">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-sky-300/60" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search members by name, email, phone, or Member ID..."
            className="w-full rounded-xl border border-white/15 bg-[#030f22]/90 pl-9 pr-3 py-2 text-xs text-white placeholder:text-sky-200/40 outline-none focus:border-academy-lime"
          />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'newest' | 'spent' | 'bookings')}
            aria-label="Sort members"
            className="rounded-xl border border-white/15 bg-[#030f22]/90 px-3 py-2 text-xs font-medium text-sky-100 outline-none focus:border-academy-lime [color-scheme:dark]"
          >
            <option value="newest">Newest first</option>
            <option value="spent">Highest spent</option>
            <option value="bookings">Most bookings</option>
          </select>
          <button
            type="button"
            onClick={handleExport}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-academy-lime/35 bg-academy-lime/12 px-3 py-2 text-xs font-semibold text-academy-lime hover:bg-academy-lime hover:text-academy-navy transition disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/20 bg-[#051a36]/70 p-12 text-center text-sm text-sky-200/70 backdrop-blur-md">
          No registered members found.
        </div>
      ) : (
        <div className="rounded-2xl border border-white/14 bg-[#051a36]/88 shadow-xl backdrop-blur-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 bg-[#031024]/75 text-[11px] font-mono font-bold uppercase tracking-wider text-sky-300/85">
                  <th className="py-3 px-4">Member</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4 text-right">Bookings</th>
                  <th className="py-3 px-4 text-right">Total Spent</th>
                  <th className="py-3 px-4">Joined</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8 text-xs">
                {filtered.map((m) => (
                  <tr key={m.userId} className="hover:bg-white/[0.04] transition">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={m.photoDataUrl}
                          alt={m.name}
                          className="h-9 w-9 rounded-xl object-cover border border-white/20 shrink-0 shadow-md"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-white truncate">{m.name}</p>
                          <p className="font-mono text-[11px] text-sky-300">{m.memberId}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-sky-100/90 truncate max-w-[200px]">{m.email}</p>
                      <p className="font-mono text-[11px] text-sky-200/60 flex items-center gap-1 mt-0.5">
                        <Phone className="h-3 w-3 text-sky-300/70" />
                        +91 {m.phone}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-white whitespace-nowrap">
                      {m.bookingCount}
                      {(m.pendingCount ?? 0) > 0 && (
                        <span className="ml-1.5 text-[10px] font-sans font-semibold text-amber-300">
                          ({m.pendingCount} pending)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-academy-lime tabular-nums whitespace-nowrap">
                      {formatINR(m.totalSpent ?? 0)}
                    </td>
                    <td className="py-3 px-4 text-sky-200/65 tabular-nums whitespace-nowrap">
                      {formatTimestamp(m.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelected(m)}
                        className="rounded-lg border border-white/18 bg-white/5 px-3 py-1.5 text-[11px] font-semibold text-sky-100 hover:border-academy-lime/60 hover:bg-academy-lime/15 hover:text-academy-lime transition cursor-pointer"
                      >
                        History
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Member Detail Slide-Over Drawer */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-end bg-[#020b18]/78 backdrop-blur-sm"
          onClick={() => setSelected(null)}
        >
          <div
            className="flex h-full w-full max-w-md flex-col border-l border-white/15 bg-gradient-to-b from-[#072042] via-[#051a36] to-[#030e20] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-white/10 px-5 py-4 bg-[#031024]/55">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={selected.photoDataUrl}
                  alt={selected.name}
                  className="h-12 w-12 rounded-xl object-cover border border-academy-lime/40 shrink-0 shadow-lg"
                />
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-white truncate">{selected.name}</h3>
                  <p className="font-mono text-xs text-academy-lime">{selected.memberId}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close member details"
                className="rounded-xl border border-white/10 bg-white/5 p-1.5 text-sky-200 hover:bg-white/15 hover:text-white transition cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-xl border border-white/12 bg-[#030f22]/75 p-3">
                  <p className="font-mono text-lg font-bold text-white tabular-nums">
                    {selected.bookingCount}
                  </p>
                  <p className="text-[11px] text-sky-200/70">Bookings</p>
                </div>
                <div className="rounded-xl border border-emerald-400/28 bg-emerald-500/[0.08] p-3">
                  <p className="font-mono text-lg font-bold text-emerald-300 tabular-nums">
                    {selected.approvedCount ?? 0}
                  </p>
                  <p className="text-[11px] text-emerald-200/75">Approved</p>
                </div>
                <div className="rounded-xl border border-academy-lime/30 bg-academy-lime/[0.08] p-3">
                  <p className="font-mono text-lg font-bold text-academy-lime tabular-nums">
                    {formatINR(selected.totalSpent ?? 0)}
                  </p>
                  <p className="text-[11px] text-sky-200/75">Spent</p>
                </div>
              </div>

              <div className="space-y-1.5 text-xs text-sky-200/80 border-t border-white/10 pt-4">
                <p>
                  <strong className="text-white">Email:</strong> {selected.email}
                </p>
                <p>
                  <strong className="text-white">Phone:</strong>{' '}
                  <span className="font-mono text-sky-100">+91 {selected.phone}</span>
                </p>
                <p>
                  <strong className="text-white">Joined:</strong>{' '}
                  {formatTimestamp(selected.createdAt)}
                </p>
              </div>

              <div className="space-y-2.5 border-t border-white/10 pt-4">
                <h4 className="text-[11px] font-mono font-bold uppercase tracking-wider text-sky-300/80">
                  Booking History ({selectedBookings.length})
                </h4>
                {selectedBookings.length === 0 ? (
                  <p className="text-xs text-sky-200/60">No bookings submitted yet.</p>
                ) : (
                  selectedBookings.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-xl border border-white/12 bg-[#030f22]/70 p-3.5 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white">{b.title}</span>
                        <span className="font-mono font-bold text-academy-lime tabular-nums">
                          {formatINR(b.amount)}
                        </span>
                      </div>
                      <p className="text-sky-200/75">{b.summary}</p>
                      <div className="flex items-center justify-between gap-2 pt-1 text-[11px]">
                        <span
                          className={`capitalize font-semibold ${
                            b.status === 'approved'
                              ? 'text-emerald-300'
                              : b.status === 'pending'
                              ? 'text-amber-300'
                              : 'text-red-300'
                          }`}
                        >
                          {b.status} · {b.paymentMethod}
                        </span>
                        {b.status === 'approved' && (
                          <button
                            type="button"
                            onClick={() => onViewReceipt(b)}
                            className="font-semibold text-sky-300 hover:text-academy-lime hover:underline cursor-pointer"
                          >
                            View Receipt
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
