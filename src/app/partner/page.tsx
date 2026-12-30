"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { Loader2, RefreshCw, AlertCircle, Clock, Package, Printer, Star, X } from "lucide-react";
import Sticker from "@/components/Sticker";
import { PartnerJobsListSkeleton } from "@/components/Skeleton";
import { DutyPill } from "@/components/DutyPill";
import { DutySwitch } from "@/components/DutySwitch";
import { createClient } from "@/lib/supabase/client";
import {
  fetchPartnerSchedule,
  isWithinScheduleWindow,
} from "@/lib/supabase/partnerSchedule";
function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

async function subscribeToPush(
  supabase: ReturnType<typeof createClient>,
  userId: string
) {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;

  const reg = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;

  const permission = await Notification.requestPermission();
  if (permission !== "granted") return;

  const existing = await reg.pushManager.getSubscription();
  const sub =
    existing ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(
        process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!
      ),
    }));

  const json = sub.toJSON();
  if (!json.endpoint || !json.keys) return;

  await supabase.from("push_subscriptions").upsert(
    {
      user_id: userId,
      endpoint: json.endpoint,
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
    },
    { onConflict: "endpoint" }
  );
}

const supabase = createClient();

interface PartnerProfile {
  user_id: string;
  is_approved: boolean;
  is_online: boolean;
  radius_km?: number;
  zones?: string[];
  // Weekly schedule fields (nullable if schema not updated yet)
  mon_start?: string | null;
  mon_end?: string | null;
  tue_start?: string | null;
  tue_end?: string | null;
  wed_start?: string | null;
  wed_end?: string | null;
  thu_start?: string | null;
  thu_end?: string | null;
  fri_start?: string | null;
  fri_end?: string | null;
  sat_start?: string | null;
  sat_end?: string | null;
  sun_start?: string | null;
  sun_end?: string | null;
}

interface OfferItem {
  id: string; // job_id
  type: "Print" | "Parcel";
  jobId: string;
  createdAt: string;
  // print-only fields
  pageCount?: number;
  colour?: boolean;
  copies?: number;
  deliveryFee?: number;
  pickupZone?: string;
}

interface PartnerRating {
  avg_rating: number;
  review_count: number;
}

interface ReviewItem {
  rating: number;
  comment: string | null;
  created_at: string;
}

export default function PartnerPage() {
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<PartnerProfile | null>(null);
  const [noProfile, setNoProfile] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [toggleError, setToggleError] = useState<string | null>(null);

  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [schedule, setSchedule] = useState<Record<string, { start: string; end: string }>>({});
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [outsideScheduledHours, setOutsideScheduledHours] = useState(false);

  const [rating, setRating] = useState<PartnerRating | null>(null);
  const [recentReviews, setRecentReviews] = useState<ReviewItem[]>([]);

  const [offers, setOffers] = useState<OfferItem[]>([]);
  const [offersLoading, setOffersLoading] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const [alertsEnabled, setAlertsEnabled] = useState(false);
  const alertsEnabledRef = useRef(false);
  const ctxRef = useRef<AudioContext | null>(null);
  const seenOfferIdsRef = useRef<Set<string>>(new Set());
  const isInitialLoadRef = useRef(true);
  const activeOscillatorsRef = useRef<Set<OscillatorNode>>(new Set());
  const activeGainsRef = useRef<Set<GainNode>>(new Set());
  const alarmIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const alarmTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const offersInFlightRef = useRef(false);
  const profileRef = useRef<PartnerProfile | null>(null);
  const togglingRef = useRef(false);
  const workingOfferIdRef = useRef<string | null>(null);

  const [workingOfferId, setWorkingOfferId] = useState<string | null>(null);
  const [workingAction, setWorkingAction] = useState<"accept" | "reject" | null>(null);
  const [offerErrors, setOfferErrors] = useState<Record<string, string>>({});
  const [dismissedAlertFor, setDismissedAlertFor] = useState<string[]>([]);
  const [showAlertOverlay, setShowAlertOverlay] = useState(false);

  const updateOffers = useCallback((nextItems: OfferItem[]) => {
    setOffers((prev) => {
      if (
        prev.length === nextItems.length &&
        prev.every(
          (item, idx) =>
            item.id === nextItems[idx].id &&
            item.createdAt === nextItems[idx].createdAt &&
            item.pickupZone === nextItems[idx].pickupZone
        )
      ) {
        return prev;
      }
      return nextItems;
    });
  }, []);

  const stopAlarm = useCallback(() => {
    if (alarmIntervalRef.current !== null) {
      clearInterval(alarmIntervalRef.current);
      alarmIntervalRef.current = null;
    }
    if (alarmTimeoutRef.current !== null) {
      clearTimeout(alarmTimeoutRef.current);
      alarmTimeoutRef.current = null;
    }

    activeOscillatorsRef.current.forEach((osc) => {
      try {
        if (typeof osc.stop === "function") osc.stop();
        if (typeof osc.disconnect === "function") osc.disconnect();
      } catch { }
    });
    activeOscillatorsRef.current.clear();

    activeGainsRef.current.forEach((gainNode) => {
      try {
        if (typeof gainNode.disconnect === "function") gainNode.disconnect();
      } catch { }
    });
    activeGainsRef.current.clear();

    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      try {
        navigator.vibrate(0);
      } catch { }
    }
  }, []);

  const startAlarm = useCallback(() => {
    stopAlarm();
    try {
      const ctx = ctxRef.current;
      if (ctx && ctx.state !== "closed") {
        if (typeof ctx.resume === "function" && ctx.state === "suspended") {
          ctx.resume().catch(() => { });
        }
        if (typeof ctx.createOscillator === "function" && typeof ctx.createGain === "function") {
          const now = ctx.currentTime;
          const masterGain = ctx.createGain();
          if (masterGain.gain && typeof masterGain.gain.setValueAtTime === "function") {
            masterGain.gain.setValueAtTime(0.35, now);
          } else if (masterGain.gain) {
            masterGain.gain.value = 0.35;
          }
          if (ctx.destination) {
            masterGain.connect(ctx.destination);
          }
          activeGainsRef.current.add(masterGain);

          const gate1 = ctx.createGain();
          const gate2 = ctx.createGain();
          gate1.gain.setValueAtTime(1, now);
          gate2.gain.setValueAtTime(0, now);
          gate1.connect(masterGain);
          gate2.connect(masterGain);
          activeGainsRef.current.add(gate1);
          activeGainsRef.current.add(gate2);

          const osc1 = ctx.createOscillator();
          const osc2 = ctx.createOscillator();
          osc1.type = "sine";
          osc2.type = "sine";
          if (osc1.frequency && typeof osc1.frequency.setValueAtTime === "function") {
            osc1.frequency.setValueAtTime(700, now);
          } else if (osc1.frequency) {
            osc1.frequency.value = 700;
          }
          if (osc2.frequency && typeof osc2.frequency.setValueAtTime === "function") {
            osc2.frequency.setValueAtTime(1100, now);
          } else if (osc2.frequency) {
            osc2.frequency.value = 1100;
          }

          osc1.connect(gate1);
          osc2.connect(gate2);

          if (typeof osc1.start === "function") osc1.start(now);
          if (typeof osc2.start === "function") osc2.start(now);
          if (typeof osc1.stop === "function") osc1.stop(now + 10);
          if (typeof osc2.stop === "function") osc2.stop(now + 10);

          activeOscillatorsRef.current.add(osc1);
          activeOscillatorsRef.current.add(osc2);
          osc1.onended = () => activeOscillatorsRef.current.delete(osc1);
          osc2.onended = () => activeOscillatorsRef.current.delete(osc2);

          let high = false;
          alarmIntervalRef.current = setInterval(() => {
            high = !high;
            const t = ctx.currentTime;
            if (gate1.gain && typeof gate1.gain.setValueAtTime === "function") {
              gate1.gain.setValueAtTime(high ? 0 : 1, t);
            }
            if (gate2.gain && typeof gate2.gain.setValueAtTime === "function") {
              gate2.gain.setValueAtTime(high ? 1 : 0, t);
            }
          }, 450);

          alarmTimeoutRef.current = setTimeout(() => {
            stopAlarm();
          }, 10000);
        }
      }

      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        try {
          navigator.vibrate([400, 200, 400, 200, 400]);
        } catch {
          // ignore error if vibrate not permitted or unsupported
        }
      }
    } catch {
      // AudioContext error handling
    }
  }, [stopAlarm]);

  useEffect(() => {
    return () => {
      stopAlarm();

      if (ctxRef.current && ctxRef.current.state !== "closed") {
        try {
          if (typeof ctxRef.current.close === "function") {
            ctxRef.current.close();
          }
        } catch { }
      }
    };
  }, [stopAlarm]);

  const handleEnableAlerts = useCallback(async () => {
    try {
      const AudioContextClass =
        typeof window !== "undefined"
          ? window.AudioContext || (window as any).webkitAudioContext
          : null;
      if (AudioContextClass) {
        if (!ctxRef.current || ctxRef.current.state === "closed") {
          ctxRef.current = new AudioContextClass();
        }
        const ctx = ctxRef.current;
        if (typeof ctx.resume === "function") {
          await ctx.resume();
        }
        if (typeof ctx.createBuffer === "function" && typeof ctx.createBufferSource === "function") {
          const buffer = ctx.createBuffer(1, 1, 22050);
          const source = ctx.createBufferSource();
          source.buffer = buffer;
          source.connect(ctx.destination);
          source.start(0);
        }
      }
    } catch {
      // ignore
    }
    alertsEnabledRef.current = true;
    setAlertsEnabled(true); const { data: authData } = await supabase.auth.getUser();
    if (authData?.user?.id) {
      await subscribeToPush(supabase, authData.user.id);
    }

  }, []);

  // Load partner profile
  const loadProfile = useCallback(async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setNoProfile(true);
        return;
      }

      const { data, error } = await supabase
        .from("partner_profiles")
        .select("user_id, is_approved, is_online, radius_km, created_at, updated_at, zones")
        .eq("user_id", user.id)
        .maybeSingle();

      if (error || !data) {
        setNoProfile(true);
        return;
      }

      setProfile(data as PartnerProfile);
      setNoProfile(false);

      // Check partner_schedule availability for today
      try {
        const { data: scheduleRows, error: schedErr } = await fetchPartnerSchedule(
          supabase,
          user.id
        );
        if (!schedErr) {
          setOutsideScheduledHours(!isWithinScheduleWindow(scheduleRows));
        }
      } catch {
        // Ignore if partner_schedule is unavailable
      }
    } catch {
      setNoProfile(true);
    } finally {
      setLoading(false);
    }
  }, []);

  // Load partner rating and recent reviews
  const loadRating = useCallback(async (userId: string) => {
    try {
      const [{ data: ratingData }, { data: reviewsData }] = await Promise.all([
        supabase
          .from("partner_ratings")
          .select("avg_rating, review_count")
          .eq("partner_id", userId)
          .maybeSingle(),
        supabase
          .from("partner_reviews")
          .select("rating, comment, created_at")
          .eq("partner_id", userId)
          .order("created_at", { ascending: false })
          .limit(3),
      ]);

      setRating(ratingData as PartnerRating | null);
      setRecentReviews((reviewsData as ReviewItem[]) ?? []);
    } catch {
      setRating(null);
      setRecentReviews([]);
    }
  }, []);

  // Load offers (Print and Parcel where status is OFFERED)
  const loadOffers = useCallback(async (silent = false) => {
    if (offersInFlightRef.current) return;
    offersInFlightRef.current = true;

    if (!silent) setOffersLoading(true);
    setRefreshError(null);
    try {
      const { data, error } = await supabase.rpc("list_partner_offers");

      if (error) {
        setRefreshError(error.message || "Failed to refresh offers.");
        return;
      }

      if (data && Array.isArray(data)) {
        const items: OfferItem[] = data.map((row: any) => ({
          id: row.job_id,
          type: row.offer_type === "Print" ? "Print" : "Parcel",
          jobId: row.job_id,
          createdAt: row.created_at,
          pageCount: row.page_count ?? undefined,
          colour: row.colour ?? undefined,
          copies: row.copies ?? undefined,
          deliveryFee: row.delivery_fee ?? undefined,
          pickupZone: row.pickup_zone ?? row.pickupZone ?? "Campus",
        }));

        const hasNewOffer = items.some((item) => !seenOfferIdsRef.current.has(item.id));
        seenOfferIdsRef.current = new Set(items.map((item) => item.id));

        if (isInitialLoadRef.current) {
          isInitialLoadRef.current = false;
        } else if (hasNewOffer) {
          if (alertsEnabledRef.current) {
            startAlarm();
          }
          setShowAlertOverlay(true);
        }

        updateOffers(items);
      } else {
        seenOfferIdsRef.current = new Set();
        if (isInitialLoadRef.current) {
          isInitialLoadRef.current = false;
        }
        updateOffers([]);
      }
    } catch {
      setRefreshError("Failed to refresh offers.");
    } finally {
      offersInFlightRef.current = false;
      if (!silent) setOffersLoading(false);
    }
  }, [startAlarm, updateOffers]);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  // Initial load
  useEffect(() => {
    loadProfile();

    // Poll every 5 seconds to sync with home toggle
    const interval = setInterval(() => {
      loadProfile();
    }, 5000);

    return () => clearInterval(interval);
  }, [loadProfile]);

  // Load rating when profile is available
  useEffect(() => {
    if (profile?.user_id) {
      loadRating(profile.user_id);
    }
  }, [profile?.user_id, loadRating]);

  // Poll offers every 3 seconds while the tab is visible
  useEffect(() => {
    if (!profile) return;

    loadOffers();

    const tick = () => {
      if (document.visibilityState === "visible") loadOffers(true);
    };
    const interval = setInterval(tick, 3000);

    const onVisible = () => {
      if (document.visibilityState === "visible") loadOffers(true);
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [profile, loadOffers]);

  // Duty toggle change handler
  const handleToggleDuty = useCallback(async (checked?: boolean) => {
    const currentProfile = profileRef.current;
    if (!currentProfile || togglingRef.current) return;

    const nextOnline = checked !== undefined ? checked : !currentProfile.is_online;
    togglingRef.current = true;
    setToggling(true);
    setToggleError(null);

    try {
      const { data, error } = await supabase
        .from("partner_profiles")
        .update({ is_online: nextOnline })
        .eq("user_id", currentProfile.user_id)
        .select()
        .single();

      if (error) {
        setToggleError(error.message || "Failed to update duty status.");
      } else if (data) {
        setProfile((prev) => (prev ? { ...prev, is_online: data.is_online } : null));
        profileRef.current = data;
      }
    } catch (err: any) {
      setToggleError(err?.message || "Failed to update duty status.");
    } finally {
      togglingRef.current = false;
      setToggling(false);
    }
  }, [supabase]);

  // Save schedule handler
  const handleSaveSchedule = useCallback(async () => {
    const currentProfile = profileRef.current;
    if (!currentProfile) return;

    setSavingSchedule(true);
    try {
      const updateData: any = {};
      const days = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
      for (const day of days) {
        const daySchedule = schedule[day];
        if (daySchedule) {
          updateData[`${day}_start`] = daySchedule.start;
          updateData[`${day}_end`] = daySchedule.end;
        } else {
          updateData[`${day}_start`] = null;
          updateData[`${day}_end`] = null;
        }
      }

      const { error } = await supabase
        .from("partner_profiles")
        .update(updateData)
        .eq("user_id", currentProfile.user_id);

      if (error) {
        console.error("Failed to save schedule:", error);
        // Might be because columns don't exist yet - silently ignore
      }
      setShowScheduleModal(false);
    } catch (err: any) {
      console.error("Failed to save schedule:", err);
    } finally {
      setSavingSchedule(false);
    }
  }, [schedule]);

  const handleAccept = useCallback(async (offer: OfferItem) => {
    if (workingOfferIdRef.current) return;
    stopAlarm();
    workingOfferIdRef.current = offer.id;
    setWorkingOfferId(offer.id);
    setWorkingAction("accept");
    setOfferErrors((prev) => {
      const next = { ...prev };
      delete next[offer.id];
      return next;
    });

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        throw new Error("You must be signed in to accept a job");
      }

      const jobTable = offer.type === "Print" ? "print_jobs" : "parcel_jobs";
      const { data, error } = await supabase
        .from(jobTable)
        .update({ status: "ACCEPTED", partner_id: user.id })
        .eq("id", offer.jobId)
        .select()
        .single();

      console.log("accept job result:", { data, error });

      if (error || !data) {
        setOfferErrors((prev) => ({
          ...prev,
          [offer.id]: error?.message || "Could not accept job",
        }));
        await loadOffers();
      } else {
        setOffers((prev) => prev.filter((o) => o.id !== offer.id));
        await loadOffers();
      }
    } catch (err: any) {
      setOfferErrors((prev) => ({
        ...prev,
        [offer.id]: err?.message || "Failed to accept job",
      }));
      await loadOffers();
    } finally {
      workingOfferIdRef.current = null;
      setWorkingOfferId(null);
      setWorkingAction(null);
    }
  }, [loadOffers, stopAlarm]);

  const handleReject = useCallback(async (offer: OfferItem) => {
    if (workingOfferIdRef.current) return;
    stopAlarm();
    workingOfferIdRef.current = offer.id;
    setWorkingOfferId(offer.id);
    setWorkingAction("reject");
    setOfferErrors((prev) => {
      const next = { ...prev };
      delete next[offer.id];
      return next;
    });

    try {
      const fnName = offer.type === "Print" ? "reject_print_job" : "reject_parcel_job";
      const { error } = await supabase.rpc(fnName, { p_job_id: offer.jobId });

      if (error) {
        setOfferErrors((prev) => ({
          ...prev,
          [offer.id]: error.message || "Failed to reject job",
        }));
        await loadOffers();
      } else {
        setOffers((prev) => prev.filter((o) => o.id !== offer.id));
        await loadOffers();
      }
    } catch (err: any) {
      setOfferErrors((prev) => ({
        ...prev,
        [offer.id]: err?.message || "Failed to reject job",
      }));
      await loadOffers();
    } finally {
      workingOfferIdRef.current = null;
      setWorkingOfferId(null);
      setWorkingAction(null);
    }
  }, [loadOffers, stopAlarm]);

  const handleRefreshOffers = useCallback(() => {
    loadOffers();
  }, [loadOffers]);

  const handleDismissOverlay = useCallback(() => {
    stopAlarm();
    setShowAlertOverlay(false);
  }, [stopAlarm]);

  const formatTime = (isoString: string) => {
    try {
      const date = new Date(isoString);
      return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    } catch {
      return isoString;
    }
  };

  if (loading) {
    return (
      <div
        className="flex-1 flex flex-col items-center justify-center min-h-[50vh] px-4"
        style={{
          paddingTop: "calc(1.5rem + env(safe-area-inset-top, 0px))",
          paddingBottom: "calc(6rem + env(safe-area-inset-bottom, 0px))",
          paddingLeft: "calc(1rem + env(safe-area-inset-left, 0px))",
          paddingRight: "calc(1rem + env(safe-area-inset-right, 0px))",
        }}
      >
        <Loader2 className="w-8 h-8 text-[#00E5B0] animate-spin mb-2" />
        <p className="text-slate-400 text-base">Loading partner portal...</p>
      </div>
    );
  }

  if (noProfile || !profile) {
    return (
      <div
        className="flex-1 flex flex-col items-center justify-center min-h-[50vh] px-4 text-center max-w-md mx-auto"
        style={{
          paddingTop: "calc(1.5rem + env(safe-area-inset-top, 0px))",
          paddingBottom: "calc(6rem + env(safe-area-inset-bottom, 0px))",
          paddingLeft: "calc(1rem + env(safe-area-inset-left, 0px))",
          paddingRight: "calc(1rem + env(safe-area-inset-right, 0px))",
        }}
      >
        <AlertCircle className="w-12 h-12 text-amber-400 mb-4" />
        <h1 className="text-xl font-bold text-white mb-2">Partner Access</h1>
        <p className="text-base text-slate-300 mb-5">
          Register as a student partner to start accepting campus print and parcel deliveries.
        </p>
        <Link
          href="/partner/register"
          className="rq-cta min-h-[44px] px-6 py-3 rounded-xl text-base font-bold inline-flex items-center justify-center transition"
        >
          Become a partner
        </Link>
      </div>
    );
  }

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
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-white tracking-tight">Partner Dashboard</h1>
        <p className="text-sm text-slate-400 mt-1">
          Manage your duty status and view open delivery offers.
        </p>
      </header>

      {/* Rating card */}
      <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 mb-6">
        {rating && rating.review_count > 0 ? (
          <div>
            <div className="flex items-center gap-3 mb-3">
              <div className="flex items-center gap-1">
                <Star className="w-5 h-5 text-yellow-400 fill-yellow-400" />
                <span className="text-lg font-bold text-white">{rating.avg_rating.toFixed(1)}</span>
              </div>
              <span className="text-sm text-slate-400">({rating.review_count} review{rating.review_count !== 1 ? "s" : ""})</span>
            </div>
            {recentReviews.length > 0 && (
              <div className="space-y-2">
                {recentReviews.map((review, idx) => (
                  <div key={idx} className="border-t border-slate-800 pt-2">
                    <div className="flex items-center gap-1 mb-1">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`w-3.5 h-3.5 ${i < review.rating ? "text-yellow-400 fill-yellow-400" : "text-slate-600"}`}
                        />
                      ))}
                    </div>
                    {review.comment && (
                      <p className="text-xs text-slate-300 italic">"{review.comment}"</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Star className="w-5 h-5 text-slate-600" />
            <span className="text-sm text-slate-400">New partner</span>
          </div>
        )}
      </section>

      {/* Duty toggle card */}
      <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 mb-6">
        {outsideScheduledHours && (
          <p className="text-xs font-medium text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-1.5 mb-3">
            Outside your scheduled hours
          </p>
        )}

        <div className="flex items-center justify-between mb-3">
          <div>
            <span className="text-base font-semibold text-white block">On duty</span>
            <span className="text-sm text-slate-400">
              {profile.is_online
                ? "Available to receive delivery offers"
                : "Offline – turn on to receive offers"}
            </span>
          </div>

          <DutySwitch
            on={profile.is_online}
            onChange={handleToggleDuty}
            disabled={toggling}
          />
        </div>

        <Link
          href="/partner/schedule"
          className="w-full min-h-[44px] px-4 py-2 bg-slate-950 border border-slate-700 text-slate-300 text-sm font-medium rounded-xl hover:border-slate-600 hover:text-white transition flex items-center justify-center gap-2"
        >
          <Clock className="w-4 h-4" />
          <span>Weekly schedule</span>
        </Link>

        {toggling && (
          <div className="flex items-center gap-2 mt-3 text-sm text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin text-[#00E5B0]" />
            Updating status...
          </div>
        )}

        {toggleError && (
          <p className="text-sm text-rose-400 mt-3">{toggleError}</p>
        )}
      </section>

      {/* Open offers section */}
      <section className="flex-1 flex flex-col">
        {!alertsEnabled && (
          <div className="mb-4 bg-slate-900 border border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm text-slate-300">
              Tap Enable alerts to hear new offers.
            </p>
            <button
              type="button"
              onClick={handleEnableAlerts}
              className="min-h-[44px] px-4 py-2 bg-[#00E5B0] hover:bg-[#00c99a] text-slate-950 text-sm font-semibold rounded-xl shrink-0 transition"
            >
              Enable alerts
            </button>
          </div>
        )}

        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-white">Open Offers</h2>
            {offers.length > 0 && (
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-[#00E5B0]/20 text-[#00E5B0]">
                {offers.length}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleRefreshOffers}
            disabled={offersLoading}
            className="min-h-[44px] px-3 py-2 bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-200 text-sm font-medium rounded-xl flex items-center gap-2 transition disabled:opacity-50"
            aria-label="Refresh offers"
          >
            <RefreshCw
              className={`w-4 h-4 ${offersLoading ? "animate-spin text-[#00E5B0]" : ""}`}
            />
            <span>Refresh</span>
          </button>
        </div>

        <Link
          href="/partner/jobs"
          className="min-h-[44px] w-full mb-4 flex items-center justify-center text-base font-semibold bg-slate-900 border border-[#00E5B0]/50 hover:border-[#00E5B0] text-[#00E5B0] rounded-xl transition"
        >
          My active jobs
        </Link>

        <Link
          href="/partner/earnings"
          className="min-h-[44px] w-full mb-4 flex items-center justify-center text-base font-semibold bg-slate-900 border border-[#00E5B0]/50 hover:border-[#00E5B0] text-[#00E5B0] rounded-xl transition"
        >
          My earnings
        </Link>

        {refreshError && (
          <p className="text-sm text-rose-400 mb-3">{refreshError}</p>
        )}

        {offersLoading && offers.length === 0 ? (
          <PartnerJobsListSkeleton count={2} />
        ) : offers.length === 0 ? (
          <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-8 text-center">
            <Sticker kind="empty-box" className="w-24 h-24 mx-auto mb-2" />
            <p className="text-base font-medium text-slate-300">
              No open offers right now.
            </p>
            <p className="text-sm text-slate-500 mt-1">
              New pickup offers will appear here automatically when they match your area.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {offers.map((offer) => {
              const isWorking = workingOfferId === offer.id;
              return (
                <div
                  key={offer.id}
                  className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {offer.type === "Print" ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-blue-500/20 text-blue-400 border border-blue-500/30">
                          <Printer className="w-3.5 h-3.5" />
                          Print
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                          <Package className="w-3.5 h-3.5" />
                          Parcel
                        </span>
                      )}
                      <span className="text-xs text-slate-500 font-mono">
                        #{offer.jobId.slice(0, 8)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleReject(offer)}
                      disabled={isWorking}
                      aria-label="Dismiss offer"
                      className="w-9 h-9 rounded-full border border-slate-200 flex items-center justify-center text-slate-500 hover:bg-slate-100 transition shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Header row: Amount */}
                  {offer.deliveryFee != null && (
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl font-black text-slate-900">
                        ₹{offer.deliveryFee}
                      </span>
                    </div>
                  )}

                  {/* Route block */}
                  <div className="relative pl-5 flex flex-col gap-3">
                    <div className="absolute left-1.5 top-2 bottom-2 w-px bg-slate-200" />
                    <div className="relative">
                      <span className="absolute -left-5 top-1.5 w-2.5 h-2.5 rounded-full bg-emerald-600" />
                      {offer.pickupZone ? (
                        <p className="text-sm text-slate-500 line-clamp-2">
                          {offer.pickupZone}
                        </p>
                      ) : (
                        <p className="text-sm text-slate-400">Not specified</p>
                      )}
                    </div>
                    <div className="relative">
                      <span className="absolute -left-5 top-1.5 w-0 h-0 border-l-[5px] border-r-[5px] border-t-[7px] border-l-transparent border-r-transparent border-t-slate-900" />
                      {(offer as OfferItem & { dropPoint?: string | null })
                        .dropPoint ? (
                        <p className="text-sm text-slate-500 line-clamp-2">
                          {
                            (offer as OfferItem & { dropPoint?: string | null })
                              .dropPoint
                          }
                        </p>
                      ) : (
                        <p className="text-sm text-slate-400">Not specified</p>
                      )}
                    </div>
                  </div>

                  {offerErrors[offer.id] && (
                    <p className="text-sm text-rose-600">{offerErrors[offer.id]}</p>
                  )}

                  <div className="flex flex-col gap-2 mt-1">
                    <button
                      type="button"
                      onClick={() => handleAccept(offer)}
                      disabled={isWorking}
                      className="w-full rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-base font-bold py-3.5 transition disabled:opacity-50"
                    >
                      {isWorking && workingAction === "accept" ? "Accepting..." : "Accept"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReject(offer)}
                      disabled={isWorking}
                      className="w-full py-1.5 text-sm font-medium text-slate-500 hover:text-slate-800 transition disabled:opacity-50"
                    >
                      {isWorking && workingAction === "reject" ? "Declining..." : "Decline"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div
        className={
          showAlertOverlay && offers.length > 0 && !dismissedAlertFor.includes(offers[0].id)
            ? "pointer-events-auto"
            : "pointer-events-none"
        }
      >
        {showAlertOverlay && offers.length > 0 && !dismissedAlertFor.includes(offers[0].id) && (
          <div
            className="fixed inset-0 z-50 pointer-events-auto bg-slate-950/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-4 rq-slide-up"
            onClick={handleDismissOverlay}
          >
            <div
              className="w-full max-w-md bg-slate-900 border border-brand-teal/40 rounded-3xl p-5 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <p className="text-[11px] font-bold uppercase tracking-wider text-brand-teal mb-1">
                New order  ringing
              </p>
              <h2 className="text-xl font-bold text-white">
                {offers[0].type} pickup at {offers[0].pickupZone}
              </h2>
              <p className="text-sm text-slate-400 mt-1">
                Accept within a minute or it goes to another partner.
              </p>
              <div className="flex gap-3 mt-5">
                <button
                  type="button"
                  onClick={() => {
                    stopAlarm();
                    setShowAlertOverlay(false);
                    handleAccept(offers[0]);
                  }}
                  className="flex-1 min-h-[52px] rounded-xl bg-brand-teal text-slate-950 text-base font-bold rq-press rq-cta"
                >
                  Accept
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopAlarm();
                    setShowAlertOverlay(false);
                    setDismissedAlertFor((prev) => [...prev, offers[0].id]);
                    handleReject(offers[0]);
                  }}
                  className="min-h-[52px] px-5 rounded-xl border border-slate-700 text-slate-200 text-base font-semibold rq-press"
                >
                  Skip
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Schedule Modal */}
      {showScheduleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-white">Weekly Schedule</h2>
              <button
                type="button"
                onClick={() => setShowScheduleModal(false)}
                className="w-10 h-10 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center min-h-[44px] min-w-[44px]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-slate-400 mb-4">
              Set your available hours for each day. Offers will only ring during these times.
            </p>

            <div className="space-y-3">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => {
                const dayKey = day.toLowerCase();
                const daySchedule = schedule[dayKey];
                return (
                  <div key={day} className="flex items-center gap-2">
                    <span className="w-12 text-sm font-medium text-slate-300">{day}</span>
                    <input
                      type="time"
                      value={daySchedule?.start || ""}
                      onChange={(e) => {
                        const start = e.target.value;
                        setSchedule((prev) => ({
                          ...prev,
                          [dayKey]: { ...prev[dayKey], start, end: prev[dayKey]?.end || "" },
                        }));
                      }}
                      className="flex-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white text-sm focus:outline-none focus:border-brand-teal"
                    />
                    <span className="text-slate-500">to</span>
                    <input
                      type="time"
                      value={daySchedule?.end || ""}
                      onChange={(e) => {
                        const end = e.target.value;
                        setSchedule((prev) => ({
                          ...prev,
                          [dayKey]: { ...prev[dayKey], start: prev[dayKey]?.start || "", end },
                        }));
                      }}
                      className="flex-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-white text-sm focus:outline-none focus:border-brand-teal"
                    />
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleSaveSchedule}
              disabled={savingSchedule}
              className="w-full min-h-[44px] mt-4 px-4 py-2.5 bg-[#00E5B0] hover:bg-[#00c99a] text-slate-950 text-base font-semibold rounded-xl flex items-center justify-center gap-2 transition disabled:opacity-50"
            >
              {savingSchedule ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>Save Schedule</span>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
