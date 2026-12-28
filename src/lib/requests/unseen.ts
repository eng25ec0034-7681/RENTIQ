import type { SupabaseClient } from "@supabase/supabase-js";

const STORAGE_PREFIX = "rentiq_requests_last_seen_";

export function getRequestsLastSeen(userId: string): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
}

export function markRequestsSeen(userId: string): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(`${STORAGE_PREFIX}${userId}`, new Date().toISOString());
}

export async function fetchUnseenRequestsCount(
  supabase: SupabaseClient,
  userId: string
): Promise<number> {
  const lastSeen = getRequestsLastSeen(userId);
  let query = supabase
    .from("rental_requests")
    .select("id", { count: "exact", head: true })
    .eq("status", "OPEN")
    .neq("user_id", userId);

  if (lastSeen) {
    query = query.gt("created_at", lastSeen);
  }

  const { count, error } = await query;
  if (error || typeof count !== "number") return 0;
  return count;
}

export function formatUnseenBadge(count: number): string | null {
  if (count <= 0) return null;
  return count > 9 ? "9+" : String(count);
}
