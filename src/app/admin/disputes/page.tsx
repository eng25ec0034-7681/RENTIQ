"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Loader2, AlertCircle, MessageSquare, Image as ImageIcon, User, Package, Book, ChevronLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const supabase = createClient();

interface Report {
  id: string;
  reporter_id: string;
  target_type: "USER" | "LISTING" | "RENTAL" | "MESSAGE";
  target_id: string;
  reason: string;
  created_at: string;
}

interface ReportDetail {
  report: Report;
  reporter_name: string | null;
  target_name: string | null;
  order?: any;
  listing?: any;
  photos?: any[];
  messages?: any[];
}

export default function AdminDisputesPage() {
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [reports, setReports] = useState<ReportDetail[]>([]);
  const [selectedReport, setSelectedReport] = useState<ReportDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: authData } = await supabase.auth.getUser();
      if (!authData?.user) {
        setIsAdmin(false);
        setLoading(false);
        return;
      }

      // Check if user is admin
      const { data: roleData } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", authData.user.id)
        .in("role", ["admin", "super_admin"])
        .maybeSingle();

      if (!roleData) {
        setIsAdmin(false);
        setLoading(false);
        return;
      }

      setIsAdmin(true);

      // Load reports with reporter info
      const { data: reportsData, error: reportsError } = await supabase
        .from("reports")
        .select(`
          id,
          reporter_id,
          target_type,
          target_id,
          reason,
          created_at,
          profiles!reporter_profiles(name)
        `)
        .order("created_at", { ascending: false })
        .limit(50);

      if (reportsError) {
        setError(reportsError.message || "Failed to load reports");
        return;
      }

      const enrichedReports: ReportDetail[] = (reportsData || []).map((r: any) => ({
        report: {
          id: r.id,
          reporter_id: r.reporter_id,
          target_type: r.target_type,
          target_id: r.target_id,
          reason: r.reason,
          created_at: r.created_at,
        },
        reporter_name: r.profiles?.name || null,
        target_name: null,
      }));

      setReports(enrichedReports);
    } catch (err: any) {
      setError(err?.message || "Failed to load reports");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadReportDetail = useCallback(async (report: ReportDetail) => {
    setLoadingDetail(true);
    try {
      let targetName = null;
      let order: any = null;
      let listing: any = null;
      let photos: any[] = [];
      let messages: any[] = [];

      // Load target info based on type
      if (report.report.target_type === "USER") {
        const { data: targetProfile } = await supabase
          .from("profiles")
          .select("name")
          .eq("id", report.report.target_id)
          .maybeSingle();
        targetName = targetProfile?.name || null;
      } else if (report.report.target_type === "LISTING") {
        const { data: listingData } = await supabase
          .from("listings")
          .select("title, listing_photos(storage_path)")
          .eq("id", report.report.target_id)
          .maybeSingle();
        if (listingData) {
          targetName = listingData.title;
          listing = listingData;
        }
      } else if (report.report.target_type === "RENTAL") {
        // Load rental with photos
        const { data: rentalData } = await supabase
          .from("rentals")
          .select(`
            id,
            renter_id,
            owner_id,
            start_date,
            end_date,
            status,
            profiles!renter_profiles(name),
            profiles!owner_profiles(name)
          `)
          .eq("id", report.report.target_id)
          .maybeSingle();

        if (rentalData) {
          targetName = `Rental ${rentalData.id.slice(0, 8)}`;
          order = rentalData;

          // Load rental evidence photos
          const { data: evidenceData } = await supabase
            .from("rental_evidence")
            .select("photo_paths, type")
            .eq("rental_id", report.report.target_id);

          if (evidenceData) {
            photos = evidenceData;
          }
        }
      } else if (report.report.target_type === "MESSAGE") {
        // Load conversation messages
        const { data: messageData } = await supabase
          .from("messages")
          .select("conversation_id")
          .eq("id", report.report.target_id)
          .maybeSingle();

        if (messageData) {
          targetName = `Message ${messageData.conversation_id.slice(0, 8)}`;

          const { data: msgs } = await supabase
            .from("messages")
            .select("sender_id, content, created_at, profiles!sender_profiles(name)")
            .eq("conversation_id", messageData.conversation_id)
            .order("created_at", { ascending: true })
            .limit(50);

          if (msgs) {
            messages = msgs;
          }
        }
      }

      setSelectedReport({
        ...report,
        target_name: targetName,
        order,
        listing,
        photos,
        messages,
      });
    } catch (err: any) {
      console.error("Failed to load report detail:", err);
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center min-h-[50vh] px-4">
        <Loader2 className="w-8 h-8 text-[#00E5B0] animate-spin mb-2" />
        <p className="text-slate-400">Loading disputes...</p>
      </div>
    );
  }

  if (isAdmin === false) {
    return (
      <div className="flex-1 flex items-center justify-center min-h-[50vh] px-4">
        <AlertCircle className="w-12 h-12 text-rose-400 mb-4" />
        <p className="text-slate-300">Access denied. Admin privileges required.</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex-1 flex items-center justify-center min-h-[50vh] px-4">
        <AlertCircle className="w-12 h-12 text-rose-400 mb-4" />
        <p className="text-slate-300">{error}</p>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col px-4 py-6 max-w-6xl mx-auto w-full">
      <header className="mb-6">
        <Link
          href="/admin"
          className="inline-flex items-center gap-1 text-sm font-semibold text-brand-teal min-h-[44px]"
        >
          <ChevronLeft className="w-4 h-4" />
          Admin Dashboard
        </Link>
        <h1 className="text-2xl font-bold text-white tracking-tight mt-2">Disputes & Reports</h1>
        <p className="text-sm text-slate-400 mt-1">
          Review user reports, orders, photos, and chat history together.
        </p>
      </header>

      {selectedReport ? (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => setSelectedReport(null)}
            className="min-h-[44px] px-4 py-2 bg-slate-900 border border-slate-800 text-slate-200 text-sm font-medium rounded-xl flex items-center gap-2"
          >
            <ChevronLeft className="w-4 h-4" />
            Back to reports
          </button>

          {/* Report Info */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <h2 className="text-lg font-bold text-white mb-4">Report Details</h2>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-slate-400">Reported by:</span>
                <span className="text-white ml-2">{selectedReport.reporter_name || "Unknown"}</span>
              </div>
              <div>
                <span className="text-slate-400">Target type:</span>
                <span className="text-white ml-2">{selectedReport.report.target_type}</span>
              </div>
              <div>
                <span className="text-slate-400">Target:</span>
                <span className="text-white ml-2">{selectedReport.target_name || selectedReport.report.target_id}</span>
              </div>
              <div>
                <span className="text-slate-400">Date:</span>
                <span className="text-white ml-2">{new Date(selectedReport.report.created_at).toLocaleString()}</span>
              </div>
            </div>
            <div className="mt-4">
              <span className="text-slate-400 text-sm">Reason:</span>
              <p className="text-white mt-1">{selectedReport.report.reason}</p>
            </div>
          </div>

          {/* Order Details */}
          {selectedReport.order && (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
              <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                <Package className="w-5 h-5" />
                Order Details
              </h2>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-slate-400">Renter:</span>
                  <span className="text-white ml-2">{selectedReport.order.profiles?.renter_profiles?.name || "Unknown"}</span>
                </div>
                <div>
                  <span className="text-slate-400">Owner:</span>
                  <span className="text-white ml-2">{selectedReport.order.profiles?.owner_profiles?.name || "Unknown"}</span>
                </div>
                <div>
                  <span className="text-slate-400">Dates:</span>
                  <span className="text-white ml-2">{selectedReport.order.start_date} to {selectedReport.order.end_date}</span>
                </div>
                <div>
                  <span className="text-slate-400">Status:</span>
                  <span className="text-white ml-2">{selectedReport.order.status}</span>
                </div>
              </div>
            </div>
          )}

          {/* Photos */}
          {selectedReport.photos && selectedReport.photos.length > 0 && (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
              <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                <ImageIcon className="w-5 h-5" />
                Evidence Photos
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {selectedReport.photos.map((photo: any, idx: number) => (
                  <div key={idx} className="aspect-square bg-slate-950 rounded-lg border border-slate-700 flex items-center justify-center">
                    <span className="text-xs text-slate-500">{photo.type}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Chat Messages */}
          {selectedReport.messages && selectedReport.messages.length > 0 && (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
              <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                <MessageSquare className="w-5 h-5" />
                Chat History
              </h2>
              <div className="space-y-3 max-h-96 overflow-y-auto">
                {selectedReport.messages.map((msg: any, idx: number) => (
                  <div
                    key={idx}
                    className={`p-3 rounded-lg max-w-[80%] ${
                      msg.sender_id === selectedReport.report.reporter_id
                        ? "bg-brand-teal/20 text-brand-teal ml-auto"
                        : "bg-slate-800 text-slate-200"
                    }`}
                  >
                    <div className="text-xs text-slate-400 mb-1">
                      {msg.profiles?.sender_profiles?.name || "Unknown"} • {new Date(msg.created_at).toLocaleString()}
                    </div>
                    <p className="text-sm">{msg.content}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <h2 className="text-lg font-bold text-white mb-4">All Reports</h2>
          {reports.length === 0 ? (
            <p className="text-slate-400">No reports yet.</p>
          ) : (
            <div className="space-y-3">
              {reports.map((report) => (
                <div
                  key={report.report.id}
                  className="p-4 border border-slate-800 rounded-xl hover:border-slate-700 transition cursor-pointer"
                  onClick={() => loadReportDetail(report)}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="px-2 py-1 rounded text-xs font-medium bg-slate-800 text-slate-300">
                          {report.report.target_type}
                        </span>
                        <span className="text-xs text-slate-500">
                          {new Date(report.report.created_at).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-sm text-slate-300 line-clamp-2">{report.report.reason}</p>
                      <p className="text-xs text-slate-500 mt-1">
                        Reported by: {report.reporter_name || "Unknown"}
                      </p>
                    </div>
                    <ChevronLeft className="w-5 h-5 text-slate-600 rotate-180" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
