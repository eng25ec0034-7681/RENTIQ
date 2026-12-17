"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { Switch } from "./Switch";

interface PartnerProfile {
  user_id: string;
  is_online: boolean;
}

interface PartnerDutyToggleProps {
  showLabel?: boolean;
  className?: string;
}

export function PartnerDutyToggle({ showLabel = false, className = "" }: PartnerDutyToggleProps) {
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

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      {showLabel && (
        <span className="text-xs font-semibold text-slate-300">On duty</span>
      )}
      <Switch
        checked={localChecked}
        onCheckedChange={handleToggle}
        disabled={toggling}
        aria-label="On duty"
      />
    </div>
  );
}
