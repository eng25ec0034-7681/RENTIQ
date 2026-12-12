"use client";

import { useState } from "react";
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
  const [error, setError] = useState<string | null>(null);

  if (
    !canRatePartner({
      isOwner: Boolean(customerId),
      partnerAssigned,
      jobStatus,
    })
  ) {
    return null;
  }

  if (existingRating !== null) {
    return (
      <div className="mt-2 bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-3 text-sm font-medium text-amber-200 flex items-center justify-between gap-2">
        <span>You rated this partner {formatRatingStars(existingRating)}</span>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId || submitting) return;

    setSubmitting(true);
    setError(null);

    try {
      const jobTable = orderKind === "PRINT" ? "print_jobs" : "parcel_jobs";
      const { data: jobRow, error: jobError } = await supabase
        .from(jobTable)
        .select("partner_id")
        .eq("order_id", orderId)
        .maybeSingle();

      if (jobError || !jobRow?.partner_id) {
        setError("Could not find the assigned partner for this order.");
        return;
      }

      const { error: insertError } = await supabase.from("partner_reviews").insert({
        order_id: orderId,
        order_kind: orderKind,
        customer_id: customerId,
        partner_id: jobRow.partner_id,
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
        className="min-h-[44px] w-full mt-2 px-4 py-2.5 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-base font-semibold rounded-xl flex items-center justify-center gap-2 transition"
      >
        <Star className="w-4 h-4 fill-amber-300 text-amber-300" />
        <span>Rate your partner</span>
      </button>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-2 bg-slate-950/70 border border-slate-800 rounded-xl p-4 flex flex-col gap-3"
    >
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-white">Rate your partner</span>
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
                    : "text-slate-600"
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
        className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-brand-teal"
      />

      {error && <p className="text-sm text-rose-400">{error}</p>}

      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={submitting}
          className="flex-1 min-h-[44px] px-4 py-2 bg-[#00E5B0] hover:bg-[#00c99a] text-slate-950 text-sm font-semibold rounded-xl flex items-center justify-center gap-2 transition disabled:opacity-50"
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Submitting...</span>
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
          }}
          disabled={submitting}
          className="min-h-[44px] px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium rounded-xl transition"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
