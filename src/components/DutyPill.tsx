"use client";

import { useState, useEffect, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";

interface DutyPillProps {
  variant?: "header" | "default";
  className?: string;
}

export function DutyPill({ variant = "default", className = "" }: DutyPillProps) {
  const [isOnline, setIsOnline] = useState(false);
  const [hasProfile, setHasProfile] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const supabase = createClient();

  const loadProfile = useCallback(async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setHasProfile(false);
        setIsOnline(false);
        return;
      }

      const { data, error } = await supabase
        .from("partner_profiles")
        .select("is_online")
        .eq("user_id", user.id)
        .maybeSingle();

      if (!error && data) {
        setHasProfile(true);
        setIsOnline(data.is_online);
      } else {
        setHasProfile(false);
        setIsOnline(false);
      }
    } catch (err) {
      console.error("Failed to load profile:", err);
      setHasProfile(false);
      setIsOnline(false);
    }
  }, [supabase]);

  useEffect(() => {
    loadProfile();

    // Poll every 5 seconds to sync
    const interval = setInterval(() => {
      loadProfile();
    }, 5000);

    return () => clearInterval(interval);
  }, [loadProfile]);

  const handleToggle = useCallback(async () => {
    setError(null);
    setToggling(true);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setError("Not authenticated");
        setToggling(false);
        return;
      }

      const { data, error } = await supabase
        .from("partner_profiles")
        .update({ is_online: !isOnline })
        .eq("user_id", user.id)
        .select("is_online")
        .single();

      if (error) {
        console.error("Failed to toggle duty:", error);
        setError(error.message || "Failed to update duty status");
      } else if (data) {
        setIsOnline(data.is_online);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to toggle duty";
      console.error("Failed to toggle duty:", err);
      setError(msg);
    } finally {
      setToggling(false);
    }
  }, [isOnline, supabase]);

  if (!hasProfile) return null;

  // Header variant colors (blue background)
  if (variant === "header") {
    return (
      <div className={className}>
        <button
          type="button"
          role="switch"
          aria-checked={isOnline}
          aria-label={isOnline ? "On duty" : "Off duty"}
          disabled={toggling}
          onClick={handleToggle}
          className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors duration-200 active:scale-95 min-h-[44px] ${
            isOnline
              ? "bg-emerald-400 text-emerald-950"
              : "bg-white/15 text-white/90"
          }`}
        >
          <span
            className={`inline-block w-2 h-2 rounded-full mr-2 ${
              isOnline ? "bg-emerald-900" : "bg-white/60"
            }`}
          />
          {isOnline ? "On duty" : "Off duty"}
        </button>
        {error && (
          <p className="text-[10px] text-red-400 mt-1">{error}</p>
        )}
      </div>
    );
  }

  // Default variant colors (dark background)
  return (
    <div className={className}>
      <button
        type="button"
        role="switch"
        aria-checked={isOnline}
        aria-label={isOnline ? "On duty" : "Off duty"}
        disabled={toggling}
        onClick={handleToggle}
        className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors duration-200 active:scale-95 min-h-[44px] ${
          isOnline
            ? "bg-emerald-500 text-white"
            : "bg-slate-100 text-slate-600"
        }`}
      >
        <span
          className={`inline-block w-2 h-2 rounded-full mr-2 ${
            isOnline ? "bg-white" : "bg-slate-400"
          }`}
        />
        {isOnline ? "On duty" : "Off duty"}
      </button>
      {error && (
        <p className="text-[10px] text-red-400 mt-1">{error}</p>
      )}
    </div>
  );
}
