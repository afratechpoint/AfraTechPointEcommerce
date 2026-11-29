"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Star, BadgeCheck, Trash2, Loader2, MessageSquare, Pencil } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";

export interface ProductReviewItem {
  id: string;
  productId: string;
  userId: string;
  userName: string;
  userPhoto?: string;
  rating: number;
  comment: string;
  verifiedPurchase: boolean;
  createdAt: string;
  updatedAt: string;
}

interface ReviewSummaryPayload {
  reviews: ProductReviewItem[];
  averageRating: number;
  reviewCount: number;
  distribution: Record<number, number>;
}

const RATING_LABELS: Record<number, string> = {
  1: "Poor",
  2: "Fair",
  3: "Good",
  4: "Very Good",
  5: "Excellent",
};

interface ProductReviewsProps {
  productId: string;
  initialRating?: number;
  initialReviewCount?: number;
  onSummaryChange?: (summary: { rating: number; reviewCount: number }) => void;
}

export default function ProductReviews({
  productId,
  initialRating = 0,
  initialReviewCount = 0,
  onSummaryChange,
}: ProductReviewsProps) {
  const { user, isAdmin, isShopManager } = useAuth();
  const canModerate = isAdmin || isShopManager;

  const [reviews, setReviews] = useState<ProductReviewItem[]>([]);
  const [averageRating, setAverageRating] = useState<number>(initialRating || 0);
  const [reviewCount, setReviewCount] = useState<number>(initialReviewCount || 0);
  const [distribution, setDistribution] = useState<Record<number, number>>({
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
  });
  const [loading, setLoading] = useState(true);

  const [selectedRating, setSelectedRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [comment, setComment] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingOwn, setEditingOwn] = useState(false);

  const applySummary = useCallback(
    (data: ReviewSummaryPayload) => {
      const nextReviews = Array.isArray(data.reviews) ? data.reviews : [];
      const nextAvg = Number(data.averageRating) || 0;
      const nextCount = Number(data.reviewCount) || 0;
      setReviews(nextReviews);
      setAverageRating(nextAvg);
      setReviewCount(nextCount);
      setDistribution(
        data.distribution || { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
      );
      onSummaryChange?.({ rating: nextAvg, reviewCount: nextCount });
    },
    [onSummaryChange]
  );

  const loadReviews = useCallback(async () => {
    try {
      const res = await fetch(`/api/products/${productId}/reviews`, { cache: "no-store" });
      if (!res.ok) return;
      const data: ReviewSummaryPayload = await res.json();
      applySummary(data);
    } catch {
      // keep existing state on transient error
    } finally {
      setLoading(false);
    }
  }, [productId, applySummary]);

  useEffect(() => {
    setLoading(true);
    loadReviews();
  }, [loadReviews]);

  const ownReview = user ? reviews.find((r) => r.userId === user.uid) : undefined;

  useEffect(() => {
    if (ownReview && !editingOwn) {
      setSelectedRating(ownReview.rating);
      setComment(ownReview.comment);
    }
  }, [ownReview, editingOwn]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast.error("Please sign in to submit a review.");
      return;
    }
    const cleanComment = comment.trim();
    if (cleanComment.length < 3) {
      toast.error("Please write at least 3 characters for your review.");
      return;
    }

    setSubmitting(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`/api/products/${productId}/reviews`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          rating: selectedRating,
          comment: cleanComment,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "Could not submit review.");
      }
      applySummary(data);
      setEditingOwn(false);
      toast.success(ownReview ? "Your review has been updated!" : "Thank you for your review!");
    } catch (err: any) {
      toast.error(err?.message || "Failed to submit review.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (reviewId: string) => {
    if (!user) return;
    setDeletingId(reviewId);
    try {
      const token = await user.getIdToken();
      const res = await fetch(
        `/api/products/${productId}/reviews?reviewId=${encodeURIComponent(reviewId)}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "Could not delete review.");
      }
      applySummary(data);
      if (ownReview?.id === reviewId) {
        setComment("");
        setSelectedRating(5);
        setEditingOwn(false);
      }
      toast.success("Review deleted.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete review.");
    } finally {
      setDeletingId(null);
    }
  };

  const activeStarPreview = hoverRating || selectedRating;
  const showForm = Boolean(user && (!ownReview || editingOwn));

  return (
    <div className="space-y-8">
      {/* ── Top Rating Summary + Star Distribution ── */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 p-5 sm:p-6 rounded-2xl bg-gray-50/70 border border-gray-100">
        <div className="md:col-span-4 flex flex-col justify-center items-start md:items-center md:text-center md:border-r md:border-gray-200/70 md:pr-6">
          <p className="text-4xl sm:text-5xl font-black text-gray-900 tracking-tight tabular-nums">
            {reviewCount > 0 ? averageRating.toFixed(1) : "0.0"}
          </p>
          <div className="flex items-center gap-1 mt-2">
            {[1, 2, 3, 4, 5].map((star) => (
              <Star
                key={star}
                size={15}
                className={cn(
                  reviewCount > 0 && star <= Math.round(averageRating)
                    ? "text-amber-500 fill-amber-500"
                    : "text-gray-300"
                )}
              />
            ))}
          </div>
          <p className="text-xs font-semibold text-gray-500 mt-1.5">
            {reviewCount > 0
              ? `Based on ${reviewCount} ${reviewCount === 1 ? "review" : "reviews"}`
              : "No customer reviews yet"}
          </p>
        </div>

        <div className="md:col-span-8 flex flex-col justify-center space-y-2">
          {[5, 4, 3, 2, 1].map((star) => {
            const count = distribution[star] || 0;
            const pct = reviewCount > 0 ? Math.round((count / reviewCount) * 100) : 0;
            return (
              <div key={star} className="flex items-center gap-3 text-xs">
                <span className="w-10 font-bold text-gray-700 inline-flex items-center gap-1 shrink-0 tabular-nums">
                  {star} <Star size={11} className="text-amber-500 fill-amber-500" />
                </span>
                <div className="flex-1 h-2 bg-gray-200/80 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gray-900 rounded-full transition-all duration-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="w-9 text-right text-gray-500 font-semibold tabular-nums shrink-0">
                  {count}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Write / Edit Review Form ── */}
      {!user ? (
        <div className="p-5 rounded-2xl border border-gray-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-gray-900">Share your experience</p>
            <p className="text-xs text-gray-500 mt-0.5">
              Sign in to rate this product and write a customer review.
            </p>
          </div>
          <Link
            href={`/login?redirect=${encodeURIComponent(`/shop/${productId}`)}`}
            className="h-10 px-5 rounded-xl bg-black hover:bg-gray-800 text-white text-xs font-bold inline-flex items-center justify-center shrink-0 transition-colors"
          >
            Sign In to Review
          </Link>
        </div>
      ) : ownReview && !editingOwn ? (
        <div className="p-4 sm:p-5 rounded-2xl border border-gray-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-gray-900">You have already reviewed this product</p>
            <p className="text-xs text-gray-500 mt-0.5">
              Rated {ownReview.rating}/5 · You can edit or remove your review anytime.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSelectedRating(ownReview.rating);
                setComment(ownReview.comment);
                setEditingOwn(true);
              }}
              className="h-9 px-3.5 rounded-xl border border-gray-200 hover:border-black text-xs font-semibold text-gray-800 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Pencil size={13} /> Edit Review
            </button>
            <button
              type="button"
              disabled={deletingId === ownReview.id}
              onClick={() => handleDelete(ownReview.id)}
              className="h-9 px-3.5 rounded-xl border border-gray-200 hover:border-red-200 hover:bg-red-50 text-xs font-semibold text-red-600 inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
            >
              <Trash2 size={13} /> Delete
            </button>
          </div>
        </div>
      ) : (
        showForm && (
          <form
            onSubmit={handleSubmit}
            className="p-5 sm:p-6 rounded-2xl border border-gray-200 bg-white space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-gray-900">
                {ownReview ? "Edit Your Review" : "Write a Review"}
              </h3>
              {ownReview && (
                <button
                  type="button"
                  onClick={() => setEditingOwn(false)}
                  className="text-xs font-semibold text-gray-500 hover:text-black cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-2">
                Your Rating
              </label>
              <div className="flex items-center gap-1.5 flex-wrap">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    onClick={() => setSelectedRating(star)}
                    aria-label={`Rate ${star} out of 5`}
                    className="p-1 cursor-pointer transition-transform hover:scale-110 active:scale-95"
                  >
                    <Star
                      size={24}
                      className={cn(
                        "transition-colors",
                        star <= activeStarPreview
                          ? "text-amber-500 fill-amber-500"
                          : "text-gray-300"
                      )}
                    />
                  </button>
                ))}
                <span className="ml-2 text-xs font-bold text-gray-700">
                  {activeStarPreview}/5 — {RATING_LABELS[activeStarPreview]}
                </span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-gray-600">Your Review</label>
                <span className="text-[11px] text-gray-400 tabular-nums">
                  {comment.length}/1000
                </span>
              </div>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value.slice(0, 1000))}
                rows={3}
                required
                minLength={3}
                maxLength={1000}
                placeholder="Share what you liked or disliked about this product..."
                className="w-full p-3.5 rounded-xl bg-gray-50/70 focus:bg-white border border-gray-200 focus:border-black outline-none text-sm text-gray-900 placeholder:text-gray-400 resize-y transition-colors"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting || comment.trim().length < 3}
                className="h-10 px-5 rounded-xl bg-black hover:bg-gray-800 text-white text-xs font-bold inline-flex items-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {submitting && <Loader2 size={14} className="animate-spin" />}
                {ownReview ? "Update Review" : "Submit Review"}
              </button>
            </div>
          </form>
        )
      )}

      {/* ── Customer Reviews List ── */}
      {loading ? (
        <div className="py-10 flex items-center justify-center">
          <Loader2 size={20} className="animate-spin text-gray-400" />
        </div>
      ) : reviews.length === 0 ? (
        <div className="py-12 px-4 rounded-2xl border border-dashed border-gray-200 text-center">
          <MessageSquare size={24} className="mx-auto text-gray-300 mb-2.5" />
          <p className="text-sm font-bold text-gray-800">No reviews yet</p>
          <p className="text-xs text-gray-500 mt-1">
            Be the first customer to review this product.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {reviews.map((rev) => {
            const isOwn = user?.uid === rev.userId;
            const canDelete = isOwn || canModerate;
            const initial = (rev.userName || "C")[0].toUpperCase();
            const dateLabel = new Date(rev.createdAt).toLocaleDateString("en-GB", {
              day: "numeric",
              month: "short",
              year: "numeric",
            });

            return (
              <div
                key={rev.id}
                className="p-4 sm:p-5 rounded-2xl border border-gray-100 bg-white space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {rev.userPhoto ? (
                      <img
                        src={rev.userPhoto}
                        alt={rev.userName}
                        className="w-9 h-9 rounded-full object-cover border border-gray-200 shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-gray-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                        {initial}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-bold text-gray-900 truncate">
                          {rev.userName}
                        </p>
                        {rev.verifiedPurchase && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                            <BadgeCheck size={11} /> Verified Purchase
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <div className="flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Star
                              key={star}
                              size={12}
                              className={cn(
                                star <= rev.rating
                                  ? "text-amber-500 fill-amber-500"
                                  : "text-gray-200"
                              )}
                            />
                          ))}
                        </div>
                        <span className="text-[11px] text-gray-400">{dateLabel}</span>
                      </div>
                    </div>
                  </div>

                  {canDelete && (
                    <button
                      type="button"
                      disabled={deletingId === rev.id}
                      onClick={() => handleDelete(rev.id)}
                      title={isOwn ? "Delete your review" : "Remove review (Admin)"}
                      className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-40 shrink-0"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>

                <p className="text-xs sm:text-sm text-gray-700 leading-relaxed whitespace-pre-line break-words">
                  {rev.comment}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
