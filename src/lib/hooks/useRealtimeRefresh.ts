"use client";

import { useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";

export function useRealtimeRefresh(
  channelName: string,
  tables: string[],
  onRefresh: () => void,
  enabled = true
) {
  const refreshRef = useRef(onRefresh);
  refreshRef.current = onRefresh;

  useEffect(() => {
    if (!enabled || tables.length === 0) return;

    const supabase = createClient();
    let fallbackTimer: ReturnType<typeof setInterval> | null = null;

    const startFallback = () => {
      if (fallbackTimer) return;
      fallbackTimer = setInterval(() => {
        refreshRef.current();
      }, 15000);
    };

    let channel = supabase.channel(channelName);
    for (const table of tables) {
      channel = channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table },
        () => {
          refreshRef.current();
        }
      );
    }

    channel.subscribe((status: string) => {
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        startFallback();
      }
    });

    return () => {
      if (fallbackTimer) clearInterval(fallbackTimer);
      supabase.removeChannel(channel);
    };
  }, [channelName, enabled, tables.join(",")]);
}
