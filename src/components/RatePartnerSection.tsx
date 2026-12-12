"use client";

import { useEffect, useState } from "react";
import { Star, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { canRatePartner, formatRatingStars } from "@/lib/partner/reviews";

const supabase = createClient();

interface RatePartnerSectionProps {
  orderId: string;
  orderKind: "PRINT" | "PARCEL";
  customerId: string | null;
  partnerAssigned: boolean;
  jobStatus: string | null;
  existingRating: number | null;
  onRated: (orderId: string, rating: number) => void;
}

export function RatePartnerSection({
  orderId,
  orderKind,
  customerId,
  partnerAssigned,
  jobStatus,
  existingRating,
  onRated,
}: RatePartnerSectionProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedRating, setSelectedRating] = useState<number>(5);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [resolvingPartner, setResolvingPartner] = useState(false);
  const [resolvedPartnerId, setResolvedPartnerId] = useState<string | null>(null);
  const [noPartner, setNoPartner] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isEligible = canRatePartner({
    isOwner: Boolean(customerId),
    partnerAssigned,
    jobStatus,
  });

  useEffect(() => {
    if (!isEligible || !isOpen || existingRating !== null) return;

    let cancelled = false;
    async function resolvePartner() {
      setResolvingPartner(true);
      setNoPartner(false);
      setError(null);

      try {
        const jobTable =
          orderKind.toUpperCase() === "PARCEL" ? "parcel_jobs" : "print_jobs";
        const { data: jobRow, error: jobError } = await supabase
          .from(jobTable)
          .select("partner_id")
          .eq("order_id", orderId)
          .maybeSingle();

        if (cancelled) return;

        if (jobError) {
          setResolvedPartnerId(null);
          setError(jobError.message || "Could not load partner details.");
          return;
        }

        if (!jobRow?.partner_id) {
          setResolvedPartnerId(null);
          setNoPartner(true);
          return;
        }

        setResolvedPartnerId(jobRow.partner_id);
      } catch (err: any) {
        if (!cancelled) {
          setResolvedPartnerId(null);
          setError(err?.message || "Could not load partner details.");
        }
      } finally {
        if (!cancelled) {
          setResolvingPartner(false);
        }
      }
    }

    resolvePartner();
    return () => {
      cancelled = true;
    };
  }, [isEligible, isOpen, existingRating, orderId, orderKind]);

  if (!isEligible) {
    return null;
  }

  if (existingRating !== null) {
    return (
      <div className="mt-2 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-sm font-medium text-amber-900 flex items-center justify-between gap-2">
        <span>You rated this partner {formatRatingStars(existingRating)}</span>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId || submitting || resolvingPartner || !resolvedPartnerId) return;

    setSubmitting(true);
    setError(null);

    try {
      const { error: insertError } = await supabase.from("partner_reviews").insert({
        order_id: orderId,
        order_kind: orderKind,
        customer_id: customerId,
        partner_id: resolvedPartnerId,
        rating: selectedRating,
        comment: comment.trim() ? comment.trim() : null,
      });

      if (insertError) {
        setError(insertError.message || "Could not submit your rating.");
        return;
      }

      setIsOpen(false);
      onRated(orderId, selectedRating);
    } catch (err: any) {
      setError(err?.message || "Could not submit your rating.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="min-h-[44px] w-full mt-2 px-4 py-2.5 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-base font-semibold rounded-xl flex items-center justify-center gap-2 transition"
      >
        <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
        <span>Rate your partner</span>
      </button>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-2 bg-white border border-slate-200 rounded-xl p-4 flex flex-col gap-3"
    >
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-slate-900">
          Rate your partner
        </span>
        <div className="flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              onClick={() => setSelectedRating(star)}
              aria-label={`Rate ${star} stars`}
              className="p-1.5 min-h-[36px] min-w-[36px] flex items-center justify-center"
            >
              <Star
                className={`w-6 h-6 transition ${
                  star <= selectedRating
                    ? "fill-amber-400 text-amber-400"
                    : "text-slate-300"
                }`}
              />
            </button>
          ))}
        </div>
      </div>

      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value.slice(0, 300))}
        placeholder="Optional feedback (max 300 characters)"
        rows={2}
        className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
      />

      {noPartner && (
        <p className="text-sm text-slate-500">
          This order has no partner to rate
        </p>
      )}

      {error && <p className="text-sm text-rose-600">{error}</p>}

      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={submitting || resolvingPartner || !resolvedPartnerId}
          className="flex-1 min-h-[44px] px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2 transition disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Submitting...</span>
            </>
          ) : resolvingPartner ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Checking partner...</span>
            </>
          ) : (
            <span>Submit rating</span>
          )}
        </button>
        <button
          type="button"
          onClick={() => {
            setIsOpen(false);
            setError(null);
            setNoPartner(false);
          }}
          disabled={submitting}
          className="min-h-[44px] px-4 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-sm font-medium rounded-xl transition"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
