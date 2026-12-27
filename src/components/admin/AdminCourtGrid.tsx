import { useEffect, useState } from 'react';
import { Calendar, RefreshCw } from 'lucide-react';
import { api } from '../../lib/api';
import { SLOTS, formatSlotLabel, isWeekendDate, makeSlotKey } from '../../lib/constants';
import { AdminSlotDetail } from '../../lib/types';
import { formatINR, getIndiaTodayISO } from './adminUtils';

interface AdminCourtGridProps {
  refreshKey: number;
  onSelectBooking: (bookingId: string) => void;
}

export function AdminCourtGrid({ refreshKey, onSelectBooking }: AdminCourtGridProps) {
  const [date, setDate] = useState<string>(() => getIndiaTodayISO());
  const [slots, setSlots] = useState<AdminSlotDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadSlots = async (targetDate: string) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getAdminSlots(targetDate);
      setSlots(res.slots);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load court schedule.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSlots(date);
  }, [date, refreshKey]);

  const weekend = isWeekendDate(date);
  const defs = [...SLOTS[weekend ? 'weekend' : 'weekday'].am, ...SLOTS[weekend ? 'weekend' : 'weekday'].pm];
  const slotMap = new Map(slots.map((s) => [s.slotKey, s]));

  const totalSlots = defs.length * 6;
  const approvedCount = slots.filter((s) => s.status === 'approved').length;
  const pendingCount = slots.filter((s) => s.status === 'pending').length;
  const freeCount = Math.max(0, totalSlots - approvedCount - pendingCount);
  const occupancyPct = totalSlots > 0 ? Math.round(((approvedCount + pendingCount) / totalSlots) * 100) : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
            <Calendar className="h-4 w-4 text-academy-blue" />
            <span>Schedule Date</span>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 outline-none focus:border-academy-blue"
            />
          </label>
          <span className="text-xs text-slate-500">
            {weekend ? 'Weekend schedule' : 'Weekday schedule'} · Occupancy{' '}
            <strong className="font-mono text-slate-900 tabular-nums">{occupancyPct}%</strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 tabular-nums">
          <span>
            <strong className="text-emerald-700">{freeCount}</strong> Free
          </span>
          <span>
            <strong className="text-amber-700">{pendingCount}</strong> Pending
          </span>
          <span>
            <strong className="text-academy-blue">{approvedCount}</strong> Booked
          </span>
          <button
            type="button"
            onClick={() => loadSlots(date)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4 w-44">Time Slot</th>
                {[1, 2, 3, 4, 5, 6].map((c) => (
                  <th key={c} className="py-3 px-3 text-center">
                    Court {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {defs.map((def) => (
                <tr key={def.hour}>
                  <td className="py-3 px-4 font-mono font-semibold text-slate-800 whitespace-nowrap">
                    {formatSlotLabel(def.hour, def.hours)}
                    {def.multiplier > 1 && (
                      <span className="ml-1.5 text-[10px] font-normal text-slate-500">
                        {def.multiplier}x
                      </span>
                    )}
                  </td>
                  {[1, 2, 3, 4, 5, 6].map((court) => {
                    const rec = slotMap.get(makeSlotKey(date, court, def.hour));
                    if (!rec) {
                      return (
                        <td key={court} className="p-2">
                          <div className="rounded-lg border border-dashed border-emerald-200 bg-emerald-50/50 px-2 py-2.5 text-center text-[11px] font-medium text-emerald-700">
                            Available
                          </div>
                        </td>
                      );
                    }
                    const isApproved = rec.status === 'approved';
                    return (
                      <td key={court} className="p-2">
                        <button
                          type="button"
                          onClick={() => onSelectBooking(rec.bookingId)}
                          className={`w-full rounded-lg border px-2 py-2 text-left transition cursor-pointer ${
                            isApproved
                              ? 'border-sky-300 bg-sky-50 text-academy-navy hover:bg-sky-100'
                              : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                          }`}
                        >
                          <p className="truncate font-semibold text-[11px]">{rec.userName}</p>
                          <p className="truncate font-mono text-[10px] opacity-80 tabular-nums">
                            {isApproved ? 'Booked' : 'Pending'} · {formatINR(rec.amount)}
                          </p>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
