"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Loader2,
  AlertCircle,
  MapPin,
  Package,
  Printer,
  Phone,
  MessageCircle,
  User,
  ChevronLeft,
  RefreshCw,
  ExternalLink,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatWhatsAppUrl, isActiveOrderStatus } from "@/lib/partner/contact";
import { RatePartnerSection } from "@/components/RatePartnerSection";
import { ShareFileButton } from "@/components/ShareFileButton";
import { OrderTimeline } from "@/components/OrderTimeline";

const supabase = createClient();

interface ServiceOrder {
  kind: "PRINT" | "PARCEL";
  order_id: string;
  pickup_zone: string;
  job_status: string | null;
  payment_status: string;
  total_amount: number;
  created_at: string;
  partner_assigned: boolean;
}

interface PartnerContact {
  partnerId: string | null;
  name: string | null;
  phone: string | null;
  avgRating: number | null;
  reviewCount: number;
}

function formatStatus(jobStatus: string | null, kind: "PRINT" | "PARCEL"): string {
  if (!jobStatus || jobStatus === "SEARCHING_PARTNER") return "Looking for a partner";
  switch (jobStatus) {
    case "ACCEPTED":
      return "Partner assigned";
    case "AT_SHOP":
      return kind === "PARCEL" ? "Partner is at the pickup point" : "At the shop";
    case "PRINTING":
      return kind === "PRINT" ? "Printing" : "Pickup in progress";
    case "PICKED_UP":
      return "Picked up";
    case "IN_TRANSIT":
      return "On the way to you";
    case "ARRIVED_AT_DROP":
      return "Arrived at drop point";
    case "DELIVERED":
      return "Delivered. Share your code to finish.";
    case "COMPLETED":
      return "Completed";
    case "CANCELLED":
      return "Cancelled";
    case "NO_PARTNER_FOUND":
      return "No partner found";
    default:
      return jobStatus.replace(/_/g, " ");
  }
}

export default function ServiceOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const orderId = params?.id ?? "";

  const [order, setOrder] = useState<ServiceOrder | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [partnerContact, setPartnerContact] = useState<PartnerContact | null>(null);
  const [handoverCode, setHandoverCode] = useState<string | null>(null);
  const [jobUpdatedAt, setJobUpdatedAt] = useState<string | null>(null);
  const [filePath, setFilePath] = useState<string | null>(null);
  const [openingFile, setOpeningFile] = useState(false);
  const [existingRating, setExistingRating] = useState<number | null>(null);
  const [estimatedReadyMinutes, setEstimatedReadyMinutes] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadOrder = useCallback(
    async (isRefresh = false) => {
      if (!orderId) return;
      if (isRefresh) setRefreshing(true);
      setError(null);

      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        setCurrentUserId(user?.id ?? null);

        const { data, error: rpcError } = await supabase.rpc("get_my_orders");
        if (rpcError) {
          setError(rpcError.message || "Failed to load order.");
          return;
        }

        const matched = Array.isArray(data)
          ? (data as ServiceOrder[]).find((o) => o.order_id === orderId) ?? null
          : null;

        if (!matched) {
          setOrder(null);
          setError("Order not found.");
          return;
        }

        setOrder(matched);

        if (matched.kind === "PRINT") {
          try {
            const { data: printOrder } = await supabase
              .from("print_orders")
              .select("file_path, created_at")
              .eq("id", matched.order_id)
              .maybeSingle();
            setFilePath(
              typeof printOrder?.file_path === "string"
                ? printOrder.file_path
                : null
            );

            // Calculate estimated ready time for print orders
            if (matched.job_status !== "COMPLETED" && printOrder?.created_at) {
              try {
                const { data: jobsAhead } = await supabase
                  .from("print_jobs")
                  .select("id")
                  .in("status", ["ACCEPTED", "AT_SHOP", "PRINTING", "SEARCHING_PARTNER"])
                  .lt("created_at", printOrder.created_at);

                const jobsCount = Array.isArray(jobsAhead) ? jobsAhead.length : 0;
                const estimatedMinutes = (jobsCount * 10) + 15;
                setEstimatedReadyMinutes(estimatedMinutes);
              } catch {
                setEstimatedReadyMinutes(null);
              }
            } else {
              setEstimatedReadyMinutes(null);
            }
          } catch {
            setFilePath(null);
            setEstimatedReadyMinutes(null);
          }
        } else {
          setFilePath(null);
          setEstimatedReadyMinutes(null);
        }

        // Query partner_reviews by order_id; handle empty table without throwing
        try {
          const { data: reviewRow } = await supabase
            .from("partner_reviews")
            .select("order_id, rating")
            .eq("order_id", matched.order_id)
            .maybeSingle();

          setExistingRating(
            reviewRow && typeof reviewRow.rating === "number"
              ? reviewRow.rating
              : null
          );
        } catch {
          setExistingRating(null);
        }

        const isActive = isActiveOrderStatus(matched.job_status);

        if (matched.partner_assigned) {
          const jobTable = matched.kind === "PRINT" ? "print_jobs" : "parcel_jobs";
          const [profileJson, contactRes, jobRes, codeRes] = await Promise.all([
            fetch(`/api/service-orders/${matched.order_id}/partner?kind=${matched.kind}`)
              .then((res) => (res.ok ? res.json() : null))
              .catch(() => null),
            isActive
              ? supabase.rpc("get_order_partner_contact", {
                  p_kind: matched.kind,
                  p_order_id: matched.order_id,
                })
              : Promise.resolve({ data: null, error: null }),
            supabase
              .from(jobTable)
              .select("partner_id, updated_at")
              .eq("order_id", matched.order_id)
              .maybeSingle(),
            isActive
              ? supabase.rpc("get_my_handover_code", {
                  p_job_kind: matched.kind,
                  p_order_id: matched.order_id,
                })
              : Promise.resolve({ data: null }),
          ]);

          const apiPartner = profileJson?.partner ?? null;
          const contactRows = contactRes.data;
          const contactRow =
            Array.isArray(contactRows) && contactRows[0] ? contactRows[0] : null;
          const partnerId =
            apiPartner?.partnerId ??
            (typeof (contactRow as { partner_id?: unknown } | null)?.partner_id === "string"
              ? (contactRow as { partner_id: string }).partner_id
              : null) ??
            (typeof jobRes.data?.partner_id === "string"
              ? jobRes.data.partner_id
              : null);

          if (apiPartner || contactRow || partnerId) {
            setPartnerContact({
              partnerId,
              name: contactRow?.partner_name ?? apiPartner?.name ?? null,
              phone: isActive ? (contactRow?.partner_phone ?? null) : null,
              avgRating:
                typeof contactRow?.partner_avg_rating === "number"
                  ? contactRow.partner_avg_rating
                  : typeof apiPartner?.avgRating === "number"
                    ? apiPartner.avgRating
                    : null,
              reviewCount:
                typeof contactRow?.partner_review_count === "number"
                  ? contactRow.partner_review_count
                  : typeof apiPartner?.reviewCount === "number"
                    ? apiPartner.reviewCount
                    : 0,
            });
          } else {
            setPartnerContact(null);
          }

          setJobUpdatedAt(
            typeof jobRes.data?.updated_at === "string"
              ? jobRes.data.updated_at
              : null
          );

          setHandoverCode(
            isActive && typeof codeRes.data === "string" ? codeRes.data : null
          );
        } else {
          setPartnerContact(null);
          setJobUpdatedAt(null);
          setHandoverCode(null);
        }
      } catch (err: any) {
        setError(err?.message || "Failed to load order.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [orderId]
  );

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  const handleOpenFile = async () => {
    if (!order || !filePath || openingFile) return;
    const newTab = window.open("", "_blank");
    setOpeningFile(true);
    try {
      const res = await fetch("/api/share/file", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filePath, orderId: order.order_id }),
      });
      const data = await res.json();
      if (!res.ok || !data?.url) {
        newTab?.close();
        setError(data?.error || "Could not open file.");
        return;
      }
      if (newTab) newTab.location.href = data.url;
    } catch (err: unknown) {
      newTab?.close();
      setError(err instanceof Error ? err.message : "Could not open file.");
    } finally {
      setOpeningFile(false);
    }
  };

  return (
    <div
      className="flex-1 flex flex-col px-4 py-6 max-w-xl mx-auto w-full"
      style={{
        paddingTop: "calc(1.5rem + env(safe-area-inset-top, 0px))",
        paddingBottom: "calc(6rem + env(safe-area-inset-bottom, 0px))",
        paddingLeft: "calc(1rem + env(safe-area-inset-left, 0px))",
        paddingRight: "calc(1rem + env(safe-area-inset-right, 0px))",
      }}
    >
      <div className="flex items-center justify-between mb-6">
        <Link
          href="/service-orders"
          className="inline-flex items-center gap-1 text-sm font-semibold text-brand-teal min-h-[44px]"
        >
          <ChevronLeft className="w-4 h-4" />
          Back to Service Orders
        </Link>

        <button
          type="button"
          onClick={() => loadOrder(true)}
          disabled={loading || refreshing}
          className="min-h-[44px] px-4 py-2 bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-200 text-sm font-medium rounded-xl flex items-center gap-2 transition disabled:opacity-50"
        >
          <RefreshCw
            className={`w-4 h-4 ${refreshing ? "animate-spin text-[#00E5B0]" : ""}`}
          />
          <span>Refresh</span>
        </button>
      </div>

      {loading ? (
        <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-8 text-center flex flex-col items-center justify-center">
          <Loader2 className="w-6 h-6 text-[#00E5B0] animate-spin mb-2" />
          <p className="text-base text-slate-400">Loading order details...</p>
        </div>
      ) : error || !order ? (
        <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          <p className="text-base text-rose-300">{error || "Order not found."}</p>
        </div>
      ) : (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col gap-4 shadow-lg">
          <div className="flex items-center justify-between">
            {order.kind === "PRINT" ? (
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

            <span className="text-base font-medium px-3 py-1 rounded-lg bg-slate-800 text-slate-200 border border-slate-700">
              {formatStatus(order.job_status, order.kind)}
            </span>
          </div>

          <div className="flex flex-col gap-2 text-base">
            <div className="flex items-start gap-2">
              <MapPin className="w-5 h-5 text-[#00E5B0] shrink-0 mt-0.5" />
              <div className="text-white">
                <span className="text-slate-400">Pickup zone: </span>
                <span className="font-medium">{order.pickup_zone}</span>
              </div>
            </div>

            <div className="flex items-center justify-between pl-7 pt-2 border-t border-slate-800/80">
              <div className="text-slate-600">
                Total: <span className="font-bold text-slate-600">₹{order.total_amount}</span>
              </div>
              <div className="text-slate-600">Payment: {order.payment_status}</div>
            </div>
          </div>

          <OrderTimeline
            jobStatus={order.job_status}
            partnerAssigned={order.partner_assigned}
            createdAt={order.created_at}
            updatedAt={jobUpdatedAt}
          />

          {order.kind === "PRINT" && filePath && (
            <div className="rounded-xl border border-slate-200 bg-white p-3 flex items-center justify-between gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleOpenFile}
                disabled={openingFile}
                className="min-h-[44px] flex-1 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold inline-flex items-center justify-center gap-2 transition disabled:opacity-50"
              >
                {openingFile ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-brand-teal" />
                    <span>Opening file...</span>
                  </>
                ) : (
                  <>
                    <ExternalLink className="w-4 h-4 text-brand-teal" />
                    <span>Uploaded document</span>
                  </>
                )}
              </button>
              <ShareFileButton filePath={filePath} orderId={order.order_id} />
            </div>
          )}

          {order.kind === "PRINT" && estimatedReadyMinutes !== null && (
            <div className="bg-blue-500/10 border border-blue-500/30 rounded-xl p-3 flex items-center gap-2">
              <Printer className="w-5 h-5 text-blue-400" />
              <span className="text-sm text-blue-300">
                Ready in about {estimatedReadyMinutes} minute{estimatedReadyMinutes !== 1 ? "s" : ""}
              </span>
            </div>
          )}

          {order.partner_assigned && partnerContact && (
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-brand-teal/10 border border-brand-teal/25 flex items-center justify-center shrink-0">
                    <User className="w-5 h-5 text-brand-teal" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-800 truncate">
                      {partnerContact.name ?? "Partner"}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {partnerContact.partnerId
                        ? `Partner ID: ${partnerContact.partnerId.slice(0, 8)}`
                        : "Assigned partner"}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold text-amber-500">
                    {partnerContact.reviewCount > 0 && partnerContact.avgRating !== null
                      ? `★ ${Number(partnerContact.avgRating).toFixed(1)}`
                      : "New partner"}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {partnerContact.reviewCount > 0
                      ? `${partnerContact.reviewCount} reviews`
                      : "No reviews yet"}
                  </p>
                </div>
              </div>

              {isActiveOrderStatus(order.job_status) && partnerContact.phone && (
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 flex-wrap">
                  <p className="text-sm text-slate-600">{partnerContact.phone}</p>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={`tel:${partnerContact.phone}`}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl bg-brand-teal/15 border border-brand-teal/30 text-brand-teal text-base font-semibold hover:bg-brand-teal/25 transition"
                    >
                      <Phone className="w-4 h-4" />
                      <span>Call</span>
                    </a>
                    <a
                      href={formatWhatsAppUrl(partnerContact.phone)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 text-base font-semibold hover:bg-emerald-500/25 transition"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>WhatsApp</span>
                    </a>
                  </div>
                </div>
              )}
            </div>
          )}

          {handoverCode && (
            <div className="bg-brand-teal/10 border border-brand-teal/30 rounded-xl p-4 text-center">
              <p className="text-sm text-slate-400 font-medium mb-1">
                Show this code to your partner at handover
              </p>
              <div className="text-4xl font-mono font-bold tracking-[0.35em] text-brand-teal select-all py-1">
                {handoverCode}
              </div>
            </div>
          )}

          <RatePartnerSection
            orderId={order.order_id}
            orderKind={order.kind}
            customerId={currentUserId}
            partnerAssigned={order.partner_assigned}
            jobStatus={order.job_status}
            existingRating={existingRating}
            onRated={(_, rating) => setExistingRating(rating)}
          />
        </div>
      )}
    </div>
  );
}
