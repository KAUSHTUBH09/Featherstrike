import { useEffect, useMemo, useState, FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  MessageSquareQuote,
  Send,
  Star,
} from 'lucide-react';
import { api } from '../lib/api';
import { ReviewRecord, UserProfile } from '../lib/types';
import { Reveal3D } from './Reveal3D';
import { Tilt3D } from './Tilt3D';

interface ReviewsSectionProps {
  profile: UserProfile;
}

const RATING_LABELS: Record<number, string> = {
  5: 'Excellent',
  4: 'Great',
  3: 'Good',
  2: 'Needs work',
  1: 'Poor',
};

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

  const averageRating = useMemo(() => {
    if (!reviews.length) return null;
    const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
    return (sum / reviews.length).toFixed(1);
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

  const activeStar = hoverRating || rating;

  return (
    <Reveal3D>
      <section id="reviews" className="mx-auto max-w-6xl px-4 py-16 sm:py-20 overflow-x-clip">
        {/* Dramatic 3D Header */}
        <div className="mb-9 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <p className="font-mono text-xs sm:text-sm font-bold tracking-[0.26em] uppercase text-academy-lime drop-shadow-[0_0_16px_rgba(216,255,62,0.45)]">
              Verified Member Voices
            </p>
            <h2 className="font-display text-4xl sm:text-6xl font-extrabold uppercase tracking-tight text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.6)] leading-[0.95]">
              Feedback &amp; Reviews
            </h2>
            <p className="text-sm sm:text-base text-sky-100/85 leading-relaxed">
              Real experiences from players and athletes training across our six courts.
            </p>
          </div>

          {/* Live Rating Summary Badge */}
          <div className="rounded-2xl border border-academy-lime/35 bg-[#051a36]/94 px-5 py-3.5 text-white shadow-xl flex items-center gap-4 shrink-0">
            <div>
              <p className="font-display text-4xl font-extrabold italic text-academy-lime leading-none tabular-nums">
                {averageRating ?? '—'}
              </p>
              <p className="text-[10px] font-mono uppercase tracking-wider text-sky-300/80 mt-1">
                {reviews.length} {reviews.length === 1 ? 'Review' : 'Reviews'}
              </p>
            </div>
            <div className="flex items-center gap-0.5 text-amber-400">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star
                  key={i}
                  className={`h-4.5 w-4.5 ${
                    averageRating && i < Math.round(Number(averageRating))
                      ? 'fill-current'
                      : 'text-white/20'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {/* LEFT: 3D Review Composer */}
          <Tilt3D maxTilt={4} scale={1.01} className="lg:col-span-5 rounded-3xl">
            <form
              onSubmit={handleSubmit}
              className="rounded-3xl border border-white/15 bg-[#051a36]/94 p-6 shadow-2xl text-white space-y-5"
            >
              <div className="flex items-center gap-3 pb-4 border-b border-white/10">
                <img
                  src={profile.photoDataUrl}
                  alt={profile.name}
                  className="h-11 w-11 rounded-xl object-cover border border-academy-lime/40 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-[10px] font-mono uppercase tracking-widest text-sky-300/80">
                    Posting As
                  </p>
                  <p className="text-sm font-bold text-white truncate">
                    {profile.name}{' '}
                    <span className="font-mono text-xs text-academy-lime">({profile.memberId})</span>
                  </p>
                </div>
              </div>

              {/* Interactive Clickable Star Rating */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold uppercase tracking-wide text-sky-200">
                    Your Rating
                  </span>
                  <span className="font-mono font-bold text-academy-lime">
                    {activeStar}/5 · {RATING_LABELS[activeStar]}
                  </span>
                </div>
                <div
                  className="flex items-center gap-2 rounded-2xl border border-white/10 bg-[#041428] px-4 py-3"
                  onMouseLeave={() => setHoverRating(0)}
                  role="radiogroup"
                  aria-label="Star rating"
                >
                  {[1, 2, 3, 4, 5].map((starVal) => (
                    <button
                      key={starVal}
                      type="button"
                      onClick={() => setRating(starVal)}
                      onMouseEnter={() => setHoverRating(starVal)}
                      aria-label={`Rate ${starVal} out of 5 stars`}
                      aria-pressed={rating === starVal}
                      className="transition-transform duration-150 hover:scale-125 cursor-pointer"
                    >
                      <Star
                        className={`h-7 w-7 transition-colors ${
                          starVal <= activeStar
                            ? 'text-academy-lime fill-academy-lime drop-shadow-[0_0_10px_rgba(216,255,62,0.5)]'
                            : 'text-white/25'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="rv-text" className="font-bold uppercase tracking-wide text-sky-200">
                    Your Feedback
                  </label>
                  <span className="font-mono text-[10px] text-sky-300/70 tabular-nums">
                    {text.length}/600
                  </span>
                </div>
                <textarea
                  id="rv-text"
                  rows={4}
                  required
                  maxLength={600}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="How were the courts, lighting, coaching, and atmosphere?"
                  className="w-full rounded-2xl border border-white/20 bg-[#041428] px-4 py-3 text-sm text-white placeholder:text-sky-200/40 outline-none focus:border-academy-lime resize-none"
                />
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-red-400/40 bg-red-500/15 px-3.5 py-2.5 text-xs text-red-200">
                  <AlertCircle className="h-4 w-4 shrink-0 text-red-300 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {savedMsg && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-medium text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 text-emerald-300 shrink-0" />
                  Thank you — your review is now live.
                </div>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-academy-lime px-5 py-3.5 text-sm font-extrabold text-academy-navy transition hover:bg-lime-300 disabled:opacity-60 cursor-pointer shadow-[0_0_24px_rgba(216,255,62,0.28)]"
              >
                <Send className="h-4 w-4" />
                {saving ? 'Posting Review...' : 'Post Feedback'}
              </button>
            </form>
          </Tilt3D>

          {/* RIGHT: 3D Tilting Reviews Wall */}
          <div className="lg:col-span-7 space-y-4">
            {reviews.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-white/25 bg-[#051a36]/75 p-12 text-center space-y-2 text-sky-200/80">
                <MessageSquareQuote className="mx-auto h-9 w-9 text-academy-lime/70" />
                <p className="font-display text-2xl font-bold uppercase text-white">
                  No reviews yet
                </p>
                <p className="text-sm">Be the first member to share your experience on court.</p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {reviews.map((r) => {
                  const initial = (r.name || 'M').trim().charAt(0).toUpperCase();
                  return (
                    <Tilt3D key={r.id} maxTilt={6} scale={1.02} className="rounded-2xl h-full">
                      <div className="relative h-full overflow-hidden rounded-2xl border border-white/15 bg-[#051a36]/92 p-5 text-white shadow-xl flex flex-col justify-between gap-4">
                        <MessageSquareQuote
                          aria-hidden="true"
                          className="pointer-events-none absolute -right-2 -top-2 h-16 w-16 text-white/[0.04]"
                        />
                        <div className="relative space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div
                              className="flex items-center gap-0.5 text-amber-400"
                              aria-label={`${r.rating} out of 5 stars`}
                            >
                              {Array.from({ length: 5 }).map((_, idx) => (
                                <Star
                                  key={idx}
                                  className={`h-3.5 w-3.5 ${
                                    idx < r.rating ? 'fill-current' : 'text-white/20'
                                  }`}
                                />
                              ))}
                            </div>
                            <span className="font-mono text-[10px] font-bold text-academy-lime">
                              {r.rating}.0
                            </span>
                          </div>
                          <p className="text-sm text-sky-100/90 leading-relaxed">“{r.text}”</p>
                        </div>

                        <div className="relative pt-3 border-t border-white/10 flex items-center gap-2.5">
                          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-academy-lime/40 bg-academy-lime/15 font-display text-lg font-extrabold text-academy-lime shrink-0">
                            {initial}
                          </span>
                          <div className="min-w-0">
                            <p className="font-bold text-sm text-white truncate">{r.name}</p>
                            <p className="text-[10px] font-mono uppercase tracking-wider text-sky-300/70">
                              Verified Member
                            </p>
                          </div>
                        </div>
                      </div>
                    </Tilt3D>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>
    </Reveal3D>
  );
}
