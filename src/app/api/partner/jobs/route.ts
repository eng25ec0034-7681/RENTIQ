import { NextResponse } from "next/server";
import { createClient, getUserOrThrow } from "@/lib/supabase/server";

export async function GET(request: Request) {
  try {
    const user = await getUserOrThrow();
    const supabase = await createClient();

    // Verify user is a partner
    const { data: profile, error: profileErr } = await supabase
      .from("partner_profiles")
      .select("user_id, is_online")
      .eq("user_id", user.id)
      .maybeSingle();

    if (profileErr || !profile) {
      return NextResponse.json({ error: "Partner profile not found" }, { status: 404 });
    }

    if (!profile.is_online) {
      return NextResponse.json({ offers: [] });
    }

    // Get open offers using the existing RPC
    const { data, error } = await supabase.rpc("list_partner_offers");

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const offers = (data || []).map((row: any) => ({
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

    return NextResponse.json({ offers });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Unauthorized";
    return NextResponse.json({ error: msg }, { status: msg.includes("authenticated") ? 401 : 500 });
  }
}
