"use client";

import { useEffect, useState, useCallback, useRef, createContext, useContext } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

interface OfferItem {
  id: string;
  type: "Print" | "Parcel";
  jobId: string;
  createdAt: string;
  pageCount?: number;
  colour?: boolean;
  copies?: number;
  deliveryFee?: number;
  pickupZone?: string;
}

interface PartnerOfferContextType {
  hasNewOffer: boolean;
  latestOffer: OfferItem | null;
  bannerVisible: boolean;
  dismissBanner: () => void;
}

const PartnerOfferContext = createContext<PartnerOfferContextType | null>(null);

export function usePartnerOffers() {
  const context = useContext(PartnerOfferContext);
  if (!context) return null;
  return context;
}

interface PartnerProfile {
  user_id: string;
  is_online: boolean;
}

export function PartnerOfferProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<PartnerProfile | null>(null);
  const [offers, setOffers] = useState<OfferItem[]>([]);
  const [hasNewOffer, setHasNewOffer] = useState(false);
  const [latestOffer, setLatestOffer] = useState<OfferItem | null>(null);
  const [bannerVisible, setBannerVisible] = useState(false);
  const [alertsEnabled, setAlertsEnabled] = useState(false);

  const alertsEnabledRef = useRef(false);
  const ctxRef = useRef<AudioContext | null>(null);
  const seenOfferIdsRef = useRef<Set<string>>(new Set());
  const activeOscillatorsRef = useRef<Set<any>>(new Set());
  const activeGainsRef = useRef<Set<any>>(new Set());
  const alarmIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const alarmTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const offersInFlightRef = useRef(false);
  const supabase = createClient();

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

  const loadOffers = useCallback(async (silent = false) => {
    if (!profile || !profile.is_online || offersInFlightRef.current) return;

    offersInFlightRef.current = true;
    if (!silent) setOffersLoading(true);

    try {
      const res = await fetch("/api/partner/jobs");
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data?.error || "Failed to load offers");
      }

      const items = (data?.offers || []) as OfferItem[];
      const newIds = new Set(items.map((i) => i.id));

      const hasNew = items.some((item) => !seenOfferIdsRef.current.has(item.id));
      const newOffer = items[0] || null;

      if (hasNew && newOffer) {
        if (alertsEnabledRef.current) {
          startAlarm();
        }
        setBannerVisible(true);
        setLatestOffer(newOffer);
      }

      setOffers(items);
      seenOfferIdsRef.current = newIds;
    } catch {
      // Silent fail
    } finally {
      offersInFlightRef.current = false;
    }
  }, [profile, startAlarm]);

  const [offersLoading, setOffersLoading] = useState(false);

  const loadProfile = useCallback(async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setProfile(null);
        return;
      }

      const { data, error } = await supabase
        .from("partner_profiles")
        .select("user_id, is_online")
        .eq("user_id", user.id)
        .maybeSingle();

      if (!error && data) {
        setProfile(data);
      } else {
        setProfile(null);
      }
    } catch {
      setProfile(null);
    }
  }, [supabase]);

  const dismissBanner = useCallback(() => {
    setBannerVisible(false);
    stopAlarm();
  }, [stopAlarm]);

  useEffect(() => {
    loadProfile();

    // Poll profile every 5 seconds
    const profileInterval = setInterval(() => {
      loadProfile();
    }, 5000);

    return () => clearInterval(profileInterval);
  }, [loadProfile]);

  // Poll offers every 5 seconds while online and tab is visible
  useEffect(() => {
    if (!profile || !profile.is_online) return;

    loadOffers();

    const tick = () => {
      if (document.visibilityState === "visible") loadOffers();
    };
    const interval = setInterval(tick, 5000);

    const onVisible = () => {
      if (document.visibilityState === "visible") loadOffers();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [profile, loadOffers]);

  // Cleanup alarm on unmount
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

  const contextValue: PartnerOfferContextType = {
    hasNewOffer,
    latestOffer,
    bannerVisible,
    dismissBanner,
  };

  return (
    <PartnerOfferContext.Provider value={contextValue}>
      {children}
      {bannerVisible && latestOffer && (
        <div className="fixed top-0 left-0 right-0 z-50 bg-brand-teal text-slate-950 px-4 py-3 flex items-center justify-between shadow-lg">
          <div className="flex items-center gap-2">
            <span className="font-bold text-sm">New print job</span>
            {latestOffer.deliveryFee != null && (
              <span className="text-sm">— ₹{latestOffer.deliveryFee}</span>
            )}
            {latestOffer.pickupZone && (
              <span className="text-xs opacity-80">· {latestOffer.pickupZone}</span>
            )}
          </div>
          <Link
            href="/partner"
            className="text-sm font-semibold underline"
            onClick={dismissBanner}
          >
            View
          </Link>
        </div>
      )}
    </PartnerOfferContext.Provider>
  );
}
