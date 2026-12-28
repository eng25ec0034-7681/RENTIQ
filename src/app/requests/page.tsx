"use client";

import { useState, useEffect, useCallback } from "react";
import {
  HandHelping,
  Loader2,
  Check,
  X,
  Star,
  User,
  Trash2,
  Package,
  Phone,
  MessageCircle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useRealtimeRefresh } from "@/lib/hooks/useRealtimeRefresh";
import { markRequestsSeen } from "@/lib/requests/unseen";

function formatTimeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function formatWaUrl(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${normalized}`;
}

interface RentalRequest {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  category: string | null;
  max_price_per_day: number | null;
  needed_from: string | null;
  needed_until: string | null;
  status: string;
  created_at: string;
}

interface RequestOffer {
  id: string;
  request_id: string;
  owner_id: string;
  listing_id: string | null;
  price_per_day: number;
  message: string | null;
  status: "PENDING" | "ACCEPTED" | "DECLINED" | "WITHDRAWN";
  created_at: string;
  owner?: {
    name: string | null;
    profile_photo_url: string | null;
    avg_rating?: number | null;
    review_count?: number | null;
    phone?: string | null;
  } | null;
  listing?: {
    id: string;
    title: string;
    images: string[] | null;
  } | null;
}

interface MyListing {
  id: string;
  title: string;
  price_per_day: number;
  images: string[] | null;
}

const supabase = createClient();

export default function RequestsPage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [requests, setRequests] = useState<RentalRequest[]>([]);
  const [offersByRequest, setOffersByRequest] = useState<
    Record<string, RequestOffer[]>
  >({});
  const [myListings, setMyListings] = useState<MyListing[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Offer sheet state
  const [activeRequest, setActiveRequest] = useState<RentalRequest | null>(
    null
  );
  const [selectedListingId, setSelectedListingId] = useState<string>("");
  const [pricePerDay, setPricePerDay] = useState<string>("");
  const [offerMessage, setOfferMessage] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  // Create request sheet state
  const [showCreateSheet, setShowCreateSheet] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState("Electronics");
  const [newDescription, setNewDescription] = useState("");
  const [newNeededUntil, setNewNeededUntil] = useState("");
  const [creatingRequest, setCreatingRequest] = useState(false);

  // Delete request confirm dialog
  const [confirmDeleteRequest, setConfirmDeleteRequest] =
    useState<RentalRequest | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setLoading(false);
        return;
      }
      setUserId(user.id);
      markRequestsSeen(user.id);

      const [reqRes, listingsRes] = await Promise.all([
        supabase
          .from("rental_requests")
          .select("*")
          .order("created_at", { ascending: false }),
        supabase
          .from("listings")
          .select("id, title, price_per_day, images")
          .eq("owner_id", user.id)
          .eq("is_available", true),
      ]);

      const fetchedRequests = (reqRes.data as RentalRequest[]) || [];
      if (reqRes.error) {
        setError(reqRes.error.message);
      } else {
        setRequests(fetchedRequests);
      }

      if (!listingsRes.error && listingsRes.data) {
        setMyListings(listingsRes.data as MyListing[]);
      }

      const requestIds = fetchedRequests.map((r) => r.id);
      if (requestIds.length > 0) {
        const offersRes = await supabase
          .from("request_offers")
          .select(
            "id, request_id, owner_id, price_per_day, message, status, listing_id, created_at"
          )
          .in("request_id", requestIds)
          .order("created_at", { ascending: false });

        if (offersRes.error) {
          console.error("Failed to load offers:", offersRes.error);
          setError("Could not load offers");
        } else if (offersRes.data) {
          const rawOffers = offersRes.data as RequestOffer[];
          const ownerIds = Array.from(
            new Set(rawOffers.map((o) => o.owner_id).filter(Boolean))
          );
          const listingIds = Array.from(
            new Set(
              rawOffers
                .map((o) => o.listing_id)
                .filter((id): id is string => Boolean(id))
            )
          );

          const [ownersRes, linkedListingsRes] = await Promise.all([
            ownerIds.length > 0
              ? supabase
                  .from("profiles")
                  .select("id, name, profile_photo_url")
                  .in("id", ownerIds)
              : Promise.resolve({ data: [], error: null }),
            listingIds.length > 0
              ? supabase
                  .from("listings")
                  .select("id, title, images")
                  .in("id", listingIds)
              : Promise.resolve({ data: [], error: null }),
          ]);

          const ownerMap = new Map<
            string,
            { name: string | null; profile_photo_url: string | null }
          >();
          if (ownersRes.data) {
            for (const p of ownersRes.data as {
              id: string;
              name: string | null;
              profile_photo_url: string | null;
            }[]) {
              ownerMap.set(p.id, {
                name: p.name,
                profile_photo_url: p.profile_photo_url,
              });
            }
          }

          const listingMap = new Map<
            string,
            { id: string; title: string; images: string[] | null }
          >();
          if (linkedListingsRes.data) {
            for (const l of linkedListingsRes.data as {
              id: string;
              title: string;
              images: string[] | null;
            }[]) {
              listingMap.set(l.id, l);
            }
          }

          const grouped: Record<string, RequestOffer[]> = {};
          for (const offer of rawOffers) {
            const enriched: RequestOffer = {
              ...offer,
              owner: ownerMap.get(offer.owner_id) ?? null,
              listing: offer.listing_id
                ? listingMap.get(offer.listing_id) ?? null
                : null,
            };
            if (!grouped[offer.request_id]) grouped[offer.request_id] = [];
            grouped[offer.request_id].push(enriched);
          }
          setOffersByRequest(grouped);
        }

        // For the signed-in user's own requests, fetch full offer cards via RPC
        const myRequests = fetchedRequests.filter((r) => r.user_id === user.id);
        if (myRequests.length > 0) {
          const rpcResults = await Promise.all(
            myRequests.map((r) =>
              supabase.rpc("get_my_request_offers", { p_request_id: r.id })
            )
          );
          setOffersByRequest((prev) => {
            const next = { ...prev };
            myRequests.forEach((r, idx) => {
              const res = rpcResults[idx];
              if (!res.error && Array.isArray(res.data)) {
                next[r.id] = (res.data as any[]).map((row) => ({
                  id: row.id ?? row.offer_id,
                  request_id: r.id,
                  owner_id: row.owner_id,
                  listing_id: row.listing_id ?? null,
                  price_per_day: Number(row.price_per_day),
                  message: row.message ?? null,
                  status: row.status,
                  created_at: row.created_at,
                  owner: {
                    name: row.owner_name ?? row.name ?? null,
                    profile_photo_url:
                      row.owner_photo_url ?? row.profile_photo_url ?? null,
                    avg_rating:
                      typeof row.avg_rating === "number" ? row.avg_rating : null,
                    review_count:
                      typeof row.review_count === "number"
                        ? row.review_count
                        : 0,
                    phone:
                      row.status === "PENDING" || row.status === "ACCEPTED"
                        ? (row.owner_phone ?? row.phone ?? null)
                        : null,
                  },
                  listing: null,
                }));
              }
            });
            return next;
          });
        }
      } else {
        setOffersByRequest({});
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load requests.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useRealtimeRefresh(
    "requests-feed-realtime",
    ["rental_requests", "request_offers"],
    loadData,
    Boolean(userId)
  );

  const openOfferSheet = (req: RentalRequest) => {
    setActiveRequest(req);
    setSelectedListingId("");
    setPricePerDay(req.max_price_per_day ? String(req.max_price_per_day) : "");
    setOfferMessage("");
  };

  const handleSubmitOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRequest || !userId) return;

    const numericPrice = Number(pricePerDay);
    if (!numericPrice || numericPrice <= 0) {
      setError("Enter a valid price per day.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const { error: insertError } = await supabase
        .from("request_offers")
        .upsert(
          {
            request_id: activeRequest.id,
            owner_id: userId,
            listing_id: selectedListingId || null,
            price_per_day: numericPrice,
            message: offerMessage.trim() || null,
            status: "PENDING",
          },
          { onConflict: "request_id,owner_id" }
        );

      if (insertError) {
        const msg =
          insertError.code === "23505" ||
          insertError.message?.toLowerCase().includes("duplicate") ||
          insertError.message?.toLowerCase().includes("unique")
            ? "You have already sent an offer for this request."
            : "Could not send your offer. Please try again.";
        throw new Error(msg);
      }

      // Notify the poster via existing notifications table
      await supabase.from("notifications").insert({
        user_id: activeRequest.user_id,
        type: "request_offer",
        title: "New offer on your request",
        body: `Someone offered "${activeRequest.title}" for ₹${numericPrice}/day.`,
        link: "/requests",
      });

      setActiveRequest(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send offer.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdrawOffer = async (offerId: string) => {
    setActionBusyId(offerId);
    setError(null);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        throw new Error("You must be signed in to withdraw an offer.");
      }

      const { data, error: updError } = await supabase
        .from("request_offers")
        .update({ status: "WITHDRAWN" })
        .eq("id", offerId)
        .eq("owner_id", user.id)
        .select()
        .single();

      console.log({ data, error: updError });

      if (updError) {
        throw new Error(updError.message);
      }
      if (!data) {
        throw new Error("Withdraw failed: update policy did not match this offer.");
      }

      setOffersByRequest((prev) => {
        const next: Record<string, RequestOffer[]> = {};
        for (const [reqId, list] of Object.entries(prev)) {
          next[reqId] = list.map((o) =>
            o.id === offerId ? { ...o, status: data.status } : o
          );
        }
        return next;
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to withdraw offer."
      );
    } finally {
      setActionBusyId(null);
    }
  };

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId || !newTitle.trim()) return;
    setCreatingRequest(true);
    setError(null);
    try {
      const title = newTitle.trim();
      const { error: insertError } = await supabase
        .from("rental_requests")
        .insert({
          user_id: userId,
          title,
          category: newCategory,
          description: newDescription.trim() || null,
          needed_until: newNeededUntil || null,
          status: "OPEN",
        });

      if (insertError) throw new Error(insertError.message);

      // Notify every user who is not the poster
      const { data: otherProfiles } = await supabase
        .from("profiles")
        .select("id")
        .neq("id", userId);

      if (otherProfiles && otherProfiles.length > 0) {
        const rows = (otherProfiles as { id: string }[]).map((p) => ({
          user_id: p.id,
          type: "rental_request",
          title: `New rental request: ${title}`,
          body: newDescription.trim() || `Category: ${newCategory}`,
          link: "/requests",
        }));
        await supabase.from("notifications").insert(rows);
      }

      setShowCreateSheet(false);
      setNewTitle("");
      setNewDescription("");
      setNewNeededUntil("");
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to post request."
      );
    } finally {
      setCreatingRequest(false);
    }
  };

  const handleUpdateRequestStatus = async (
    requestId: string,
    status: "FULFILLED" | "CLOSED"
  ) => {
    if (!userId) return;
    setActionBusyId(requestId);
    setError(null);
    try {
      const { error: updError } = await supabase
        .from("rental_requests")
        .update({ status })
        .eq("id", requestId)
        .eq("user_id", userId);
      if (updError) throw new Error(updError.message);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update request."
      );
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDeleteRequest = async (requestId: string) => {
    if (!userId) return;
    setDeletingId(requestId);
    setError(null);
    try {
      const { error: delError } = await supabase
        .from("rental_requests")
        .delete()
        .eq("id", requestId)
        .eq("user_id", userId);

      if (delError) throw new Error(delError.message);

      setRequests((prev) => prev.filter((r) => r.id !== requestId));
      setConfirmDeleteRequest(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to remove request."
      );
      setConfirmDeleteRequest(null);
    } finally {
      setDeletingId(null);
    }
  };

  const handleAcceptOffer = async (offer: RequestOffer) => {
    setActionBusyId(offer.id);
    setError(null);
    try {
      const { error: acceptError } = await supabase
        .from("request_offers")
        .update({ status: "ACCEPTED" })
        .eq("id", offer.id);

      if (acceptError) throw new Error(acceptError.message);

      await supabase
        .from("request_offers")
        .update({ status: "DECLINED" })
        .eq("request_id", offer.request_id)
        .eq("status", "PENDING")
        .neq("id", offer.id);

      await supabase
        .from("rental_requests")
        .update({ status: "FULFILLED" })
        .eq("id", offer.request_id);

      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to accept offer.");
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDeclineOffer = async (offerId: string) => {
    setActionBusyId(offerId);
    setError(null);
    try {
      const { error: declineError } = await supabase
        .from("request_offers")
        .update({ status: "DECLINED" })
        .eq("id", offerId);

      if (declineError) throw new Error(declineError.message);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to decline offer.");
    } finally {
      setActionBusyId(null);
    }
  };

  return (
    <main
      className="flex-1 flex flex-col px-4 py-6 max-w-lg mx-auto w-full"
      style={{ paddingBottom: "calc(6rem + env(safe-area-inset-bottom))" }}
    >
      <div className="mb-5 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Rental Requests</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Respond to campus requests or post your own.
          </p>
        </div>
        {userId && (
          <button
            type="button"
            onClick={() => setShowCreateSheet(true)}
            className="shrink-0 px-3 py-2 rounded-lg bg-brand-teal text-slate-950 text-xs font-semibold hover:opacity-95"
          >
            Request an item
          </button>
        )}
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-600">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-6 h-6 animate-spin text-brand-teal" />
        </div>
      ) : requests.length === 0 ? (
        <div className="p-8 rounded-lg border border-slate-200 bg-white text-center text-sm text-slate-500">
          No rental requests yet.
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {requests.map((req) => {
            const offers = offersByRequest[req.id] || [];
            const isPoster = req.user_id === userId;
            const myOffer = offers.find((o) => o.owner_id === userId);
            const isOpen = req.status === "OPEN";

            return (
              <div
                key={req.id}
                className="rounded-lg border border-slate-200 bg-white p-3 flex flex-col gap-2.5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold text-slate-900 truncate">
                      {req.title}
                    </h2>
                    {req.description && (
                      <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">
                        {req.description}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-semibold">
                      {offers.length} {offers.length === 1 ? "offer" : "offers"}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                        isOpen
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {req.status}
                    </span>
                    {isPoster && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteRequest(req)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium text-rose-600 hover:bg-rose-50 transition-colors"
                        aria-label="Remove request"
                      >
                        <Trash2 className="w-3 h-3" />
                        Remove
                      </button>
                    )}
                  </div>
                </div>

                {req.max_price_per_day && (
                  <p className="text-xs text-slate-500">
                    Budget: up to ₹{req.max_price_per_day}/day
                  </p>
                )}

                {/* Non-poster actions */}
                {!isPoster && isOpen && (
                  <div className="flex items-center gap-2 pt-1">
                    {myOffer ? (
                      <>
                        <button
                          type="button"
                          disabled
                          className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-500 text-xs font-semibold cursor-not-allowed"
                        >
                          Offer sent ({myOffer.status})
                        </button>
                        {myOffer.owner_id === userId &&
                          myOffer.status === "PENDING" && (
                          <button
                            type="button"
                            onClick={() => handleWithdrawOffer(myOffer.id)}
                            disabled={actionBusyId === myOffer.id}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-red-600 text-xs font-medium hover:bg-red-50 disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Withdraw offer
                          </button>
                        )}
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openOfferSheet(req)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-teal text-slate-950 text-xs font-semibold hover:opacity-95"
                      >
                        <HandHelping className="w-3.5 h-3.5" />
                        I have this
                      </button>
                    )}
                  </div>
                )}

                {isPoster && isOpen && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateRequestStatus(req.id, "FULFILLED")
                      }
                      disabled={actionBusyId === req.id}
                      className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold hover:bg-emerald-100 disabled:opacity-50"
                    >
                      Mark as fulfilled
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUpdateRequestStatus(req.id, "CLOSED")}
                      disabled={actionBusyId === req.id}
                      className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold hover:bg-slate-200 disabled:opacity-50"
                    >
                      Withdraw request
                    </button>
                  </div>
                )}

                {/* Poster's offers list */}
                {isPoster && offers.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 flex flex-col gap-2">
                    <p className="text-xs font-semibold text-slate-700">
                      Offers received
                    </p>
                    {offers.map((offer) => {
                      const thumb = offer.listing?.images?.[0] || null;
                      const isPending = offer.status === "PENDING";
                      return (
                        <div
                          key={offer.id}
                          className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 flex flex-col gap-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              {offer.owner?.profile_photo_url ? (
                                <img
                                  src={offer.owner.profile_photo_url}
                                  alt={offer.owner.name || "Owner"}
                                  className="w-11 h-11 rounded-full object-cover shrink-0 border border-brand-teal/25"
                                />
                              ) : (
                                <div className="w-11 h-11 rounded-full bg-brand-teal/15 text-brand-teal font-bold text-xs flex items-center justify-center shrink-0">
                                  {(offer.owner?.name || "O")
                                    .split(" ")
                                    .map((w) => w[0])
                                    .join("")
                                    .slice(0, 2)
                                    .toUpperCase()}
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-900 truncate">
                                  {offer.owner?.name || "Campus Owner"}
                                </p>
                                {typeof offer.owner?.avg_rating === "number" && (
                                  <p className="text-[11px] text-amber-600 flex items-center gap-0.5">
                                    <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                                    {offer.owner.avg_rating.toFixed(1)}
                                    {typeof offer.owner.review_count === "number" && (
                                      <span className="text-slate-500 ml-0.5">
                                        ({offer.owner.review_count})
                                      </span>
                                    )}
                                  </p>
                                )}
                                <p className="text-[10px] text-slate-400">
                                  {formatTimeAgo(offer.created_at)}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {thumb ? (
                                <img
                                  src={thumb}
                                  alt={offer.listing?.title || "Listing"}
                                  className="w-9 h-9 rounded-md object-cover border border-slate-200"
                                />
                              ) : offer.listing ? (
                                <div className="w-9 h-9 rounded-md bg-slate-200 flex items-center justify-center text-slate-500">
                                  <Package className="w-4 h-4" />
                                </div>
                              ) : null}
                              <span className="text-xs font-bold text-slate-900">
                                ₹{offer.price_per_day}/day
                              </span>
                            </div>
                          </div>

                          {offer.message && (
                            <p className="text-xs text-slate-600">
                              {offer.message}
                            </p>
                          )}

                          {(isPending || offer.status === "ACCEPTED") &&
                            offer.owner?.phone && (
                              <div className="flex items-center gap-2">
                                <a
                                  href={`tel:${offer.owner.phone}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-brand-teal/15 border border-brand-teal/30 text-brand-teal text-xs font-semibold hover:bg-brand-teal/25"
                                >
                                  <Phone className="w-3.5 h-3.5" />
                                  Call
                                </a>
                                <a
                                  href={formatWaUrl(offer.owner.phone)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 text-xs font-semibold hover:bg-emerald-500/25"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  WhatsApp
                                </a>
                              </div>
                            )}

                          {isPending && isOpen ? (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleAcceptOffer(offer)}
                                disabled={actionBusyId === offer.id}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Accept
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeclineOffer(offer.id)}
                                disabled={actionBusyId === offer.id}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-100 disabled:opacity-50"
                              >
                                <X className="w-3.5 h-3.5" />
                                Decline
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] font-semibold text-slate-500">
                              {offer.status}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create Request Bottom Sheet */}
      {showCreateSheet && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-end justify-center"
          onClick={() => setShowCreateSheet(false)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-t-2xl p-4 shadow-2xl border-t border-slate-200 rq-sheet-up"
            style={{
              paddingBottom: "calc(16px + env(safe-area-inset-bottom, 0px))",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-slate-900">
                Request an item
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateSheet(false)}
                className="p-1.5 rounded-full text-slate-500 hover:bg-slate-100"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateRequest} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Item needed <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Scientific Calculator, DSLR Camera"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Category
                </label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-sm"
                >
                  <option value="Electronics">Electronics</option>
                  <option value="Books & Notes">Books &amp; Notes</option>
                  <option value="Lab & Tools">Lab &amp; Tools</option>
                  <option value="Sports & Fitness">Sports &amp; Fitness</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Any specific model, condition, or pickup details..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Needed by (optional)
                </label>
                <input
                  type="date"
                  value={newNeededUntil}
                  onChange={(e) => setNewNeededUntil(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={creatingRequest}
                className="w-full py-2.5 rounded-lg bg-brand-teal text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-50"
              >
                {creatingRequest ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Posting...
                  </>
                ) : (
                  "Post Request"
                )}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Offer Bottom Sheet */}
      {activeRequest && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-end justify-center"
          onClick={() => setActiveRequest(null)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-t-2xl p-4 shadow-2xl border-t border-slate-200 rq-sheet-up"
            style={{
              paddingBottom: "calc(16px + env(safe-area-inset-bottom, 0px))",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-slate-900">
                Offer &ldquo;{activeRequest.title}&rdquo;
              </h3>
              <button
                type="button"
                onClick={() => setActiveRequest(null)}
                className="p-1.5 rounded-full text-slate-500 hover:bg-slate-100"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitOffer} className="space-y-3">
              {myListings.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Link one of your listings (optional)
                  </label>
                  <select
                    value={selectedListingId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setSelectedListingId(id);
                      const found = myListings.find((l) => l.id === id);
                      if (found && !pricePerDay) {
                        setPricePerDay(String(found.price_per_day));
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-sm"
                  >
                    <option value="">No listing linked</option>
                    {myListings.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.title} (₹{l.price_per_day}/day)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Price per day (₹) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={pricePerDay}
                  onChange={(e) => setPricePerDay(e.target.value)}
                  placeholder="e.g. 150"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Short message
                </label>
                <textarea
                  rows={2}
                  value={offerMessage}
                  onChange={(e) => setOfferMessage(e.target.value)}
                  placeholder="Condition, pickup location, or availability..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-lg bg-brand-teal text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Sending...
                  </>
                ) : (
                  "Send Offer"
                )}
              </button>
            </form>
          </div>
        </div>
      )}
      {confirmDeleteRequest && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          onClick={() => setConfirmDeleteRequest(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-sm bg-white rounded-2xl p-5 shadow-xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-sm font-semibold text-slate-900">
              {(offersByRequest[confirmDeleteRequest.id] || []).some(
                (o) => o.status === "ACCEPTED"
              )
                ? "This request is already accepted. Remove it anyway?"
                : "Remove this request? Any offers on it will be deleted."}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteRequest(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDeleteRequest(confirmDeleteRequest.id)}
                disabled={deletingId === confirmDeleteRequest.id}
                className="px-3.5 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 disabled:opacity-50"
              >
                {deletingId === confirmDeleteRequest.id ? "Removing..." : "Remove"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
