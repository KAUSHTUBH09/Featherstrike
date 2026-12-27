import { useEffect, useState, FormEvent } from 'react';
import { Star, CheckCircle2, AlertCircle } from 'lucide-react';
import { api } from '../lib/api';
import { ReviewRecord, UserProfile } from '../lib/types';

interface ReviewsSectionProps {
  profile: UserProfile;
}

export function ReviewsSection({ profile }: ReviewsSectionProps) {
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [rating, setRating] = useState(5);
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

  return (
    <section id="reviews" className="mx-auto max-w-6xl px-4 py-14 sm:py-16">
      <div className="mb-8 space-y-2">
        <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.5)]">
          Feedback and reviews
        </h2>
        <p className="text-sm text-sky-100/85">
          Share your experience playing or training at Featherstrike.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-2xl border border-academy-navy/10 bg-white p-6 shadow-sm space-y-4 h-fit"
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-academy-muted mb-1">
              Posting as
            </p>
            <p className="text-sm font-bold text-academy-navy">
              {profile.name} <span className="font-mono text-xs text-academy-blue">({profile.memberId})</span>
            </p>
          </div>

          <div>
            <label htmlFor="rv-rating" className="block text-xs font-semibold uppercase tracking-wide text-academy-muted mb-1">
              Rating
            </label>
            <select
              id="rv-rating"
              value={rating}
              onChange={(e) => setRating(Number(e.target.value))}
              className="w-full rounded-xl border border-sky-200 bg-white px-3.5 py-2.5 text-sm text-academy-navy outline-none focus:border-academy-blue"
            >
              <option value={5}>5 stars — Excellent</option>
              <option value={4}>4 stars — Great</option>
              <option value={3}>3 stars — Good</option>
              <option value={2}>2 stars — Needs work</option>
              <option value={1}>1 star — Poor</option>
            </select>
          </div>

          <div>
            <label htmlFor="rv-text" className="block text-xs font-semibold uppercase tracking-wide text-academy-muted mb-1">
              Your feedback
            </label>
            <textarea
              id="rv-text"
              rows={4}
              required
              maxLength={600}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="How were the courts, lighting, and coaching?"
              className="w-full rounded-xl border border-sky-200 bg-white px-3.5 py-2.5 text-sm text-academy-navy outline-none focus:border-academy-blue"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {savedMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Thank you — your review is now live.
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-academy-blue px-5 py-3 text-sm font-bold text-white transition hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Posting review...' : 'Post feedback'}
          </button>
        </form>

        <div className="lg:col-span-7 space-y-3">
          {reviews.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/40 bg-white/95 p-8 text-center text-sm text-academy-muted">
              No reviews yet. Be the first member to share your feedback.
            </div>
          ) : (
            reviews.map((r) => (
              <div
                key={r.id}
                className="rounded-2xl border border-academy-navy/10 bg-white p-5 shadow-sm space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold text-academy-navy text-sm">{r.name}</p>
                  <div className="flex items-center gap-0.5 text-amber-500" aria-label={`${r.rating} out of 5 stars`}>
                    {Array.from({ length: r.rating }).map((_, idx) => (
                      <Star key={idx} className="h-4 w-4 fill-current" />
                    ))}
                  </div>
                </div>
                <p className="text-sm text-academy-muted leading-relaxed">{r.text}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
