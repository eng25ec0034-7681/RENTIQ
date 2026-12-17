"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { createClient } from "@/lib/supabase/client";

interface PartnerProfile {
  user_id: string;
  is_online: boolean;
}

interface PartnerDutyToggleProps {
  showLabel?: boolean;
  className?: string;
  variant?: "default" | "header";
}

export function PartnerDutyToggle({ showLabel = false, className = "", variant = "default" }: PartnerDutyToggleProps) {
  const [profile, setProfile] = useState<PartnerProfile | null>(null);
  const [localChecked, setLocalChecked] = useState(false);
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
      setLocalChecked(false);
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
      setLocalChecked(data.is_online);
    } else {
      setProfile(null);
      profileRef.current = null;
      setLocalChecked(false);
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

  const handleToggle = useCallback(async (checked: boolean) => {
    const currentProfile = profileRef.current;
    if (!currentProfile || togglingRef.current) return;

    // Optimistic update
    setLocalChecked(checked);
    togglingRef.current = true;
    setToggling(true);

    try {
      const { data, error } = await supabase
        .from("partner_profiles")
        .update({ is_online: checked })
        .eq("user_id", currentProfile.user_id)
        .select()
        .single();

      if (error) {
        // Revert on error
        setLocalChecked(currentProfile.is_online);
        console.error("Failed to toggle duty:", error);
      } else if (data) {
        setProfile(data);
        profileRef.current = data;
        setLocalChecked(data.is_online);
      }
    } catch (err) {
      // Revert on error
      if (profileRef.current) {
        setLocalChecked(profileRef.current.is_online);
      }
      console.error("Failed to toggle duty:", err);
    } finally {
      togglingRef.current = false;
      setToggling(false);
    }
  }, [supabase]);

  if (!profile) return null;

  // Header variant: compact pill button
  if (variant === "header") {
    return (
      <button
        type="button"
        role="switch"
        aria-checked={localChecked}
        aria-label={localChecked ? "On duty" : "Off duty"}
        disabled={toggling}
        onClick={() => handleToggle(!localChecked)}
        onKeyDown={(e) => {
          if (e.key === " " || e.key === "Enter") {
            e.preventDefault();
            handleToggle(!localChecked);
          }
        }}
        className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors duration-200 active:scale-95 min-h-[44px] ${
          localChecked
            ? "bg-emerald-400 text-emerald-950"
            : "bg-white/15 text-white/90"
        }`}
      >
        <span
          className={`inline-block w-2 h-2 rounded-full mr-2 ${
            localChecked ? "bg-emerald-900" : "bg-white/60"
          }`}
        />
        {localChecked ? "On duty" : "Off duty"}
      </button>
    );
  }

  // Default variant: switch for partner page
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      {showLabel && (
        <span className="text-[11px] font-semibold text-white/90">
          {localChecked ? "On duty" : "Off duty"}
        </span>
      )}
      <button
        type="button"
        role="switch"
        aria-checked={localChecked}
        aria-label={localChecked ? "On duty" : "Off duty"}
        disabled={toggling}
        onClick={() => handleToggle(!localChecked)}
        onKeyDown={(e) => {
          if (e.key === " " || e.key === "Enter") {
            e.preventDefault();
            handleToggle(!localChecked);
          }
        }}
        className={`relative inline-flex items-center justify-center rounded-full transition-colors duration-200 ease-out min-h-[44px] ${
          localChecked ? "bg-emerald-500" : "bg-slate-300"
        }`}
        style={{ width: "44px", height: "26px" }}
      >
        <span
          className={`inline-block rounded-full bg-white shadow-md transition-transform duration-200 ease-out ${
            localChecked ? "translate-x-[20px]" : "translate-x-[2px]"
          }`}
          style={{ width: "22px", height: "22px" }}
        />
      </button>
    </div>
  );
}
