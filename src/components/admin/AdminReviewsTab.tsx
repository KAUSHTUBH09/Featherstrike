import { useMemo, useState } from 'react';
import { Search, Star, Trash2 } from 'lucide-react';
import { ReviewRecord } from '../../lib/types';
import { formatTimestamp } from '../../lib/constants';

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
      <div className="grid gap-4 md:grid-cols-12 rounded-xl border border-slate-200 bg-white p-5">
        <div className="md:col-span-4 flex flex-col justify-center items-start md:border-r md:border-slate-100 md:pr-6">
          <p className="text-xs font-medium text-slate-500">Average Member Rating</p>
          <div className="mt-1 flex items-center gap-2">
            <span className="font-mono text-4xl font-bold text-slate-900 tabular-nums">{avg}</span>
            <Star className="h-6 w-6 fill-amber-400 text-amber-400" />
          </div>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Based on {reviews.length} published review{reviews.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="md:col-span-8 space-y-1.5">
          {dist.map((row) => (
            <div key={row.stars} className="flex items-center gap-3 text-xs">
              <span className="w-10 font-mono text-slate-600 tabular-nums">{row.stars} ★</span>
              <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full rounded-full bg-amber-400" style={{ width: `${row.pct}%` }} />
              </div>
              <span className="w-8 text-right font-mono text-slate-500 tabular-nums">
                {row.count}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search reviews by member name or comment..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs text-slate-900 outline-none focus:border-academy-blue focus:bg-white"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
          No reviews found.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((r) => (
            <div
              key={r.id}
              className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-slate-900">{r.name}</span>
                  <span className="text-slate-400">·</span>
                  <span className="inline-flex items-center gap-0.5 text-amber-500">
                    {Array.from({ length: r.rating }).map((_, idx) => (
                      <Star key={idx} className="h-3.5 w-3.5 fill-amber-400" />
                    ))}
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-500 tabular-nums">{formatTimestamp(r.createdAt)}</span>
                </div>
                <p className="text-sm text-slate-700 leading-relaxed">{r.text}</p>
              </div>

              <div className="shrink-0 flex items-center gap-2">
                {confirmId === r.id ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setConfirmId(null)}
                      className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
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
                      className="rounded-md bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                    >
                      {busyReviewId === r.id ? 'Removing...' : 'Confirm Delete'}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmId(r.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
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
