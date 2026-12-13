"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Package,
  RefreshCw,
} from "lucide-react";

type ReportStatus = "open" | "resolved" | "dismissed";

interface ReportSummary {
  id: string;
  order_id: string;
  reporter_id: string;
  reporter_name: string;
  target_type: string;
  target_id: string;
  reason: string;
  status: ReportStatus;
  created_at: string;
}

interface ReportDetailData {
  order: {
    kind: string;
    id: string;
    status?: string;
    total_amount?: number;
    payment_status?: string;
    pickup_zone?: string;
    drop_point?: string;
    start_date?: string;
    end_date?: string;
    fulfillment?: string;
  } | null;
  customer_name: string | null;
  partner_name: string | null;
  photos: Array<{
    id: string;
    label: string;
    url: string;
    created_at?: string;
  }>;
  messages: Array<{
    id: string;
    sender_id: string;
    sender_name: string;
    body: string;
    created_at: string;
  }>;
}

const STATUS_BADGE: Record<ReportStatus, string> = {
  open: "bg-amber-50 text-amber-800 border-amber-200",
  resolved: "bg-emerald-50 text-emerald-800 border-emerald-200",
  dismissed: "bg-slate-100 text-slate-600 border-slate-200",
};

export function AdminDisputesClient() {
  const [loading, setLoading] = useState(true);
  const [reports, setReports] = useState<ReportSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [detailsById, setDetailsById] = useState<Record<string, ReportDetailData>>({});
  const [loadingDetailId, setLoadingDetailId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/disputes");
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to load reports");
      }
      setReports(Array.isArray(data?.reports) ? data.reports : []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load reports");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleToggleRow = async (reportId: string) => {
    if (expandedId === reportId) {
      setExpandedId(null);
      return;
    }

    setExpandedId(reportId);
    setStatusError(null);

    if (detailsById[reportId]) return;

    setLoadingDetailId(reportId);
    try {
      const res = await fetch(`/api/admin/disputes?id=${encodeURIComponent(reportId)}`);
      const data = await res.json();
      if (res.ok && data?.detail) {
        setDetailsById((prev) => ({ ...prev, [reportId]: data.detail }));
      }
    } catch {
      // Keep graceful empty detail
    } finally {
      setLoadingDetailId(null);
    }
  };

  const handleStatusChange = async (reportId: string, nextStatus: ReportStatus) => {
    setUpdatingId(reportId);
    setStatusError(null);
    try {
      const res = await fetch("/api/admin/disputes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: reportId, status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to update status");
      }
      setReports((prev) =>
        prev.map((r) => (r.id === reportId ? { ...r, status: nextStatus } : r))
      );
    } catch (err: unknown) {
      setStatusError(err instanceof Error ? err.message : "Failed to update status");
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="flex-1 flex flex-col px-4 py-6 max-w-4xl mx-auto w-full">
      <div className="flex items-center justify-between mb-4">
        <Link
          href="/admin/partners"
          className="inline-flex items-center gap-1 text-sm font-semibold text-brand-teal min-h-[44px]"
        >
          <ChevronLeft className="w-4 h-4" />
          Admin Partners
        </Link>
        <button
          type="button"
          onClick={loadReports}
          disabled={loading}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      <header className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          Disputes &amp; Reports
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Newest reports first. Tap a row to inspect order details, photos, and chat history.
        </p>
      </header>

      {error && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-4 flex items-start gap-2.5">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <p className="text-sm text-rose-700">{error}</p>
        </div>
      )}

      {statusError && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <p className="text-xs text-rose-700">{statusError}</p>
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 flex items-center justify-center gap-2 text-slate-500 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-brand-teal" />
          <span>Loading reports...</span>
        </div>
      ) : reports.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No reports filed yet.
        </div>
      ) : (
        <div className="space-y-3">
          {reports.map((report) => {
            const isExpanded = expandedId === report.id;
            const detail = detailsById[report.id];
            const isLoadingDetail = loadingDetailId === report.id;

            return (
              <div
                key={report.id}
                className="rounded-2xl border border-slate-200 bg-white overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => handleToggleRow(report.id)}
                  className="w-full text-left p-4 flex items-start justify-between gap-3 hover:bg-slate-50/70 transition"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                        Order: {report.order_id.slice(0, 8)}
                      </span>
                      <span
                        className={`text-[11px] font-semibold uppercase px-2 py-0.5 rounded-full border ${STATUS_BADGE[report.status]}`}
                      >
                        {report.status}
                      </span>
                      <span className="text-xs text-slate-500">
                        {new Date(report.created_at).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-slate-900">
                      {report.reason}
                    </p>
                    <p className="text-xs text-slate-500">
                      Reporter: <span className="font-semibold text-slate-700">{report.reporter_name}</span>
                    </p>
                  </div>
                  <span className="shrink-0 mt-1 text-slate-400">
                    {isExpanded ? (
                      <ChevronUp className="w-5 h-5" />
                    ) : (
                      <ChevronDown className="w-5 h-5" />
                    )}
                  </span>
                </button>

                {isExpanded && (
                  <div className="border-t border-slate-100 bg-slate-50/50 p-4 space-y-4">
                    {/* Status control */}
                    <div className="flex items-center justify-between gap-3 flex-wrap rounded-xl border border-slate-200 bg-white p-3">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Report status
                      </span>
                      <div className="flex items-center gap-2">
                        {(["open", "resolved", "dismissed"] as const).map((statusOption) => {
                          const active = report.status === statusOption;
                          return (
                            <button
                              key={statusOption}
                              type="button"
                              disabled={updatingId === report.id}
                              onClick={() => handleStatusChange(report.id, statusOption)}
                              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold capitalize border transition disabled:opacity-50 ${
                                active
                                  ? "bg-brand-teal text-slate-950 border-brand-teal"
                                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                              }`}
                            >
                              {statusOption}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {isLoadingDetail ? (
                      <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
                        <Loader2 className="w-4 h-4 animate-spin text-brand-teal" />
                        <span>Loading case details...</span>
                      </div>
                    ) : (
                      <>
                        {/* Order, Customer, Partner Details */}
                        <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                            <Package className="w-3.5 h-3.5 text-brand-teal" />
                            <span>Order Details</span>
                          </h3>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                            <div>
                              <span className="text-slate-500">Order ID: </span>
                              <span className="font-mono text-slate-800">{report.order_id}</span>
                            </div>
                            <div>
                              <span className="text-slate-500">Customer: </span>
                              <span className="font-semibold text-slate-800">
                                {detail?.customer_name || "Unavailable"}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-500">Assigned Partner: </span>
                              <span className="font-semibold text-slate-800">
                                {detail?.partner_name || "Unassigned"}
                              </span>
                            </div>
                            {detail?.order && (
                              <>
                                <div>
                                  <span className="text-slate-500">Type / Status: </span>
                                  <span className="font-semibold text-slate-800">
                                    {detail.order.kind} ({detail.order.status ?? "N/A"})
                                  </span>
                                </div>
                                {typeof detail.order.total_amount === "number" && (
                                  <div>
                                    <span className="text-slate-500">Total: </span>
                                    <span className="font-semibold text-slate-800">
                                      ₹{detail.order.total_amount}
                                    </span>
                                  </div>
                                )}
                                {detail.order.pickup_zone && (
                                  <div>
                                    <span className="text-slate-500">Pickup / Drop: </span>
                                    <span className="text-slate-800">
                                      {detail.order.pickup_zone}
                                      {detail.order.drop_point ? ` → ${detail.order.drop_point}` : ""}
                                    </span>
                                  </div>
                                )}
                                {detail.order.start_date && (
                                  <div>
                                    <span className="text-slate-500">Dates: </span>
                                    <span className="text-slate-800">
                                      {detail.order.start_date} to {detail.order.end_date}
                                    </span>
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        </div>

                        {/* Pickup & Delivery Photos */}
                        <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                            <ImageIcon className="w-3.5 h-3.5 text-brand-teal" />
                            <span>Pickup &amp; Delivery Photos</span>
                          </h3>
                          {detail?.photos && detail.photos.length > 0 ? (
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                              {detail.photos.map((photo) => (
                                <a
                                  key={photo.id}
                                  href={photo.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="block rounded-lg border border-slate-200 overflow-hidden bg-slate-50"
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={photo.url}
                                    alt={photo.label}
                                    className="w-full h-24 object-cover"
                                  />
                                  <p className="text-[11px] font-medium text-slate-600 px-2 py-1 truncate">
                                    {photo.label}
                                  </p>
                                </a>
                              ))}
                            </div>
                          ) : (
                            <p className="text-xs text-slate-400">No photos recorded for this order.</p>
                          )}
                        </div>

                        {/* Conversation Messages */}
                        <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                            <MessageSquare className="w-3.5 h-3.5 text-brand-teal" />
                            <span>Conversation Messages</span>
                          </h3>
                          {detail?.messages && detail.messages.length > 0 ? (
                            <div className="space-y-2 max-h-64 overflow-y-auto">
                              {detail.messages.map((msg) => (
                                <div
                                  key={msg.id}
                                  className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                                >
                                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 mb-0.5">
                                    <span className="font-semibold text-slate-700">
                                      {msg.sender_name}
                                    </span>
                                    <span>{new Date(msg.created_at).toLocaleString()}</span>
                                  </div>
                                  <p className="text-slate-800">{msg.body}</p>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-xs text-slate-400">
                              No conversation messages for this order.
                            </p>
                          )}
                        </div>
                      </>
                    )}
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
