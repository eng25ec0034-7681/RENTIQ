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
  User,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatWhatsAppUrl, isActiveOrderStatus } from "@/lib/partner/contact";
import { formatPartnerCode } from "@/lib/partner/code";
import { AvatarLightbox } from "@/components/AvatarLightbox";
import { RatePartnerSection } from "@/components/RatePartnerSection";
import { ShareFileButton } from "@/components/ShareFileButton";
import { OrdersListSkeleton } from "@/components/Skeleton";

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
  const [filePathsByOrderId, setFilePathsByOrderId] = useState<Record<string, string>>({});
  const [openingFileId, setOpeningFileId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [statusMessages, setStatusMessages] = useState<string[]>([]);

  const [codes, setCodes] = useState<Record<string, string>>({});
  const [partnerContacts, setPartnerContacts] = useState<
    Record<
      string,
      {
        partnerId: string | null;
        name: string | null;
        photoUrl?: string | null;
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

  const [cancelModalOrder, setCancelModalOrder] = useState<ServiceOrder | null>(null);
  const [cancelReason, setCancelReason] = useState<string>("");
  const [cancelOtherText, setCancelOtherText] = useState<string>("");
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

    // Show cancellation reason modal
    setCancelModalOrder(order);
    setCancelReason("");
    setCancelOtherText("");
  };

  const handleConfirmCancel = async () => {
    if (!cancelModalOrder) return;

    const finalReason = cancelReason === "Other" ? cancelOtherText.trim() : cancelReason;
    if (!finalReason) {
      setCardErrors((prev) => ({
        ...prev,
        [cancelModalOrder.order_id]: "Please select a reason for cancellation",
      }));
      return;
    }

    setCancelModalOrder(null);
    setCancellingIds((prev) => ({ ...prev, [cancelModalOrder.order_id]: true }));
    setCardErrors((prev) => ({ ...prev, [cancelModalOrder.order_id]: null }));

    try {
      const rpcName =
        cancelModalOrder.kind === "PRINT"
          ? "cancel_my_print_job"
          : "cancel_my_parcel_job";

      // Try to update cancel_reason if the column exists
      try {
        const orderTable = cancelModalOrder.kind === "PRINT" ? "print_orders" : "parcel_orders";
        await supabase
          .from(orderTable)
          .update({ cancel_reason: finalReason })
          .eq("id", cancelModalOrder.order_id);
      } catch {
        // cancel_reason column may not exist yet, ignore error
      }

      const { error } = await supabase.rpc(rpcName, {
        p_order_id: cancelModalOrder.order_id,
      });

      if (error) {
        setCardErrors((prev) => ({
          ...prev,
          [cancelModalOrder.order_id]: error.message || "This order can no longer be cancelled",
        }));
        await loadOrders();
      } else {
        await loadOrders();
      }
    } catch (err: any) {
      setCardErrors((prev) => ({
        ...prev,
        [cancelModalOrder.order_id]: err?.message || "This order can no longer be cancelled",
      }));
      await loadOrders();
    } finally {
      setCancellingIds((prev) => {
        const next = { ...prev };
        delete next[cancelModalOrder.order_id];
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

  const handleOpenFile = async (orderId: string, filePath: string) => {
    setCardErrors((prev) => ({ ...prev, [orderId]: null }));
    const newTab = window.open("", "_blank");
    setOpeningFileId(orderId);
    try {
      const res = await fetch("/api/share/file", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filePath, orderId }),
      });
      const data = await res.json();
      if (!res.ok || !data?.url) {
        newTab?.close();
        setCardErrors((prev) => ({
          ...prev,
          [orderId]: data?.error || "Failed to open file.",
        }));
        return;
      }
      if (newTab) newTab.location.href = data.url;
    } catch (err: unknown) {
      newTab?.close();
      setCardErrors((prev) => ({
        ...prev,
        [orderId]: err instanceof Error ? err.message : "Failed to open file.",
      }));
    } finally {
      setOpeningFileId(null);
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

          const printOrderIds = fetchedOrders
            .filter((o) => o.kind === "PRINT")
            .map((o) => o.order_id);
          if (printOrderIds.length > 0) {
            try {
              const { data: printRows } = await supabase
                .from("print_orders")
                .select("id, file_path")
                .in("id", printOrderIds);
              if (Array.isArray(printRows)) {
                const fileMap: Record<string, string> = {};
                for (const row of printRows) {
                  if (row?.id && typeof row.file_path === "string" && row.file_path) {
                    fileMap[row.id] = row.file_path;
                  }
                }
                setFilePathsByOrderId(fileMap);
              }
            } catch {
              // Ignore print_orders file_path lookup errors
            }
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
    const assignedIds = new Set(
      orders.filter((o) => o.partner_assigned).map((o) => o.order_id)
    );

    setPartnerContacts((prev) => {
      const next: typeof prev = {};
      for (const [id, val] of Object.entries(prev)) {
        if (assignedIds.has(id)) {
          next[id] = val;
        }
      }
      return Object.keys(next).length === Object.keys(prev).length ? prev : next;
    });

    orders.forEach(async (order) => {
      if (!order.partner_assigned) {
        return;
      }

      const isActive = isActiveOrderStatus(order.job_status);

      try {
        const profilePromise = fetch(
          `/api/service-orders/${order.order_id}/partner?kind=${order.kind}`
        )
          .then((res) => (res.ok ? res.json() : null))
          .catch(() => null);

        const contactPromise = isActive
          ? supabase.rpc("get_order_partner_contact", {
              p_kind: order.kind,
              p_order_id: order.order_id,
            })
          : Promise.resolve({ data: null, error: null });

        const cardPromise = isActive
          ? supabase.rpc("get_partner_card", {
              p_order_id: order.order_id,
            })
          : Promise.resolve({ data: null, error: null });

        const jobTable = order.kind === "PRINT" ? "print_jobs" : "parcel_jobs";
        const jobPromise = supabase
          .from(jobTable)
          .select("partner_id")
          .eq("order_id", order.order_id)
          .maybeSingle();

        const [profileJson, contactRes, cardRes, jobRes] = await Promise.all([
          profilePromise,
          contactPromise,
          cardPromise,
          jobPromise,
        ]);

        const apiPartner = profileJson?.partner ?? null;
        const contactRow =
          !contactRes.error && contactRes.data && contactRes.data[0]
            ? contactRes.data[0]
            : null;
        const cardRow =
          !cardRes.error && cardRes.data && Array.isArray(cardRes.data)
            ? cardRes.data[0]
            : !cardRes.error && cardRes.data && !Array.isArray(cardRes.data)
              ? cardRes.data
              : null;
        const partnerId =
          apiPartner?.partnerId ??
          (typeof (contactRow as { partner_id?: unknown } | null)?.partner_id === "string"
            ? (contactRow as { partner_id: string }).partner_id
            : null) ??
          (typeof jobRes.data?.partner_id === "string"
            ? jobRes.data.partner_id
            : null);

        if (!apiPartner && !contactRow && !partnerId) {
          return;
        }

        setPartnerContacts((prev) => ({
          ...prev,
          [order.order_id]: {
            partnerId,
            name: cardRow?.name ?? contactRow?.partner_name ?? apiPartner?.name ?? null,
            photoUrl: cardRow?.photo_url ?? contactRow?.partner_photo_url ?? null,
            phone: isActive ? (contactRow?.partner_phone ?? null) : null,
            avgRating:
              typeof cardRow?.avg_rating === "number"
                ? cardRow.avg_rating
                : typeof contactRow?.partner_avg_rating === "number"
                  ? contactRow.partner_avg_rating
                  : typeof apiPartner?.avgRating === "number"
                    ? apiPartner.avgRating
                    : null,
            reviewCount:
              typeof cardRow?.review_count === "number"
                ? cardRow.review_count
                : typeof contactRow?.partner_review_count === "number"
                  ? contactRow.partner_review_count
                  : typeof apiPartner?.reviewCount === "number"
                    ? apiPartner.reviewCount
                    : 0,
          },
        }));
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
        <OrdersListSkeleton count={3} />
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
          {orders.map((order, idx) => {
            const cardError = cardErrors[order.order_id];
            const showCode =
              order.partner_assigned &&
              order.job_status !== "COMPLETED" &&
              order.job_status !== "CANCELLED" &&
              order.job_status !== "NO_PARTNER_FOUND";
            const canCancel =
              order.job_status !== "COMPLETED" &&
              order.job_status !== "CANCELLED" &&
              order.job_status !== "NO_PARTNER_FOUND";
            const isCancelling = !!cancellingIds[order.order_id];
            const isConfirming = !!confirmingIds[order.order_id];

            return (
              <div
                key={order.order_id}
                style={{ "--i": Math.min(idx, 11) } as React.CSSProperties}
                className="bg-white border border-slate-200 rounded-lg p-3 flex flex-col gap-2 shadow-sm rq-slide-up rq-stagger"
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
                    <div className="text-base text-slate-600">
                      Total:{" "}
                      <span className="font-bold text-slate-600">
                        ₹{order.total_amount}
                      </span>
                    </div>
                    <div className="text-base text-slate-600">
                      Payment: {order.payment_status}
                    </div>
                  </div>

                  {order.partner_assigned &&
                    partnerContacts[order.order_id] && (
                      <div className="mt-2 rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            {partnerContacts[order.order_id].photoUrl ? (
                              <AvatarLightbox
                                src={partnerContacts[order.order_id].photoUrl}
                                alt={partnerContacts[order.order_id].name ?? "Partner"}
                              >
                                <img
                                  src={partnerContacts[order.order_id].photoUrl!}
                                  alt={partnerContacts[order.order_id].name ?? "Partner"}
                                  className="w-11 h-11 rounded-full object-cover border border-brand-teal/25 shrink-0"
                                />
                              </AvatarLightbox>
                            ) : (
                              <div className="w-11 h-11 rounded-full bg-brand-teal/15 border border-brand-teal/30 text-brand-teal font-bold text-sm flex items-center justify-center shrink-0">
                                {(partnerContacts[order.order_id].name ?? "P")
                                  .split(" ")
                                  .map((w) => w[0])
                                  .join("")
                                  .slice(0, 2)
                                  .toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-slate-800 truncate">
                                {partnerContacts[order.order_id].name ?? "Partner"}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {partnerContacts[order.order_id].partnerId
                                  ? `Partner ID: ${formatPartnerCode(
                                      (partnerContacts[order.order_id] as { email?: string | null }).email,
                                      partnerContacts[order.order_id].partnerId
                                    )}`
                                  : "Assigned partner"}
                              </p>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-sm font-bold text-amber-500">
                              {(partnerContacts[order.order_id].reviewCount ?? 0) > 0 &&
                              partnerContacts[order.order_id].avgRating !== null
                                ? `★ ${Number(partnerContacts[order.order_id].avgRating).toFixed(1)}`
                                : "New partner"}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {(partnerContacts[order.order_id].reviewCount ?? 0) > 0
                                ? `${partnerContacts[order.order_id].reviewCount} reviews`
                                : "No reviews yet"}
                            </p>
                          </div>
                        </div>

                        {isActiveOrderStatus(order.job_status) &&
                          partnerContacts[order.order_id].phone && (
                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 flex-wrap">
                            <p className="text-sm text-slate-600">
                              {partnerContacts[order.order_id].phone}
                            </p>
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

                  {order.kind === "PRINT" && filePathsByOrderId[order.order_id] && (
                    <div className="mt-2 rounded-xl border border-slate-200 bg-white p-3 flex items-center justify-between gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenFile(order.order_id, filePathsByOrderId[order.order_id])
                        }
                        disabled={openingFileId === order.order_id}
                        className="min-h-[44px] flex-1 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold inline-flex items-center justify-center gap-2 transition disabled:opacity-50"
                      >
                        {openingFileId === order.order_id ? (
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
                      <ShareFileButton
                        filePath={filePathsByOrderId[order.order_id]}
                        orderId={order.order_id}
                      />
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
                  className="min-h-[44px] w-full px-4 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-sm font-semibold rounded-xl flex items-center justify-between transition"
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

      {/* Cancellation Reason Modal */}
      {cancelModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-white">Cancel Order</h2>
              <button
                type="button"
                onClick={() => setCancelModalOrder(null)}
                className="w-10 h-10 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center min-h-[44px] min-w-[44px]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mb-4">
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Reason for cancellation
              </label>
              <div className="flex flex-col gap-2">
                {["Ordered by mistake", "Wrong details", "Taking too long", "Found elsewhere", "Other"].map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => {
                      setCancelReason(reason);
                      setCancelOtherText("");
                    }}
                    className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl border text-sm font-medium text-left transition ${
                      cancelReason === reason
                        ? "bg-brand-teal border-brand-teal text-slate-950"
                        : "bg-slate-950 border-slate-700 text-slate-200 hover:border-slate-600"
                    }`}
                  >
                    {reason}
                  </button>
                ))}
              </div>
            </div>

            {cancelReason === "Other" && (
              <div className="mb-4">
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Please specify
                </label>
                <textarea
                  value={cancelOtherText}
                  onChange={(e) => setCancelOtherText(e.target.value)}
                  placeholder="Enter your reason..."
                  rows={3}
                  className="w-full px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:border-brand-teal resize-none"
                />
              </div>
            )}

            <button
              type="button"
              onClick={handleConfirmCancel}
              disabled={!cancelReason || (cancelReason === "Other" && !cancelOtherText.trim())}
              className="w-full min-h-[44px] px-4 py-2.5 bg-rose-500 hover:bg-rose-600 text-white text-base font-semibold rounded-xl flex items-center justify-center gap-2 transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Confirm cancellation
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
