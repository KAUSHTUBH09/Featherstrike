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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search members by name, email, phone, or Member ID..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs text-slate-900 outline-none focus:border-academy-blue focus:bg-white"
          />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'newest' | 'spent' | 'bookings')}
            aria-label="Sort members"
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-700 outline-none focus:border-academy-blue"
          >
            <option value="newest">Newest first</option>
            <option value="spent">Highest spent</option>
            <option value="bookings">Most bookings</option>
          </select>
          <button
            type="button"
            onClick={handleExport}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
          No registered members found.
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-2.5 px-4">Member</th>
                  <th className="py-2.5 px-4">Contact</th>
                  <th className="py-2.5 px-4 text-right">Bookings</th>
                  <th className="py-2.5 px-4 text-right">Total Spent</th>
                  <th className="py-2.5 px-4">Joined</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filtered.map((m) => (
                  <tr key={m.userId} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <img
                          src={m.photoDataUrl}
                          alt={m.name}
                          className="h-9 w-9 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">{m.name}</p>
                          <p className="font-mono text-[11px] text-academy-blue">{m.memberId}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-4">
                      <p className="text-slate-700 truncate max-w-[200px]">{m.email}</p>
                      <p className="font-mono text-[11px] text-slate-500 flex items-center gap-1">
                        <Phone className="h-3 w-3" />
                        +91 {m.phone}
                      </p>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      {m.bookingCount}
                      {(m.pendingCount ?? 0) > 0 && (
                        <span className="ml-1.5 text-[10px] font-sans font-semibold text-amber-700">
                          ({m.pendingCount} pending)
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatINR(m.totalSpent ?? 0)}
                    </td>
                    <td className="py-2.5 px-4 text-slate-500 tabular-nums whitespace-nowrap">
                      {formatTimestamp(m.createdAt)}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelected(m)}
                        className="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-academy-navy hover:bg-slate-100 cursor-pointer"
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

      {/* Member Detail Drawer Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-end bg-slate-950/60 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={selected.photoDataUrl}
                  alt={selected.name}
                  className="h-12 w-12 rounded-xl object-cover border border-slate-200 shrink-0"
                />
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 truncate">{selected.name}</h3>
                  <p className="font-mono text-xs text-academy-blue">{selected.memberId}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close member details"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-lg border border-slate-200 p-3">
                  <p className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {selected.bookingCount}
                  </p>
                  <p className="text-[11px] text-slate-500">Bookings</p>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <p className="font-mono text-lg font-bold text-emerald-700 tabular-nums">
                    {selected.approvedCount ?? 0}
                  </p>
                  <p className="text-[11px] text-slate-500">Approved</p>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <p className="font-mono text-lg font-bold text-academy-blue tabular-nums">
                    {formatINR(selected.totalSpent ?? 0)}
                  </p>
                  <p className="text-[11px] text-slate-500">Spent</p>
                </div>
              </div>

              <div className="space-y-1 text-xs text-slate-600 border-t border-slate-100 pt-4">
                <p>
                  <strong className="text-slate-800">Email:</strong> {selected.email}
                </p>
                <p>
                  <strong className="text-slate-800">Phone:</strong>{' '}
                  <span className="font-mono">+91 {selected.phone}</span>
                </p>
                <p>
                  <strong className="text-slate-800">Joined:</strong>{' '}
                  {formatTimestamp(selected.createdAt)}
                </p>
              </div>

              <div className="space-y-2.5 border-t border-slate-100 pt-4">
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Booking History ({selectedBookings.length})
                </h4>
                {selectedBookings.length === 0 ? (
                  <p className="text-xs text-slate-500">No bookings submitted yet.</p>
                ) : (
                  selectedBookings.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-lg border border-slate-200 p-3 space-y-1 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">{b.title}</span>
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          {formatINR(b.amount)}
                        </span>
                      </div>
                      <p className="text-slate-600">{b.summary}</p>
                      <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-slate-500">
                        <span className="capitalize font-semibold">{b.status} · {b.paymentMethod}</span>
                        {b.status === 'approved' && (
                          <button
                            type="button"
                            onClick={() => onViewReceipt(b)}
                            className="font-semibold text-academy-blue hover:underline cursor-pointer"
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
