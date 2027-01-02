import { useEffect, useMemo, useRef, useState, FormEvent } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  CheckCircle2,
  MessageSquareQuote,
  Send,
  Star,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import { api } from '../lib/api';
import { ReviewRecord, ReviewVoteValue, UserProfile } from '../lib/types';
import { Reveal3D } from './Reveal3D';
import { Tilt3D } from './Tilt3D';

interface ReviewsSectionProps {
  profile: UserProfile;
}

type ReviewSort = 'helpful' | 'newest' | 'highest' | 'most_liked';

const RATING_LABELS: Record<number, string> = {
  5: 'Excellent',
  4: 'Great',
  3: 'Good',
  2: 'Needs work',
  1: 'Poor',
};

const SORT_OPTIONS: Array<{ id: ReviewSort; label: string }> = [
  { id: 'helpful', label: 'Most Helpful' },
  { id: 'newest', label: 'Newest' },
  { id: 'highest', label: 'Highest Rated' },
  { id: 'most_liked', label: 'Most Liked' },
];

function computeVoteTransition(
  current: ReviewVoteValue | null,
  likes: number,
  dislikes: number,
  nextClick: ReviewVoteValue
): { likesCount: number; dislikesCount: number; myVote: ReviewVoteValue | null } {
  let nextLikes = Math.max(0, likes);
  let nextDislikes = Math.max(0, dislikes);
  let nextVote: ReviewVoteValue | null = nextClick;

  if (current === nextClick) {
    // Toggle off existing vote
    nextVote = null;
    if (nextClick === 'like') nextLikes = Math.max(0, nextLikes - 1);
    else nextDislikes = Math.max(0, nextDislikes - 1);
  } else if (current === 'like' && nextClick === 'dislike') {
    nextLikes = Math.max(0, nextLikes - 1);
    nextDislikes += 1;
  } else if (current === 'dislike' && nextClick === 'like') {
    nextDislikes = Math.max(0, nextDislikes - 1);
    nextLikes += 1;
  } else {
    if (nextClick === 'like') nextLikes += 1;
    else nextDislikes += 1;
  }

  return { likesCount: nextLikes, dislikesCount: nextDislikes, myVote: nextVote };
}

function getHelpfulScore(r: ReviewRecord): number {
  const likes = r.likesCount ?? 0;
  const dislikes = r.dislikesCount ?? 0;
  const total = likes + dislikes;
  if (total === 0) return 0;
  const ratio = likes / total;
  return likes - dislikes + ratio * 0.5;
}

function formatShortDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function ReviewsSection({ profile }: ReviewsSectionProps) {
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);
  const [error, setError] = useState('');
  const [voteError, setVoteError] = useState('');
  const [sortBy, setSortBy] = useState<ReviewSort>('helpful');
  const [busyVoteIds, setBusyVoteIds] = useState<Record<string, boolean>>({});
  const voteErrorTimerRef = useRef<number | null>(null);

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
  }, [profile.userId]);

  useEffect(() => {
    return () => {
      if (voteErrorTimerRef.current) window.clearTimeout(voteErrorTimerRef.current);
    };
  }, []);

  const showVoteError = (msg: string) => {
    setVoteError(msg);
    if (voteErrorTimerRef.current) window.clearTimeout(voteErrorTimerRef.current);
    voteErrorTimerRef.current = window.setTimeout(() => setVoteError(''), 4500);
  };

  const stats = useMemo(() => {
    const totalReviews = reviews.length;
    const avg =
      totalReviews > 0
        ? (reviews.reduce((acc, r) => acc + r.rating, 0) / totalReviews).toFixed(1)
        : null;
    const totalLikes = reviews.reduce((acc, r) => acc + (r.likesCount ?? 0), 0);
    const totalDislikes = reviews.reduce((acc, r) => acc + (r.dislikesCount ?? 0), 0);
    const totalVotes = totalLikes + totalDislikes;
    const helpfulPct = totalVotes > 0 ? Math.round((totalLikes / totalVotes) * 100) : null;
    return { totalReviews, avg, totalLikes, totalDislikes, totalVotes, helpfulPct };
  }, [reviews]);

  const sortedReviews = useMemo(() => {
    const copy = [...reviews];
    copy.sort((a, b) => {
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;

      if (sortBy === 'newest') {
        return timeB - timeA;
      }
      if (sortBy === 'highest') {
        if (b.rating !== a.rating) return b.rating - a.rating;
        return (b.likesCount ?? 0) - (a.likesCount ?? 0) || timeB - timeA;
      }
      if (sortBy === 'most_liked') {
        const diff = (b.likesCount ?? 0) - (a.likesCount ?? 0);
        if (diff !== 0) return diff;
        return (a.dislikesCount ?? 0) - (b.dislikesCount ?? 0) || timeB - timeA;
      }
      // Default: 'helpful'
      const scoreDiff = getHelpfulScore(b) - getHelpfulScore(a);
      if (Math.abs(scoreDiff) > 0.001) return scoreDiff;
      if (b.rating !== a.rating) return b.rating - a.rating;
      return timeB - timeA;
    });
    return copy;
  }, [reviews, sortBy]);

  const handleVote = async (reviewId: string, vote: ReviewVoteValue) => {
    if (busyVoteIds[reviewId]) return;

    const target = reviews.find((r) => r.id === reviewId);
    if (!target) return;

    setVoteError('');
    const prevSnapshot = {
      likesCount: target.likesCount ?? 0,
      dislikesCount: target.dislikesCount ?? 0,
      myVote: target.myVote ?? null,
    };
    const optimistic = computeVoteTransition(
      prevSnapshot.myVote,
      prevSnapshot.likesCount,
      prevSnapshot.dislikesCount,
      vote
    );

    setBusyVoteIds((prev) => ({ ...prev, [reviewId]: true }));
    setReviews((prev) =>
      prev.map((r) => (r.id === reviewId ? { ...r, ...optimistic } : r))
    );

    try {
      const serverSummary = await api.voteReview(reviewId, vote);
      setReviews((prev) =>
        prev.map((r) =>
          r.id === reviewId
            ? {
                ...r,
                likesCount: serverSummary.likesCount,
                dislikesCount: serverSummary.dislikesCount,
                myVote: serverSummary.myVote,
              }
            : r
        )
      );
    } catch (err) {
      // Roll back optimistic state on error
      setReviews((prev) =>
        prev.map((r) => (r.id === reviewId ? { ...r, ...prevSnapshot } : r))
      );
      showVoteError(
        err instanceof Error ? err.message : 'Could not update your vote right now.'
      );
    } finally {
      setBusyVoteIds((prev) => {
        const next = { ...prev };
        delete next[reviewId];
        return next;
      });
    }
  };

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
      setReviews((prev) => [
        {
          ...res.review,
          likesCount: res.review.likesCount ?? 0,
          dislikesCount: res.review.dislikesCount ?? 0,
          myVote: res.review.myVote ?? null,
        },
        ...prev,
      ]);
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
        <div className="mb-9 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <p className="font-mono text-xs sm:text-sm font-bold tracking-[0.26em] uppercase text-academy-lime drop-shadow-[0_0_16px_rgba(216,255,62,0.45)]">
              Verified Member Voices
            </p>
            <h2 className="font-display text-4xl sm:text-6xl font-extrabold uppercase tracking-tight text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.6)] leading-[0.95]">
              Feedback &amp; Reviews
            </h2>
            <p className="text-sm sm:text-base text-sky-100/85 leading-relaxed">
              Real experiences from players training across our six courts. Vote on reviews that helped you decide.
            </p>
          </div>

          {/* Live Rating & Sentiment Summary Badge */}
          <div className="rounded-2xl border border-academy-lime/35 bg-[#051a36]/94 px-5 py-3.5 text-white shadow-xl flex flex-wrap items-center gap-5 shrink-0">
            <div className="flex items-center gap-3.5">
              <div>
                <p className="font-display text-4xl font-extrabold italic text-academy-lime leading-none tabular-nums">
                  {stats.avg ?? '—'}
                </p>
                <p className="text-[10px] font-mono uppercase tracking-wider text-sky-300/80 mt-1 tabular-nums">
                  {stats.totalReviews} {stats.totalReviews === 1 ? 'Review' : 'Reviews'}
                </p>
              </div>
              <div className="flex items-center gap-0.5 text-amber-400">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star
                    key={i}
                    className={`h-4 w-4 ${
                      stats.avg && i < Math.round(Number(stats.avg))
                        ? 'fill-current'
                        : 'text-white/20'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="h-9 w-px bg-white/12 hidden sm:block" aria-hidden="true" />

            <div className="flex items-center gap-4 text-xs">
              <div>
                <p className="font-mono text-lg font-bold text-white leading-none tabular-nums inline-flex items-center gap-1.5">
                  <ThumbsUp className="h-3.5 w-3.5 text-academy-lime" />
                  {stats.totalLikes}
                </p>
                <p className="text-[10px] font-mono uppercase tracking-wider text-sky-300/75 mt-1">
                  Likes
                </p>
              </div>
              <div>
                <p className="font-mono text-lg font-bold text-white leading-none tabular-nums">
                  {stats.helpfulPct !== null ? `${stats.helpfulPct}%` : '—'}
                </p>
                <p className="text-[10px] font-mono uppercase tracking-wider text-sky-300/75 mt-1">
                  Helpful
                </p>
              </div>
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

          {/* RIGHT: Sort Bar + 3D Tilting Reviews Wall */}
          <div className="lg:col-span-7 space-y-4">
            {reviews.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/12 bg-[#051a36]/86 px-3.5 py-2.5 backdrop-blur-md">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-sky-300/80 pl-1">
                  <ArrowUpDown className="h-3.5 w-3.5 text-academy-lime" />
                  <span>Sort</span>
                </div>

                <div
                  className="flex flex-wrap items-center gap-1.5"
                  role="tablist"
                  aria-label="Sort reviews"
                >
                  {SORT_OPTIONS.map((opt) => {
                    const active = sortBy === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setSortBy(opt.id)}
                        className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-academy-lime ${
                          active
                            ? 'bg-academy-lime text-academy-navy shadow-[0_0_14px_rgba(216,255,62,0.28)]'
                            : 'text-sky-200/80 hover:bg-white/8 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {voteError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-400/40 bg-red-500/15 px-3.5 py-2.5 text-xs text-red-200"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-red-300 mt-0.5" />
                <span>{voteError}</span>
              </div>
            )}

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
                {sortedReviews.map((r) => {
                  const initial = (r.name || 'M').trim().charAt(0).toUpperCase();
                  const likes = r.likesCount ?? 0;
                  const dislikes = r.dislikesCount ?? 0;
                  const totalVotes = likes + dislikes;
                  const ratioPct = totalVotes > 0 ? Math.round((likes / totalVotes) * 100) : 0;
                  const isBusy = Boolean(busyVoteIds[r.id]);
                  const liked = r.myVote === 'like';
                  const disliked = r.myVote === 'dislike';
                  const dateLabel = formatShortDate(r.createdAt);

                  return (
                    <Tilt3D key={r.id} maxTilt={5} scale={1.015} className="rounded-2xl h-full">
                      <article className="relative h-full overflow-hidden rounded-2xl border border-white/15 bg-[#051a36]/92 p-5 text-white shadow-xl flex flex-col justify-between gap-4">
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
                            <span className="font-mono text-[10px] text-sky-300/75 tabular-nums">
                              {r.rating}.0{dateLabel ? ` · ${dateLabel}` : ''}
                            </span>
                          </div>

                          <p className="text-sm text-sky-100/90 leading-relaxed">“{r.text}”</p>
                        </div>

                        <div className="relative space-y-3">
                          {totalVotes > 0 && (
                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-[10px] font-mono text-sky-300/75 tabular-nums">
                                <span>{ratioPct}% helpful</span>
                                <span>
                                  {totalVotes} {totalVotes === 1 ? 'vote' : 'votes'}
                                </span>
                              </div>
                              <div className="h-1 w-full rounded-full bg-rose-500/25 overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ${
                                    ratioPct >= 60
                                      ? 'bg-gradient-to-r from-emerald-400 to-academy-lime'
                                      : ratioPct >= 40
                                        ? 'bg-amber-400'
                                        : 'bg-rose-400'
                                  }`}
                                  style={{ width: `${ratioPct}%` }}
                                />
                              </div>
                            </div>
                          )}

                          <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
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

                            {/* Like / Dislike Vote Controls */}
                            <div
                              className="flex items-center gap-1.5 shrink-0"
                              role="group"
                              aria-label={`Vote on ${r.name}'s review`}
                            >
                              <button
                                type="button"
                                disabled={isBusy}
                                aria-pressed={liked}
                                aria-label={`Like review by ${r.name} (${likes})`}
                                onClick={() => handleVote(r.id, 'like')}
                                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-mono font-bold tabular-nums transition active:scale-95 cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-academy-lime ${
                                  liked
                                    ? 'border-academy-lime/70 bg-academy-lime/18 text-academy-lime shadow-[0_0_12px_rgba(216,255,62,0.2)]'
                                    : 'border-white/15 bg-[#041428]/90 text-sky-200/80 hover:border-academy-lime/45 hover:text-academy-lime'
                                }`}
                              >
                                <ThumbsUp className={`h-3.5 w-3.5 ${liked ? 'fill-current' : ''}`} />
                                <span>{likes}</span>
                              </button>

                              <button
                                type="button"
                                disabled={isBusy}
                                aria-pressed={disliked}
                                aria-label={`Dislike review by ${r.name} (${dislikes})`}
                                onClick={() => handleVote(r.id, 'dislike')}
                                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-mono font-bold tabular-nums transition active:scale-95 cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 ${
                                  disliked
                                    ? 'border-rose-400/70 bg-rose-500/20 text-rose-300 shadow-[0_0_12px_rgba(244,63,94,0.2)]'
                                    : 'border-white/15 bg-[#041428]/90 text-sky-200/80 hover:border-rose-400/45 hover:text-rose-300'
                                }`}
                              >
                                <ThumbsDown
                                  className={`h-3.5 w-3.5 ${disliked ? 'fill-current' : ''}`}
                                />
                                <span>{dislikes}</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </article>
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
