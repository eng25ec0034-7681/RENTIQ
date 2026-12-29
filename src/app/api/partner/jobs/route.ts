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

    // Get open print offers
    const { data: printOffers, error: printErr } = await supabase
      .from("print_orders")
      .select(`
        id,
        created_at,
        pickup_zone,
        drop_point,
        total_amount,
        customer_name,
        customer_phone
      `)
      .eq("status", "OFFERED")
      .order("created_at", { ascending: false });

    // Get open parcel offers
    const { data: parcelOffers, error: parcelErr } = await supabase
      .from("parcel_orders")
      .select(`
        id,
        created_at,
        pickup_zone,
        drop_point,
        total_amount,
        customer_name,
        customer_phone
      `)
      .eq("status", "OFFERED")
      .order("created_at", { ascending: false });

    if (printErr || parcelErr) {
      return NextResponse.json({ error: "Failed to fetch offers" }, { status: 500 });
    }

    const offers = [
      ...(printOffers || []).map((row: any) => ({
        id: row.id,
        type: "Print" as const,
        jobId: row.id,
        createdAt: row.created_at,
        pickupZone: row.pickup_zone,
        dropPoint: row.drop_point,
        totalAmount: row.total_amount,
        customerName: row.customer_name,
        customerPhone: row.customer_phone,
      })),
      ...(parcelOffers || []).map((row: any) => ({
        id: row.id,
        type: "Parcel" as const,
        jobId: row.id,
        createdAt: row.created_at,
        pickupZone: row.pickup_zone,
        dropPoint: row.drop_point,
        totalAmount: row.total_amount,
        customerName: row.customer_name,
        customerPhone: row.customer_phone,
      })),
    ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return NextResponse.json({ offers });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Unauthorized";
    return NextResponse.json({ error: msg }, { status: msg.includes("authenticated") ? 401 : 500 });
  }
}
