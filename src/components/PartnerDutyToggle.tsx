"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { createClient } from "@/lib/supabase/client";

interface PartnerProfile {
  user_id: string;
  is_online: boolean;
}

export function PartnerDutyToggle() {
  const [profile, setProfile] = useState<PartnerProfile | null>(null);
  const [toggling, setToggling] = useState(false);
  const profileRef = useRef<PartnerProfile | null>(null);
  const togglingRef = useRef(false);
  const supabase = createClient();

  const loadProfile = useCallback(async () => {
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
      profileRef.current = data;
    } else {
      setProfile(null);
      profileRef.current = null;
    }
  }, [supabase]);

  useEffect(() => {
    loadProfile();

    // Poll every 5 seconds to sync with partner page toggle
    const interval = setInterval(() => {
      loadProfile();
    }, 5000);

    return () => clearInterval(interval);
  }, [loadProfile]);

  const handleToggle = useCallback(async () => {
    const currentProfile = profileRef.current;
    if (!currentProfile || togglingRef.current) return;

    const nextOnline = !currentProfile.is_online;
    togglingRef.current = true;
    setToggling(true);

    try {
      const { data, error } = await supabase
        .from("partner_profiles")
        .update({ is_online: nextOnline })
        .eq("user_id", currentProfile.user_id)
        .select()
        .single();

      if (error) {
        console.error("Failed to toggle duty:", error);
      } else if (data) {
        setProfile(data);
        profileRef.current = data;
      }
    } catch (err) {
      console.error("Failed to toggle duty:", err);
    } finally {
      togglingRef.current = false;
      setToggling(false);
    }
  }, [supabase]);

  if (!profile) return null;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={profile.is_online}
      aria-label="On duty"
      onClick={handleToggle}
      disabled={toggling}
      className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900/80 backdrop-blur border border-slate-700 min-h-[44px] min-w-[44px] transition hover:bg-slate-800 disabled:opacity-50"
    >
      <span
        className={`w-2 h-2 rounded-full ${
          profile.is_online ? "bg-emerald-400" : "bg-slate-500"
        }`}
      />
      <span className="text-xs font-semibold text-slate-300">
        {profile.is_online ? "On duty" : "Off duty"}
      </span>
    </button>
  );
}
