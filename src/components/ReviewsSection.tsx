import { useEffect, useMemo, useState, FormEvent } from 'react';
import { Star, CheckCircle2, AlertCircle } from 'lucide-react';
import { api } from '../lib/api';
import { formatTimestamp } from '../lib/constants';
import { ReviewRecord, UserProfile } from '../lib/types';

interface ReviewsSectionProps {
  profile: UserProfile;
}

export function ReviewsSection({ profile }: ReviewsSectionProps) {
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api
      .getReviews()
      .then((res) => {
        if (active) setReviews(res.reviews);
      })
      .catch(() => {
        // Keep empty list
      });
    return () => {
      active = false;
    };
  }, []);

  const ratingStats = useMemo(() => {
    const total = reviews.length;
    const sum = reviews.reduce((acc, r) => acc + (r.rating || 0), 0);
    const avg = total > 0 ? sum / total : 0;
    const dist = [5, 4, 3, 2, 1].map((star) => {
      const count = reviews.filter((r) => r.rating === star).length;
      const pct = total > 0 ? Math.round((count / total) * 100) : 0;
      return { star, count, pct };
    });
    return { total, avg, dist };
  }, [reviews]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSavedMsg(false);

    const cleanText = text.trim();
    if (cleanText.length < 3) {
      setError('Please write a short review before submitting.');
      return;
    }

    setSaving(true);
    try {
      const res = await api.postReview({ rating, text: cleanText });
      setReviews((prev) => [res.review, ...prev]);
      setText('');
      setRating(5);
      setSavedMsg(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post your review right now.');
    } finally {
      setSaving(false);
    }
  };

  const displayStar = hoverRating || rating;

  return (
    <section id="reviews" className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-20">
      <div className="mb-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-academy-blue">Member Testimonials</p>
          <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-tight text-academy-navy">
            Feedback and reviews
          </h2>
        </div>
        <p className="text-sm text-slate-600 max-w-md leading-relaxed">
          Verified player reviews from registered members training and playing at Featherstrike.
        </p>
      </div>

      {/* Aggregate Rating Summary */}
      {ratingStats.total > 0 && (
        <div className="mb-6 rounded-xl border border-slate-200 bg-white p-6 grid gap-6 md:grid-cols-12 items-center">
          <div className="md:col-span-4 md:border-r md:border-slate-100 md:pr-6">
            <p className="text-xs font-medium text-slate-500">Average Member Rating</p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-4xl font-bold text-academy-navy tabular-nums">
                {ratingStats.avg.toFixed(1)}
              </span>
              <span className="text-sm text-slate-400 font-mono">/ 5.0</span>
            </div>
            <div className="mt-2 flex items-center gap-0.5 text-amber-500">
              {[1, 2, 3, 4, 5].map((s) => (
                <Star
                  key={s}
                  className={`h-4 w-4 ${s <= Math.round(ratingStats.avg) ? 'fill-current' : 'text-slate-200'}`}
                />
              ))}
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              Based on {ratingStats.total} verified review{ratingStats.total === 1 ? '' : 's'}
            </p>
          </div>

          <div className="md:col-span-8 space-y-2">
            {ratingStats.dist.map((row) => (
              <div key={row.star} className="flex items-center gap-3 text-xs">
                <span className="w-12 font-mono font-semibold text-slate-600 tabular-nums shrink-0">
                  {row.star} star{row.star === 1 ? '' : 's'}
                </span>
                <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-amber-400 transition-all duration-300"
                    style={{ width: `${row.pct}%` }}
                  />
                </div>
                <span className="w-10 text-right font-mono text-slate-500 tabular-nums shrink-0">
                  {row.count}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-4"
        >
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-academy-navy">Write a Review</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Posting as <span className="font-semibold text-academy-navy">{profile.name}</span> ·{' '}
              <span className="font-mono text-academy-blue">{profile.memberId}</span>
            </p>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-700 mb-2">Your Rating</p>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onMouseEnter={() => setHoverRating(star)}
                  onMouseLeave={() => setHoverRating(0)}
                  onClick={() => setRating(star)}
                  aria-label={`Rate ${star} out of 5 stars`}
                  className="p-1 cursor-pointer transition hover:scale-110"
                >
                  <Star
                    className={`h-6 w-6 ${
                      star <= displayStar
                        ? 'text-amber-400 fill-amber-400'
                        : 'text-slate-300'
                    }`}
                  />
                </button>
              ))}
              <span className="ml-2 text-xs font-mono text-slate-500 tabular-nums">
                {rating}/5
              </span>
            </div>
          </div>

          <div>
            <label htmlFor="rv-text" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Your Experience
            </label>
            <textarea
              id="rv-text"
              rows={4}
              required
              maxLength={600}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Share feedback on the courts, lighting, coaching, or booking flow..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-academy-navy outline-none focus:border-academy-blue focus:bg-white"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {savedMsg && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Thank you — your review is now live.
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-lg bg-academy-navy px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0a3b6c] disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Posting review...' : 'Post Feedback'}
          </button>
        </form>

        <div className="lg:col-span-7 space-y-3">
          {reviews.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              No reviews yet. Be the first member to share your experience.
            </div>
          ) : (
            reviews.map((r) => (
              <article
                key={r.id}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-academy-navy text-sm">{r.name}</p>
                    <p className="text-[11px] text-slate-400">
                      Verified Member{r.createdAt ? ` · ${formatTimestamp(r.createdAt)}` : ''}
                    </p>
                  </div>
                  <div
                    className="flex items-center gap-0.5 text-amber-400 shrink-0"
                    aria-label={`${r.rating} out of 5 stars`}
                  >
                    {Array.from({ length: r.rating }).map((_, idx) => (
                      <Star key={idx} className="h-4 w-4 fill-current" />
                    ))}
                  </div>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">{r.text}</p>
              </article>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
