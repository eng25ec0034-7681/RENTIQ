"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import {
  Loader2,
  RefreshCw,
  AlertCircle,
  MapPin,
  Package,
  Printer,
  Phone,
  MessageCircle,
  Star,
  User,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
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

function getPlainWordsStatus(
  job_status: string | null,
  kind: "PRINT" | "PARCEL"
): string {
  if (!job_status || job_status === "SEARCHING_PARTNER") {
    return "Looking for a partner";
  }

  switch (job_status) {
    case "ACCEPTED":
      return "Partner assigned";
    case "AT_SHOP":
      return kind === "PARCEL"
        ? "Partner is at the pickup point"
        : "At the shop";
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
      return job_status.replace(/_/g, " ");
  }
}

export default function ServiceOrdersPage() {
  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [reviewsByOrderId, setReviewsByOrderId] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [statusMessages, setStatusMessages] = useState<string[]>([]);

  const [codes, setCodes] = useState<Record<string, string>>({});
  const [partnerContacts, setPartnerContacts] = useState<
    Record<
      string,
      {
        name: string | null;
        phone: string | null;
        avgRating: number | null;
        reviewCount: number;
      }
    >
  >({});
  const [codeFetchErrors, setCodeFetchErrors] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [cardErrors, setCardErrors] = useState<Record<string, string | null>>({});
  const [cancellingIds, setCancellingIds] = useState<Record<string, boolean>>({});
  const [confirmingIds, setConfirmingIds] = useState<Record<string, boolean>>({});
  const confirmTimersRef = useRef<Record<string, NodeJS.Timeout>>({});
  const fetchingRef = useRef<Set<string>>(new Set());
  const lastKnownStatusRef = useRef<Record<string, string | null>>({});
  const isFirstLoadRef = useRef(true);

  useEffect(() => {
    return () => {
      Object.values(confirmTimersRef.current).forEach((t) => clearTimeout(t));
    };
  }, []);

  const handleCancel = async (order: ServiceOrder) => {
    const orderId = order.order_id;
    if (!confirmingIds[orderId]) {
      setConfirmingIds((prev) => ({ ...prev, [orderId]: true }));
      if (confirmTimersRef.current[orderId]) {
        clearTimeout(confirmTimersRef.current[orderId]);
      }
      confirmTimersRef.current[orderId] = setTimeout(() => {
        setConfirmingIds((prev) => {
          const next = { ...prev };
          delete next[orderId];
          return next;
        });
      }, 5000);
      return;
    }

    if (confirmTimersRef.current[orderId]) {
      clearTimeout(confirmTimersRef.current[orderId]);
      delete confirmTimersRef.current[orderId];
    }
    setConfirmingIds((prev) => {
      const next = { ...prev };
      delete next[orderId];
      return next;
    });

    setCancellingIds((prev) => ({ ...prev, [orderId]: true }));
    setCardErrors((prev) => ({ ...prev, [orderId]: null }));

    try {
      const rpcName =
        order.kind === "PRINT"
          ? "cancel_my_print_job"
          : "cancel_my_parcel_job";
      const { error } = await supabase.rpc(rpcName, {
        p_order_id: orderId,
      });

      if (error) {
        setCardErrors((prev) => ({
          ...prev,
          [orderId]: error.message || "This order can no longer be cancelled",
        }));
        await loadOrders();
      } else {
        await loadOrders();
      }
    } catch (err: any) {
      setCardErrors((prev) => ({
        ...prev,
        [orderId]: err?.message || "This order can no longer be cancelled",
      }));
      await loadOrders();
    } finally {
      setCancellingIds((prev) => {
        const next = { ...prev };
        delete next[orderId];
        return next;
      });
    }
  };

  const copyCode = async (orderId: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(orderId);
      setTimeout(() => setCopiedId((cur) => (cur === orderId ? null : cur)), 2000);
    } catch {
      // Clipboard blocked - the digits stay selectable on screen.
    }
  };

  const loadOrders = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    }
    setPageError(null);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      setCurrentUserId(user?.id ?? null);

      const { data, error } = await supabase.rpc("get_my_orders");
      if (error) {
        setPageError(error.message || "Failed to load orders.");
        return;
      }
      if (data && Array.isArray(data)) {
        const fetchedOrders = data as ServiceOrder[];
        setOrders(fetchedOrders);

        if (fetchedOrders.length > 0) {
          try {
            const { data: reviewRows } = await supabase
              .from("partner_reviews")
              .select("order_id, rating")
              .in(
                "order_id",
                fetchedOrders.map((o) => o.order_id)
              );

            if (Array.isArray(reviewRows)) {
              const map: Record<string, number> = {};
              for (const row of reviewRows) {
                if (row?.order_id && typeof row.rating === "number") {
                  map[row.order_id] = row.rating;
                }
              }
              setReviewsByOrderId(map);
            }
          } catch {
            // Empty or unavailable partner_reviews should not block orders list
          }
        }

        if (isFirstLoadRef.current) {
          isFirstLoadRef.current = false;
          fetchedOrders.forEach((order) => {
            lastKnownStatusRef.current[order.order_id] = order.job_status;
          });
        } else {
          const newMessages: string[] = [];
          fetchedOrders.forEach((order) => {
            if (
              order.order_id in lastKnownStatusRef.current &&
              lastKnownStatusRef.current[order.order_id] !== order.job_status
            ) {
              const plainWords = getPlainWordsStatus(
                order.job_status,
                order.kind
              );
              const kindLabel =
                order.kind === "PRINT" ? "Print" : "Parcel";
              newMessages.push(
                `Update: ${plainWords} for your ${kindLabel} order.`
              );
            }
            lastKnownStatusRef.current[order.order_id] = order.job_status;
          });

          if (newMessages.length > 0) {
            setStatusMessages((prev) => [...prev, ...newMessages].slice(-3));
          }
        }
      } else {
        setOrders([]);
      }
    } catch (err: any) {
      setPageError(err?.message || "Failed to load orders.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
    const interval = setInterval(() => {
      loadOrders();
    }, 15000);
    return () => clearInterval(interval);
  }, [loadOrders]);

  useEffect(() => {
    const activeIds = new Set(
      orders
        .filter((o) => o.partner_assigned && isActiveOrderStatus(o.job_status))
        .map((o) => o.order_id)
    );

    setPartnerContacts((prev) => {
      const next: typeof prev = {};
      for (const [id, val] of Object.entries(prev)) {
        if (activeIds.has(id)) {
          next[id] = val;
        }
      }
      return Object.keys(next).length === Object.keys(prev).length ? prev : next;
    });

    orders.forEach(async (order) => {
      if (!order.partner_assigned || !isActiveOrderStatus(order.job_status)) {
        return;
      }
      try {
        const { data, error } = await supabase.rpc("get_order_partner_contact", {
          p_kind: order.kind,
          p_order_id: order.order_id,
        });
        if (!error && data && data[0]) {
          const row = data[0];
          setPartnerContacts((prev) => ({
            ...prev,
            [order.order_id]: {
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
            },
          }));
        }
      } catch (err) {
        console.warn("Failed to load partner contact for order:", order.order_id, err);
      }
    });
  }, [orders]);

  useEffect(() => {
    orders.forEach(async (order) => {
      const isExcluded =
        order.job_status === "COMPLETED" ||
        order.job_status === "CANCELLED" ||
        order.job_status === "NO_PARTNER_FOUND";

      if (
        order.partner_assigned &&
        !isExcluded &&
        !codes[order.order_id] &&
        !fetchingRef.current.has(order.order_id)
      ) {
        fetchingRef.current.add(order.order_id);
        setCodeFetchErrors((prev) => ({
          ...prev,
          [order.order_id]: false,
        }));
        try {
          const { data, error } = await supabase.rpc("get_my_handover_code", {
            p_job_kind: order.kind,
            p_order_id: order.order_id,
          });

          if (error) {
            fetchingRef.current.delete(order.order_id);
            setCodeFetchErrors((prev) => ({
              ...prev,
              [order.order_id]: true,
            }));
            setCardErrors((prev) => ({
              ...prev,
              [order.order_id]: error.message || "Failed to load handover code.",
            }));
          } else if (data) {
            setCodes((prev) => ({
              ...prev,
              [order.order_id]: data,
            }));
          } else {
            fetchingRef.current.delete(order.order_id);
            setCodeFetchErrors((prev) => ({
              ...prev,
              [order.order_id]: true,
            }));
          }
        } catch (err: any) {
          fetchingRef.current.delete(order.order_id);
          setCodeFetchErrors((prev) => ({
            ...prev,
            [order.order_id]: true,
          }));
          setCardErrors((prev) => ({
            ...prev,
            [order.order_id]: err?.message || "Failed to load handover code.",
          }));
        }
      }
    });
  }, [orders, codes]);

  // Keep the code and status fresh while any order is still in play.
  useEffect(() => {
    const hasLiveOrder = orders.some(
      (o) =>
        o.job_status !== "COMPLETED" &&
        o.job_status !== "CANCELLED" &&
        o.job_status !== "NO_PARTNER_FOUND"
    );
    if (!hasLiveOrder) return;

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") loadOrders(true);
    }, 10000);

    return () => clearInterval(interval);
  }, [orders, loadOrders]);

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
      <div className="flex items-center justify-between mb-4">
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-sm font-semibold text-brand-teal min-h-[44px]"
        >
          <ChevronLeft className="w-4 h-4" />
          Home
        </Link>
        <Link
          href="/orders"
          className="text-sm font-semibold text-slate-400 min-h-[44px] inline-flex items-center"
        >
          My rentals
        </Link>
      </div>

      <header className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Service Orders
          </h1>
          <p className="text-base text-slate-400 mt-1">
            Track your print and parcel deliveries.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadOrders(true)}
          disabled={loading || refreshing}
          className="min-h-[44px] px-4 py-2 bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-200 text-base font-medium rounded-xl flex items-center gap-2 transition disabled:opacity-50"
          aria-label="Refresh orders"
        >
          <RefreshCw
            className={`w-4 h-4 ${refreshing ? "animate-spin text-[#00E5B0]" : ""}`}
          />
          <span>Refresh</span>
        </button>
      </header>

      {statusMessages.length > 0 && (
        <div className="mb-6 bg-green-500/10 border border-green-500/20 rounded-xl p-4 flex flex-col gap-3">
          {statusMessages.map((msg, idx) => (
            <div
              key={`${msg}-${idx}`}
              className="flex items-center justify-between gap-3 text-base text-green-300"
            >
              <span className="text-base">{msg}</span>
              <button
                type="button"
                onClick={() =>
                  setStatusMessages((prev) => prev.filter((_, i) => i !== idx))
                }
                className="min-h-[44px] px-3 py-1 bg-green-500/20 hover:bg-green-500/30 text-green-200 rounded-lg text-base font-medium transition shrink-0 flex items-center justify-center"
              >
                Dismiss
              </button>
            </div>
          ))}
        </div>
      )}

      {pageError && (
        <div className="mb-6 bg-rose-500/10 border border-rose-500/20 rounded-xl p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          <p className="text-base text-rose-300">{pageError}</p>
        </div>
      )}

      {loading && orders.length === 0 ? (
        <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-8 text-center flex flex-col items-center justify-center">
          <Loader2 className="w-6 h-6 text-[#00E5B0] animate-spin mb-2" />
          <p className="text-base text-slate-400">Loading orders...</p>
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-8 text-center flex flex-col items-center justify-center">
          <Package className="w-10 h-10 text-slate-600 mb-3" />
          <p className="text-base font-medium text-slate-300 mb-4">
            No orders yet.
          </p>
          <div className="flex flex-col sm:flex-row items-center gap-3 w-full justify-center">
            <Link
              href="/print"
              className="min-h-[44px] w-full sm:w-auto px-5 py-2.5 bg-[#00E5B0] hover:bg-[#00c99a] text-slate-950 text-base font-semibold rounded-xl flex items-center justify-center gap-2 transition"
            >
              <Printer className="w-5 h-5" />
              <span>Print order</span>
            </Link>
            <Link
              href="/parcel"
              className="min-h-[44px] w-full sm:w-auto px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-base font-semibold rounded-xl flex items-center justify-center gap-2 transition"
            >
              <Package className="w-5 h-5" />
              <span>Parcel delivery</span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {orders.map((order) => {
            const cardError = cardErrors[order.order_id];
            const showCode =
              order.partner_assigned &&
              order.job_status !== "COMPLETED" &&
              order.job_status !== "CANCELLED" &&
              order.job_status !== "NO_PARTNER_FOUND";
            const canCancel =
              order.job_status === "SEARCHING_PARTNER" ||
              order.job_status === null;
            const isCancelling = !!cancellingIds[order.order_id];
            const isConfirming = !!confirmingIds[order.order_id];

            return (
              <div
                key={order.order_id}
                className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col gap-3 shadow-lg"
              >
                {/* Header: Kind Badge & Status */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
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
                  </div>

                  <span className="text-base font-medium px-3 py-1 rounded-lg bg-slate-800 text-slate-200 border border-slate-700">
                    {getPlainWordsStatus(order.job_status, order.kind)}
                  </span>
                </div>

                {/* Details */}
                <div className="flex flex-col gap-2 pt-1 text-base">
                  <div className="flex items-start gap-2">
                    <MapPin className="w-5 h-5 text-[#00E5B0] shrink-0 mt-0.5" />
                    <div className="text-base text-white">
                      <span className="text-slate-400">Pickup zone: </span>
                      <span className="font-medium text-white">
                        {order.pickup_zone}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pl-7 pt-1 border-t border-slate-800/80">
                    <div className="text-base text-slate-300">
                      Total:{" "}
                      <span className="font-bold text-white">
                        ₹{order.total_amount}
                      </span>
                    </div>
                    <div className="text-base text-slate-300">
                      Payment: {order.payment_status}
                    </div>
                  </div>

                  {order.partner_assigned &&
                    isActiveOrderStatus(order.job_status) &&
                    partnerContacts[order.order_id] && (
                      <div className="mt-2 bg-slate-950/60 border border-slate-800 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-full bg-brand-teal/15 border border-brand-teal/30 flex items-center justify-center shrink-0">
                            <User className="w-5 h-5 text-brand-teal" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-white text-base truncate">
                                {partnerContacts[order.order_id].name ?? "Partner"}
                              </span>
                              <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 shrink-0">
                                <Star className="w-3 h-3 fill-amber-300 text-amber-300" />
                                {partnerContacts[order.order_id].avgRating !== null
                                  ? `${partnerContacts[order.order_id].avgRating!.toFixed(1)} (${partnerContacts[order.order_id].reviewCount})`
                                  : "New partner"}
                              </span>
                            </div>
                            {partnerContacts[order.order_id].phone && (
                              <p className="text-sm text-slate-400 mt-0.5">
                                {partnerContacts[order.order_id].phone}
                              </p>
                            )}
                          </div>
                        </div>

                        {partnerContacts[order.order_id].phone && (
                          <div className="flex items-center gap-2 shrink-0">
                            <a
                              href={`tel:${partnerContacts[order.order_id].phone}`}
                              className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl bg-brand-teal/15 border border-brand-teal/30 text-brand-teal text-base font-semibold hover:bg-brand-teal/25 transition"
                            >
                              <Phone className="w-4 h-4" />
                              <span>Call</span>
                            </a>
                            <a
                              href={formatWhatsAppUrl(partnerContacts[order.order_id].phone!)}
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

                {/* Handover Code */}
                {showCode ? (
                  <div className="mt-2 bg-brand-teal/10 border border-brand-teal/30 rounded-xl p-4 text-center">
                    <p className="text-sm text-slate-400 font-medium mb-1">
                      Show this code to your partner at handover
                    </p>
                    {codes[order.order_id] ? (
                      <>
                        <div
                          className="text-4xl font-mono font-bold tracking-[0.35em] text-brand-teal select-all py-1"
                          aria-label={`Handover code ${codes[order.order_id]}`}
                        >
                          {codes[order.order_id]}
                        </div>
                        <button
                          type="button"
                          onClick={() => copyCode(order.order_id, codes[order.order_id])}
                          className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-teal min-h-[44px] px-3"
                        >
                          {copiedId === order.order_id ? (
                            <>
                              <Check className="w-4 h-4" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-4 h-4" />
                              Copy code
                            </>
                          )}
                        </button>
                      </>
                    ) : codeFetchErrors[order.order_id] ? (
                      <div className="flex items-center justify-center py-1 text-slate-400 text-sm">
                        <span>Code not available yet. Tap Refresh.</span>
                      </div>
                    ) : (
                      <div className="flex items-center justify-center gap-2 py-1 text-slate-400 text-sm">
                        <Loader2 className="w-5 h-5 animate-spin text-brand-teal" />
                        <span>Loading code...</span>
                      </div>
                    )}
                  </div>
                ) : (
                  order.job_status !== "COMPLETED" &&
                  order.job_status !== "CANCELLED" &&
                  order.job_status !== "NO_PARTNER_FOUND" && (
                    <div className="mt-2 bg-slate-900/60 border border-slate-800 rounded-xl p-3 text-center">
                      <p className="text-sm text-slate-400">
                        No handover code yet. It appears here as soon as a partner
                        accepts your order.
                      </p>
                    </div>
                  )
                )}

                {/* Cancel Button */}
                {canCancel && (
                  <button
                    type="button"
                    onClick={() => handleCancel(order)}
                    disabled={isCancelling}
                    className="min-h-[44px] w-full text-base font-medium rounded-xl border border-rose-500/40 text-rose-300 hover:border-rose-500/60 bg-rose-500/10 hover:bg-rose-500/20 transition disabled:opacity-50 flex items-center justify-center mt-1"
                  >
                    {isCancelling
                      ? "Cancelling..."
                      : isConfirming
                      ? "Tap again to confirm"
                      : "Cancel order"}
                  </button>
                )}

                <RatePartnerSection
                  orderId={order.order_id}
                  orderKind={order.kind}
                  customerId={currentUserId}
                  partnerAssigned={order.partner_assigned}
                  jobStatus={order.job_status}
                  existingRating={reviewsByOrderId[order.order_id] ?? null}
                  onRated={(ratedOrderId, rating) =>
                    setReviewsByOrderId((prev) => ({
                      ...prev,
                      [ratedOrderId]: rating,
                    }))
                  }
                />

                <Link
                  href={`/service-orders/${order.order_id}?kind=${order.kind}`}
                  className="min-h-[44px] w-full px-4 py-2 bg-slate-800/70 hover:bg-slate-800 border border-slate-700/80 text-slate-200 text-sm font-semibold rounded-xl flex items-center justify-between transition"
                >
                  <span>Order details</span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </Link>

                {/* Card Error Display */}
                {cardError && (
                  <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-3 flex items-start gap-2 mt-1">
                    <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                    <p className="text-base text-rose-300">{cardError}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
