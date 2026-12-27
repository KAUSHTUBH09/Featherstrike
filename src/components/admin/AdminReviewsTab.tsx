import { useMemo, useState } from 'react';
import { Search, Star, Trash2 } from 'lucide-react';
import { ReviewRecord } from '../../lib/types';
import { formatTimestamp } from '../../lib/constants';
import { Tilt3D } from '../Tilt3D';

interface AdminReviewsTabProps {
  reviews: ReviewRecord[];
  busyReviewId: string | null;
  onDeleteReview: (reviewId: string) => Promise<void>;
}

export function AdminReviewsTab({
  reviews,
  busyReviewId,
  onDeleteReview,
}: AdminReviewsTabProps) {
  const [search, setSearch] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const avg =
    reviews.length > 0
      ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)
      : '—';

  const dist = [5, 4, 3, 2, 1].map((stars) => {
    const count = reviews.filter((r) => r.rating === stars).length;
    const pct = reviews.length > 0 ? Math.round((count / reviews.length) * 100) : 0;
    return { stars, count, pct };
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return reviews;
    return reviews.filter(
      (r) => r.name.toLowerCase().includes(q) || r.text.toLowerCase().includes(q)
    );
  }, [reviews, search]);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-12 perspective-1400">
        <Tilt3D maxTilt={7} scale={1.02} className="md:col-span-4 rounded-2xl">
          <div className="h-full flex flex-col justify-center items-start rounded-2xl border border-academy-lime/30 bg-gradient-to-br from-[#092b52]/92 via-[#051a36]/94 to-[#030e1f]/96 p-5 shadow-xl">
            <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-sky-200/80">
              Average Member Rating
            </p>
            <div className="mt-2 flex items-center gap-2.5">
              <span className="font-mono text-4xl font-bold text-white tabular-nums">{avg}</span>
              <Star className="h-6 w-6 fill-amber-300 text-amber-300 drop-shadow-[0_0_8px_rgba(252,211,77,0.45)]" />
            </div>
            <p className="mt-1.5 text-xs text-sky-200/70 tabular-nums">
              Based on {reviews.length} published review{reviews.length === 1 ? '' : 's'}
            </p>
          </div>
        </Tilt3D>

        <div className="md:col-span-8 flex flex-col justify-center rounded-2xl border border-white/14 bg-[#051a36]/88 p-5 shadow-xl backdrop-blur-md space-y-2.5">
          {dist.map((row) => (
            <div key={row.stars} className="flex items-center gap-3 text-xs">
              <span className="w-10 font-mono font-semibold text-sky-100 tabular-nums">
                {row.stars} ★
              </span>
              <div className="flex-1 h-2.5 rounded-full bg-[#030f22] border border-white/8 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-400 to-academy-lime shadow-[0_0_12px_rgba(216,255,62,0.28)] transition-all duration-500"
                  style={{ width: `${row.pct}%` }}
                />
              </div>
              <span className="w-10 text-right font-mono text-sky-200/75 tabular-nums">
                {row.count}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-white/14 bg-[#051a36]/88 p-4 shadow-xl backdrop-blur-md">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-sky-300/60" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search reviews by member name or comment..."
            className="w-full rounded-xl border border-white/15 bg-[#030f22]/90 pl-9 pr-3 py-2 text-xs text-white placeholder:text-sky-200/40 outline-none focus:border-academy-lime"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/20 bg-[#051a36]/70 p-12 text-center text-sm text-sky-200/70 backdrop-blur-md">
          No reviews found.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((r) => (
            <div
              key={r.id}
              className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 rounded-2xl border border-white/14 bg-[#051a36]/88 p-4 shadow-xl backdrop-blur-md hover:border-white/24 transition"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-white">{r.name}</span>
                  <span className="text-sky-300/40">·</span>
                  <span className="inline-flex items-center gap-0.5 text-amber-300">
                    {Array.from({ length: r.rating }).map((_, idx) => (
                      <Star key={idx} className="h-3.5 w-3.5 fill-amber-300" />
                    ))}
                  </span>
                  <span className="text-sky-300/40">·</span>
                  <span className="text-sky-200/60 tabular-nums">{formatTimestamp(r.createdAt)}</span>
                </div>
                <p className="text-sm text-sky-100/90 leading-relaxed">{r.text}</p>
              </div>

              <div className="shrink-0 flex items-center gap-2">
                {confirmId === r.id ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setConfirmId(null)}
                      className="rounded-lg border border-white/18 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-sky-100 hover:bg-white/10 transition cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={busyReviewId === r.id}
                      onClick={async () => {
                        await onDeleteReview(r.id);
                        setConfirmId(null);
                      }}
                      className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50 transition cursor-pointer"
                    >
                      {busyReviewId === r.id ? 'Removing...' : 'Confirm Delete'}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmId(r.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/35 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/20 hover:border-red-400/60 transition cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
