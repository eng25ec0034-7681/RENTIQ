"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Loader2,
  RefreshCw,
  AlertCircle,
  MapPin,
  Flag,
  Package,
  Printer,
  ExternalLink,
  ArrowLeft,
  Phone,
  MessageCircle,
  Upload,
  Camera,
  Star,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useRealtimeRefresh } from "@/lib/hooks/useRealtimeRefresh";
import { useNewOrderBeep } from "@/lib/audio/beep";
import { formatWhatsAppUrl, isActiveOrderStatus } from "@/lib/partner/contact";
import { ShareFileButton } from "@/components/ShareFileButton";
import { PartnerJobsListSkeleton } from "@/components/Skeleton";

const supabase = createClient();

interface ActiveJob {
  kind: "PRINT" | "PARCEL";
  job_id: string;
  order_id: string;
  job_status: string;
  pickup_zone: string;
  drop_point: string | null;
  item_description: string | null;
  file_path: string | null;
  payment_status: string;
  total_amount: number;
  created_at: string;
  customer_name: string | null;
  customer_phone: string | null;
  customer_id: string | null;
}

interface StepInfo {
  label: string;
  nextStatus: string;
}

interface JobProof {
  id: string;
  job_kind: string;
  job_id: string;
  storage_path: string;
  caption: string | null;
  created_at: string;
}

interface CustomerRating {
  avg_rating: number;
  review_count: number;
}

const PRINT_STEPS: Record<string, StepInfo> = {
  ACCEPTED: { label: "Reached shop", nextStatus: "AT_SHOP" },
  AT_SHOP: { label: "Start printing", nextStatus: "PRINTING" },
  PRINTING: { label: "Printing done", nextStatus: "PICKED_UP" },
  PICKED_UP: { label: "On the way", nextStatus: "IN_TRANSIT" },
  IN_TRANSIT: { label: "Arrived at drop point", nextStatus: "ARRIVED_AT_DROP" },
  ARRIVED_AT_DROP: { label: "Delivered", nextStatus: "DELIVERED" },
};

const PARCEL_STEPS: Record<string, StepInfo> = {
  ACCEPTED: { label: "Reached pickup point", nextStatus: "AT_SHOP" },
  AT_SHOP: { label: "Start pickup", nextStatus: "PRINTING" },
  PRINTING: { label: "Picked up", nextStatus: "PICKED_UP" },
  PICKED_UP: { label: "On the way", nextStatus: "IN_TRANSIT" },
  IN_TRANSIT: { label: "Arrived at drop point", nextStatus: "ARRIVED_AT_DROP" },
  ARRIVED_AT_DROP: { label: "Delivered", nextStatus: "DELIVERED" },
};

function formatStatusPlainWords(status: string, kind: "PRINT" | "PARCEL"): string {
  switch (status) {
    case "ACCEPTED":
      return "Accepted";
    case "AT_SHOP":
      return kind === "PRINT" ? "At shop" : "Reached pickup point";
    case "PRINTING":
      return kind === "PRINT" ? "Printing" : "Pickup in progress";
    case "PICKED_UP":
      return "Picked up";
    case "IN_TRANSIT":
      return "In transit";
    case "ARRIVED_AT_DROP":
      return "Arrived at drop point";
    case "DELIVERED":
      return "Delivered";
    default:
      return status.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

export default function PartnerActiveJobsPage() {
  const [jobs, setJobs] = useState<ActiveJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);

  const [codes, setCodes] = useState<Record<string, string>>({});
  const [cardErrors, setCardErrors] = useState<Record<string, string | null>>({});
  const [updatingJobId, setUpdatingJobId] = useState<string | null>(null);
  const [openingFileId, setOpeningFileId] = useState<string | null>(null);

  const [deliveryProofs, setDeliveryProofs] = useState<Record<string, JobProof>>({});
  const [uploadingProofJobId, setUploadingProofJobId] = useState<string | null>(null);
  const [customerRatings, setCustomerRatings] = useState<Record<string, CustomerRating>>({});
  const [customerReviews, setCustomerReviews] = useState<Record<string, number>>({});

  const [ratingModalJob, setRatingModalJob] = useState<ActiveJob | null>(null);
  const [ratingValue, setRatingValue] = useState<number>(0);
  const [ratingComment, setRatingComment] = useState<string>("");
  const [submittingRating, setSubmittingRating] = useState(false);

  const loadJobs = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    }
    setPageError(null);
    try {
      const { data, error } = await supabase.rpc("get_my_active_jobs");

      if (error) {
        setPageError(error.message || "Failed to load active jobs.");
        return;
      }

      if (data && Array.isArray(data)) {
        setJobs(data as ActiveJob[]);

        // Load delivery proofs for delivered jobs
        const deliveredJobs = (data as ActiveJob[]).filter(j => j.job_status === "DELIVERED");
        if (deliveredJobs.length > 0) {
          try {
            const { data: proofs } = await supabase
              .from("job_proofs")
              .select("id, job_kind, job_id, storage_path, caption, created_at")
              .in("job_id", deliveredJobs.map(j => j.job_id))
              .eq("job_kind", "DELIVERY");

            if (proofs && Array.isArray(proofs)) {
              const proofMap: Record<string, JobProof> = {};
              for (const proof of proofs) {
                proofMap[proof.job_id] = proof;
              }
              setDeliveryProofs(proofMap);
            }
          } catch {
            // job_proofs table may not exist yet
          }
        }

        // Load customer ratings for completed jobs
        const completedJobs = (data as ActiveJob[]).filter(j => j.job_status === "COMPLETED");
        if (completedJobs.length > 0) {
          try {
            const { data: ratings } = await supabase
              .from("customer_ratings")
              .select("customer_id, avg_rating, review_count")
              .in("customer_id", completedJobs.map(j => j.customer_id).filter(Boolean));

            if (ratings && Array.isArray(ratings)) {
              const ratingMap: Record<string, CustomerRating> = {};
              for (const rating of ratings) {
                ratingMap[rating.customer_id] = rating;
              }
              setCustomerRatings(ratingMap);
            }
          } catch {
            // customer_ratings table may not exist yet
          }

          try {
            const { data: reviews } = await supabase
              .from("customer_reviews")
              .select("order_id, rating")
              .in("order_id", completedJobs.map(j => j.order_id));

            if (reviews && Array.isArray(reviews)) {
              const reviewMap: Record<string, number> = {};
              for (const review of reviews) {
                reviewMap[review.order_id] = review.rating;
              }
              setCustomerReviews(reviewMap);
            }
          } catch {
            // customer_reviews table may not exist yet
          }
        }
      } else {
        setJobs([]);
      }
    } catch (err: any) {
      setPageError(err?.message || "Failed to load active jobs.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadJobs();
    const interval = setInterval(() => {
      loadJobs();
    }, 15000);
    return () => clearInterval(interval);
  }, [loadJobs]);

  const handleAdvance = async (job: ActiveJob, nextStatus: string) => {
    if (updatingJobId) return;
    setUpdatingJobId(job.job_id);
    setCardErrors((prev) => ({ ...prev, [job.job_id]: null }));

    try {
      const fnName = job.kind === "PRINT" ? "advance_print_job" : "advance_parcel_job";
      const { error } = await supabase.rpc(fnName, {
        p_job_id: job.job_id,
        p_next: nextStatus,
      });

      if (error) {
        setCardErrors((prev) => ({
          ...prev,
          [job.job_id]: error.message || "Failed to update job status.",
        }));
        await loadJobs();
      } else {
        setCardErrors((prev) => ({ ...prev, [job.job_id]: null }));
        await loadJobs();
      }
    } catch (err: any) {
      setCardErrors((prev) => ({
        ...prev,
        [job.job_id]: err?.message || "Failed to update job status.",
      }));
      await loadJobs();
    } finally {
      setUpdatingJobId(null);
    }
  };

  const handleComplete = async (job: ActiveJob) => {
    const code = codes[job.job_id]?.trim() || "";
    if (code.length !== 4 || updatingJobId) return;

    setUpdatingJobId(job.job_id);
    setCardErrors((prev) => ({ ...prev, [job.job_id]: null }));

    try {
      const { error } = await supabase.rpc("confirm_handover", {
        p_job_kind: job.kind,
        p_job_id: job.job_id,
        p_code: code,
      });

      if (error) {
        setCardErrors((prev) => ({
          ...prev,
          [job.job_id]: error.message || "Failed to complete job.",
        }));
        await loadJobs();
      } else {
        setCardErrors((prev) => ({ ...prev, [job.job_id]: null }));
        setCodes((prev) => {
          const next = { ...prev };
          delete next[job.job_id];
          return next;
        });
        await loadJobs();
      }
    } catch (err: any) {
      setCardErrors((prev) => ({
        ...prev,
        [job.job_id]: err?.message || "Failed to complete job.",
      }));
      await loadJobs();
    } finally {
      setUpdatingJobId(null);
    }
  };

  const handleOpenFile = async (jobId: string, filePath: string) => {
    setCardErrors((prev) => ({ ...prev, [jobId]: null }));
    const newTab = window.open("", "_blank");
    setOpeningFileId(jobId);
    try {
      const res = await fetch("/api/partner/file-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filePath, jobId }),
      });

      const data = await res.json();

      if (!res.ok || !data.url) {
        newTab?.close();
        setCardErrors((prev) => ({
          ...prev,
          [jobId]: data.error || "Failed to generate download link.",
        }));
        return;
      }

      if (newTab) newTab.location.href = data.url;
    } catch (err: any) {
      newTab?.close();
      setCardErrors((prev) => ({
        ...prev,
        [jobId]: err?.message || "Failed to open file.",
      }));
    } finally {
      setOpeningFileId(null);
    }
  };


  const handleCodeChange = (jobId: string, val: string) => {
    const digitsOnly = val.replace(/\D/g, "").slice(0, 4);
    setCodes((prev) => ({ ...prev, [jobId]: digitsOnly }));
  };

  const handleUploadDeliveryProof = async (job: ActiveJob, file: File) => {
    setUploadingProofJobId(job.job_id);
    setCardErrors((prev) => ({ ...prev, [job.job_id]: null }));

    try {
      const formData = new FormData();
      formData.append("job_kind", "DELIVERY");
      formData.append("job_id", job.job_id);
      formData.append("order_id", job.order_id);
      formData.append("photo", file);

      const res = await fetch("/api/partner/job-proof", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();

      if (!res.ok) {
        setCardErrors((prev) => ({
          ...prev,
          [job.job_id]: data.error || "Failed to upload proof photo.",
        }));
        return;
      }

      setDeliveryProofs((prev) => ({
        ...prev,
        [job.job_id]: data.proof,
      }));
    } catch (err: any) {
      setCardErrors((prev) => ({
        ...prev,
        [job.job_id]: err?.message || "Failed to upload proof photo.",
      }));
    } finally {
      setUploadingProofJobId(null);
    }
  };

  const handleSubmitCustomerRating = async () => {
    if (!ratingModalJob || ratingValue === 0 || submittingRating) return;

    setSubmittingRating(true);
    try {
      const { error } = await supabase
        .from("customer_reviews")
        .insert({
          order_id: ratingModalJob.order_id,
          order_kind: (["PRINT", "PARCEL", "DELIVERY"].includes(
            String(ratingModalJob.kind).toUpperCase()
          )
            ? String(ratingModalJob.kind).toUpperCase()
            : "PARCEL") as "PRINT" | "PARCEL" | "DELIVERY",
          partner_id: (await supabase.auth.getUser()).data.user?.id,
          customer_id: ratingModalJob.customer_id,
          rating: ratingValue,
          comment: ratingComment.trim() || null,
        });

      if (error) {
        setCardErrors((prev) => ({
          ...prev,
          [ratingModalJob.job_id]: error.message || "Failed to submit rating.",
        }));
      } else {
        setCustomerReviews((prev) => ({
          ...prev,
          [ratingModalJob.order_id]: ratingValue,
        }));
        setRatingModalJob(null);
        setRatingValue(0);
        setRatingComment("");
      }
    } catch (err: any) {
      setCardErrors((prev) => ({
        ...prev,
        [ratingModalJob.job_id]: err?.message || "Failed to submit rating.",
      }));
    } finally {
      setSubmittingRating(false);
    }
  };

  return (
    <>
    <div
      className="flex-1 flex flex-col px-4 py-6 max-w-xl mx-auto w-full"
      style={{
        paddingTop: "calc(1.5rem + env(safe-area-inset-top, 0px))",
        paddingBottom: "calc(6rem + env(safe-area-inset-bottom, 0px))",
        paddingLeft: "calc(1rem + env(safe-area-inset-left, 0px))",
        paddingRight: "calc(1rem + env(safe-area-inset-right, 0px))",
      }}
    >
      <div className="mb-4">
        <Link
          href="/partner"
          className="text-base text-slate-400 hover:text-white inline-flex items-center gap-2 min-h-[44px] transition"
        >
          <ArrowLeft className="w-5 h-5" />
          <span>Back to Partner Dashboard</span>
        </Link>
      </div>

      <header className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Active Jobs</h1>
          <p className="text-base text-slate-400 mt-1">
            Track and advance your active deliveries.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadJobs(true)}
          disabled={loading || refreshing}
          className="min-h-[44px] px-4 py-2 bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-200 text-base font-medium rounded-xl flex items-center gap-2 transition disabled:opacity-50"
          aria-label="Refresh active jobs"
        >
          <RefreshCw
            className={`w-4 h-4 ${refreshing ? "animate-spin text-[#00E5B0]" : ""}`}
          />
          <span>Refresh</span>
        </button>
      </header>

      {pageError && (
        <div className="mb-6 bg-rose-500/10 border border-rose-500/20 rounded-xl p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          <p className="text-base text-rose-300">{pageError}</p>
        </div>
      )}

      {loading && jobs.length === 0 ? (
        <PartnerJobsListSkeleton count={3} />
      ) : jobs.length === 0 ? (
        <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-8 text-center">
          <Package className="w-10 h-10 text-slate-600 mx-auto mb-3" />
          <p className="text-base font-medium text-slate-300">
            No active jobs right now.
          </p>
          <p className="text-base text-slate-500 mt-1">
            Accepted orders will appear here for progress tracking.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {jobs.map((job, idx) => {
            const isUpdating = updatingJobId === job.job_id;
            const isOpening = openingFileId === job.job_id;
            const cardError = cardErrors[job.job_id];

            const stepMap = job.kind === "PRINT" ? PRINT_STEPS : PARCEL_STEPS;
            const currentStep = stepMap[job.job_status];
            const isDelivered = job.job_status === "DELIVERED";
            const isCompleted = job.job_status === "COMPLETED";
            const codeInput = codes[job.job_id] || "";
            const hasDeliveryProof = !!deliveryProofs[job.job_id];
            const customerRating = customerRatings[job.customer_id || ""] || null;
            const hasRatedCustomer = !!customerReviews[job.order_id];

            return (
              <div
                key={job.job_id}
                style={{ "--i": Math.min(idx, 11) } as React.CSSProperties}
                className="bg-white border border-slate-200 rounded-lg p-3 flex flex-col gap-2 shadow-sm rq-slide-up rq-stagger"
              >
                {/* Header: Kind Badge & Status */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {job.kind === "PRINT" ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-base font-semibold bg-blue-500/20 text-blue-400 border border-blue-500/30">
                        <Printer className="w-4 h-4" />
                        Print
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-base font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                        <Package className="w-4 h-4" />
                        Parcel
                      </span>
                    )}
                  </div>

                  <span className="text-base font-medium px-3 py-1 rounded-lg bg-slate-800 text-slate-200 border border-slate-700">
                    {formatStatusPlainWords(job.job_status, job.kind)}
                  </span>
                </div>

                {/* Pickup & Drop Point Badge Row */}
                <div className="flex items-center gap-3 text-[11px] text-slate-500 min-w-0">
                  <span className="inline-flex items-center gap-1 min-w-0 truncate px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200">
                    <MapPin className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                    <span className="truncate">{job.pickup_zone || "—"}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 min-w-0 truncate px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200">
                    <Flag className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                    <span className="truncate">
                      {job.kind === "PRINT"
                        ? "Print pickup"
                        : job.drop_point || "—"}
                    </span>
                  </span>
                </div>

                {job.job_status === "CANCELLED" && (job as { cancel_reason?: string | null }).cancel_reason && (
                  <div className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-md px-2.5 py-1.5">
                    Cancelled: {(job as { cancel_reason?: string | null }).cancel_reason}
                  </div>
                )}

                {/* Details */}
                <div className="flex flex-col gap-2 pt-1 text-base">
                  <div className="flex items-start gap-2">
                    <MapPin className="w-5 h-5 text-[#00E5B0] shrink-0 mt-0.5" />
                    <div className="text-base text-white">
                      <span className="text-slate-400">Pickup zone: </span>
                      <span className="font-medium text-white">{job.pickup_zone}</span>
                    </div>
                  </div>

                  {job.kind === "PARCEL" && job.drop_point && (
                    <div className="text-base text-white pl-7">
                      <span className="text-slate-400">Drop point: </span>
                      <span className="font-medium text-white">{job.drop_point}</span>
                    </div>
                  )}

                  {job.kind === "PARCEL" && job.item_description && (
                    <div className="text-base text-white pl-7">
                      <span className="text-slate-400">Item description: </span>
                      <span className="font-medium text-white">{job.item_description}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between pl-7 pt-1 border-t border-slate-800/80">
                    <div className="text-base text-slate-300">
                      Total: <span className="font-bold text-white">₹{job.total_amount}</span>
                    </div>
                    <div className="text-base text-slate-300">Payment: {job.payment_status}</div>
                  </div>

                  {isActiveOrderStatus(job.job_status) && (job.customer_name || job.customer_phone) && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pl-7 pt-1">
                      <div className="text-base text-slate-300">
                        Customer:{" "}
                        <span className="font-medium text-white">
                          {job.customer_name ?? "Student"}
                        </span>
                      </div>
                      {job.customer_phone && (
                        <div className="flex items-center gap-2">
                          <a
                            href={`tel:${job.customer_phone}`}
                            className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl bg-brand-teal/15 border border-brand-teal/30 text-brand-teal text-base font-semibold hover:bg-brand-teal/25 transition"
                          >
                            <Phone className="w-4 h-4" />
                            <span>Call</span>
                          </a>
                          <a
                            href={formatWhatsAppUrl(job.customer_phone)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-base font-semibold hover:bg-emerald-500/25 transition"
                          >
                            <MessageCircle className="w-4 h-4" />
                            <span>WhatsApp</span>
                          </a>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Print Job Open File */}
                {job.kind === "PRINT" && job.file_path && (
                  <div className="pt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenFile(job.job_id, job.file_path!)}
                      disabled={isOpening}
                      className="min-h-[44px] flex-1 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-base font-semibold rounded-xl flex items-center justify-center gap-2 transition disabled:opacity-50"
                    >
                      {isOpening ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin text-[#00E5B0]" />
                          <span>Opening file...</span>
                        </>
                      ) : (
                        <>
                          <ExternalLink className="w-5 h-5" />
                          <span>Open file</span>
                        </>
                      )}
                    </button>
                    <ShareFileButton
                      filePath={job.file_path}
                      jobId={job.job_id}
                    />
                  </div>
                )}

                {/* Card Error Display */}
                {cardError && (
                  <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-3 flex items-start gap-2 mt-1">
                    <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                    <p className="text-base text-rose-300">{cardError}</p>
                  </div>
                )}

                {/* Action Buttons / Handover Code */}
                <div className="pt-2">
                  {isDelivered ? (
                    <div className="flex flex-col gap-3">
                      {/* Delivery Proof Photo Upload */}
                      {!hasDeliveryProof ? (
                        <div className="bg-slate-950 border border-slate-700 rounded-xl p-4">
                          <label className="block text-base font-medium text-slate-300 mb-2">
                            Upload delivery proof photo (required)
                          </label>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleUploadDeliveryProof(job, file);
                            }}
                            disabled={uploadingProofJobId === job.job_id}
                            className="hidden"
                            id={`proof-${job.job_id}`}
                          />
                          <label
                            htmlFor={`proof-${job.job_id}`}
                            className="flex items-center justify-center gap-2 cursor-pointer min-h-[44px] px-4 py-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-base font-medium rounded-xl transition disabled:opacity-50"
                          >
                            {uploadingProofJobId === job.job_id ? (
                              <>
                                <Loader2 className="w-5 h-5 animate-spin" />
                                <span>Uploading...</span>
                              </>
                            ) : (
                              <>
                                <Camera className="w-5 h-5" />
                                <span>Take or upload photo</span>
                              </>
                            )}
                          </label>
                        </div>
                      ) : (
                        <div className="bg-green-500/10 border border-green-500/30 rounded-xl p-3 flex items-center gap-2">
                          <Upload className="w-5 h-5 text-green-400" />
                          <span className="text-sm text-green-300">Delivery proof uploaded</span>
                        </div>
                      )}

                      <div>
                        <label
                          htmlFor={`code-${job.job_id}`}
                          className="block text-base font-medium text-slate-300 mb-2"
                        >
                          Enter the 4-digit code from the customer
                        </label>
                        <input
                          id={`code-${job.job_id}`}
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={4}
                          value={codeInput}
                          onChange={(e) => handleCodeChange(job.job_id, e.target.value)}
                          placeholder="0000"
                          disabled={isUpdating}
                          className="w-full text-base bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-white tracking-widest text-center focus:outline-none focus:border-[#00E5B0] min-h-[44px] font-mono"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => handleComplete(job)}
                        disabled={codeInput.length !== 4 || !hasDeliveryProof || isUpdating}
                        className="w-full min-h-[44px] px-4 py-2.5 bg-[#00E5B0] hover:bg-[#00c99a] text-slate-950 text-base font-semibold rounded-xl flex items-center justify-center gap-2 transition disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isUpdating ? (
                          <>
                            <Loader2 className="w-5 h-5 animate-spin" />
                            <span>Updating...</span>
                          </>
                        ) : (
                          <span>Complete job</span>
                        )}
                      </button>
                    </div>
                  ) : currentStep ? (
                    <button
                      type="button"
                      onClick={() => handleAdvance(job, currentStep.nextStatus)}
                      disabled={isUpdating}
                      className="w-full min-h-[44px] px-4 py-2.5 bg-[#00E5B0] hover:bg-[#00c99a] text-slate-950 text-base font-semibold rounded-xl flex items-center justify-center gap-2 transition disabled:opacity-50"
                    >
                      {isUpdating ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          <span>Updating...</span>
                        </>
                      ) : (
                        <span>{currentStep.label}</span>
                      )}
                    </button>
                  ) : null}

                  {/* Customer Rating Section for Completed Jobs */}
                  {isCompleted && (
                    <div className="pt-2 border-t border-slate-800">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-medium text-slate-300">Customer rating</span>
                        {customerRating ? (
                          <div className="flex items-center gap-1">
                            <Star className="w-4 h-4 text-yellow-400 fill-yellow-400" />
                            <span className="text-sm font-semibold text-white">
                              {customerRating.avg_rating.toFixed(1)}
                            </span>
                            <span className="text-xs text-slate-500">
                              ({customerRating.review_count})
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-500">No ratings yet</span>
                        )}
                      </div>
                      {hasRatedCustomer ? (
                        <div className="bg-green-500/10 border border-green-500/30 rounded-xl p-3 flex items-center gap-2">
                          <Star className="w-4 h-4 text-green-400 fill-green-400" />
                          <span className="text-sm text-green-300">You rated this customer</span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setRatingModalJob(job);
                            setRatingValue(0);
                            setRatingComment("");
                          }}
                          className="w-full min-h-[44px] px-4 py-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-sm font-medium rounded-xl flex items-center justify-center gap-2 transition"
                        >
                          <Star className="w-4 h-4" />
                          <span>Rate customer</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>

    {/* Customer Rating Modal */}
    {ratingModalJob && (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold text-white">Rate Customer</h2>
            <button
              type="button"
              onClick={() => setRatingModalJob(null)}
              className="w-10 h-10 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center min-h-[44px] min-w-[44px]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="mb-4">
            <label className="block text-sm font-medium text-slate-300 mb-2">
              Your rating
            </label>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRatingValue(star)}
                  className="text-3xl transition hover:scale-110"
                >
                  <Star
                    className={`w-8 h-8 ${
                      star <= ratingValue
                        ? "text-yellow-400 fill-yellow-400"
                        : "text-slate-600"
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="mb-4">
            <label className="block text-sm font-medium text-slate-300 mb-2">
              Comment (optional, max 300 chars)
            </label>
            <textarea
              value={ratingComment}
              onChange={(e) => setRatingComment(e.target.value.slice(0, 300))}
              placeholder="Share your experience with this customer..."
              rows={3}
              className="w-full px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:border-[#00E5B0] resize-none"
            />
            <p className="text-xs text-slate-500 mt-1 text-right">
              {ratingComment.length}/300
            </p>
          </div>

          <button
            type="button"
            onClick={handleSubmitCustomerRating}
            disabled={ratingValue === 0 || submittingRating}
            className="w-full min-h-[44px] px-4 py-2.5 bg-[#00E5B0] hover:bg-[#00c99a] text-slate-950 text-base font-semibold rounded-xl flex items-center justify-center gap-2 transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submittingRating ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Submitting...</span>
              </>
            ) : (
              <span>Submit rating</span>
            )}
          </button>
        </div>
      </div>
    )}
    </>
  );
}
