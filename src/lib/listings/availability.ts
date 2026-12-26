import type { SupabaseClient } from "@supabase/supabase-js";

const ACTIVE_RENTAL_STATUSES = ["ACTIVE", "CONFIRMED", "BOOKED", "ONGOING"];

/**
 * Returns a Set of listing IDs that have an active rental covering today.
 */
export async function getOutOfStockListingIds(
  supabase: SupabaseClient,
  listingIds: string[]
): Promise<Set<string>> {
  if (listingIds.length === 0) return new Set();

  const today = new Date().toISOString().slice(0, 10);
  const { data } = await supabase
    .from("rentals")
    .select("listing_id")
    .in("listing_id", listingIds)
    .in("status", ACTIVE_RENTAL_STATUSES)
    .lte("start_date", today)
    .gte("end_date", today);

  const outOfStock = new Set<string>();
  if (data) {
    for (const row of data as { listing_id: string }[]) {
      if (row.listing_id) outOfStock.add(row.listing_id);
    }
  }
  return outOfStock;
}
