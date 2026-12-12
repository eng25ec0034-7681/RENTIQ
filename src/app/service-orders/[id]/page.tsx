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
  Star,
  User,
  ChevronLeft,
  RefreshCw,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatWhatsAppUrl, isActiveOrderStatus } from "@/lib/partner/contact";
import { RatePartnerSection } from "@/components/RatePartnerSection";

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
  const [existingRating, setExistingRating] = useState<number | null>(null);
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

        if (matched.partner_assigned && isActiveOrderStatus(matched.job_status)) {
          const [{ data: contactRows }, { data: codeData }] = await Promise.all([
            supabase.rpc("get_order_partner_contact", {
              p_kind: matched.kind,
              p_order_id: matched.order_id,
            }),
            supabase.rpc("get_my_handover_code", {
              p_job_kind: matched.kind,
              p_order_id: matched.order_id,
            }),
          ]);

          if (Array.isArray(contactRows) && contactRows[0]) {
            const row = contactRows[0];
            setPartnerContact({
              name: row.partner_name ?? null,
              phone: row.partner_phone ?? null,
              avgRating:
                typeof row.partner_avg_rating === "number"
                  ? row.partner_avg_rating
                  : null,
              reviewCount:
                typeof row.partner_review_count === "number"
                  ? row.partner_review_count
                  : 0,
            });
          } else {
            setPartnerContact(null);
          }

          setHandoverCode(typeof codeData === "string" ? codeData : null);
        } else {
          setPartnerContact(null);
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

          {order.partner_assigned &&
            isActiveOrderStatus(order.job_status) &&
            partnerContact && (
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-brand-teal/15 border border-brand-teal/30 flex items-center justify-center shrink-0">
                    <User className="w-5 h-5 text-brand-teal" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-white text-base truncate">
                        {partnerContact.name ?? "Partner"}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 shrink-0">
                        <Star className="w-3 h-3 fill-amber-300 text-amber-300" />
                        {partnerContact.avgRating !== null
                          ? `${partnerContact.avgRating.toFixed(1)} (${partnerContact.reviewCount})`
                          : "New partner"}
                      </span>
                    </div>
                    {partnerContact.phone && (
                      <p className="text-sm text-slate-400 mt-0.5">
                        {partnerContact.phone}
                      </p>
                    )}
                  </div>
                </div>

                {partnerContact.phone && (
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
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-base font-semibold hover:bg-emerald-500/25 transition"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>WhatsApp</span>
                    </a>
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
