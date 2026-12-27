import { useEffect, useState } from 'react';
import { Calendar, RefreshCw } from 'lucide-react';
import { api } from '../../lib/api';
import { SLOTS, formatSlotLabel, isWeekendDate, makeSlotKey } from '../../lib/constants';
import { AdminSlotDetail } from '../../lib/types';
import { Tilt3D } from '../Tilt3D';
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
      {/* 3D Occupancy Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 perspective-1400">
        <Tilt3D maxTilt={7} scale={1.02} className="rounded-2xl">
          <div className="h-full rounded-2xl border border-academy-lime/35 bg-gradient-to-br from-[#092b52]/92 via-[#051a36]/94 to-[#030e1f]/96 p-4 shadow-xl">
            <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-sky-200/80">
              Occupancy
            </p>
            <p className="mt-1.5 font-mono text-2xl font-bold text-academy-lime tabular-nums">
              {occupancyPct}%
            </p>
            <p className="mt-0.5 text-[11px] text-sky-200/65">
              {weekend ? 'Weekend pricing' : 'Weekday pricing'}
            </p>
          </div>
        </Tilt3D>

        <Tilt3D maxTilt={7} scale={1.02} className="rounded-2xl">
          <div className="h-full rounded-2xl border border-emerald-400/30 bg-gradient-to-br from-[#062c22]/85 via-[#051a36]/94 to-[#030e1f]/96 p-4 shadow-xl">
            <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-emerald-200/80">
              Free Slots
            </p>
            <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-300 tabular-nums">
              {freeCount}
            </p>
            <p className="mt-0.5 text-[11px] text-emerald-200/60 tabular-nums">
              of {totalSlots} total
            </p>
          </div>
        </Tilt3D>

        <Tilt3D maxTilt={7} scale={1.02} className="rounded-2xl">
          <div className="h-full rounded-2xl border border-amber-400/30 bg-gradient-to-br from-[#2b2109]/85 via-[#051a36]/94 to-[#030e1f]/96 p-4 shadow-xl">
            <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-200/80">
              Pending
            </p>
            <p className="mt-1.5 font-mono text-2xl font-bold text-amber-300 tabular-nums">
              {pendingCount}
            </p>
            <p className="mt-0.5 text-[11px] text-amber-200/60">Awaiting review</p>
          </div>
        </Tilt3D>

        <Tilt3D maxTilt={7} scale={1.02} className="rounded-2xl">
          <div className="h-full rounded-2xl border border-sky-400/30 bg-gradient-to-br from-[#07264d]/92 via-[#051a36]/94 to-[#030e1f]/96 p-4 shadow-xl">
            <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-sky-200/80">
              Booked
            </p>
            <p className="mt-1.5 font-mono text-2xl font-bold text-sky-300 tabular-nums">
              {approvedCount}
            </p>
            <p className="mt-0.5 text-[11px] text-sky-200/60">Confirmed courts</p>
          </div>
        </Tilt3D>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-white/14 bg-[#051a36]/88 p-4 shadow-xl backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-sky-100">
            <Calendar className="h-4 w-4 text-academy-lime" />
            <span>Schedule Date</span>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-xl border border-white/15 bg-[#030f22]/90 px-3 py-1.5 font-mono text-xs text-white outline-none focus:border-academy-lime [color-scheme:dark]"
            />
          </label>
          <span className="text-xs text-sky-200/70">
            {weekend ? 'Weekend schedule' : 'Weekday schedule'} ·{' '}
            <strong className="font-mono text-white tabular-nums">{totalSlots}</strong> court-hours
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-sky-200/80">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm border border-emerald-400/60 bg-emerald-500/20" />
            Free
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm border border-amber-400/70 bg-amber-500/25" />
            Pending
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm border border-sky-400/70 bg-sky-500/25" />
            Booked
          </span>
          <button
            type="button"
            onClick={() => loadSlots(date)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#030f22]/90 px-3 py-1.5 text-xs font-semibold text-sky-100 hover:border-academy-lime/60 hover:text-academy-lime transition cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-400/40 bg-red-950/60 px-4 py-3 text-xs text-red-200 backdrop-blur-md">
          {error}
        </div>
      )}

      {/* Illuminated 6-Court Matrix */}
      <div className="rounded-2xl border border-white/14 bg-[#051a36]/88 shadow-xl backdrop-blur-md overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left">
            <thead>
              <tr className="border-b border-white/10 bg-[#031024]/75 text-[11px] font-mono font-bold uppercase tracking-wider text-sky-300/85">
                <th className="py-3.5 px-4 w-48">Time Slot</th>
                {[1, 2, 3, 4, 5, 6].map((c) => (
                  <th key={c} className="py-3.5 px-3 text-center">
                    Court {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8 text-xs">
              {defs.map((def) => (
                <tr key={def.hour} className="hover:bg-white/[0.02] transition">
                  <td className="py-3 px-4 font-mono font-semibold text-white whitespace-nowrap">
                    <span>{formatSlotLabel(def.hour, def.hours)}</span>
                    {def.multiplier > 1 && (
                      <span className="ml-2 rounded-md border border-academy-lime/35 bg-academy-lime/10 px-1.5 py-0.5 text-[10px] font-bold text-academy-lime">
                        {def.multiplier}x
                      </span>
                    )}
                  </td>
                  {[1, 2, 3, 4, 5, 6].map((court) => {
                    const rec = slotMap.get(makeSlotKey(date, court, def.hour));
                    if (!rec) {
                      return (
                        <td key={court} className="p-2">
                          <div className="rounded-xl border border-dashed border-emerald-400/30 bg-emerald-500/[0.07] px-2 py-2.5 text-center text-[11px] font-semibold text-emerald-300/85">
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
                          className={`w-full rounded-xl border px-2.5 py-2 text-left transition transform hover:-translate-y-0.5 cursor-pointer ${
                            isApproved
                              ? 'border-sky-400/45 bg-gradient-to-br from-sky-500/22 to-blue-900/35 text-white hover:border-sky-300 hover:shadow-[0_0_18px_rgba(56,189,248,0.22)]'
                              : 'border-amber-400/50 bg-gradient-to-br from-amber-500/22 to-amber-950/40 text-amber-100 hover:border-amber-300 hover:shadow-[0_0_18px_rgba(251,191,36,0.2)]'
                          }`}
                        >
                          <p className="truncate font-semibold text-[11px]">{rec.userName}</p>
                          <p
                            className={`truncate font-mono text-[10px] tabular-nums mt-0.5 ${
                              isApproved ? 'text-sky-200/85' : 'text-amber-300/90'
                            }`}
                          >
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
