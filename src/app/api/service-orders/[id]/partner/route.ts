import { NextRequest, NextResponse } from "next/server";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import { createServerClient } from "@/lib/supabase/server";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: orderId } = await context.params;
    const kindParam = request.nextUrl.searchParams.get("kind")?.toUpperCase();

    if (!orderId) {
      return NextResponse.json({ error: "Missing order id" }, { status: 400 });
    }

    const supabase = await createServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json(
        { error: "Server configuration missing" },
        { status: 500 }
      );
    }

    const admin = createServiceClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    let resolvedKind: "PRINT" | "PARCEL" | null =
      kindParam === "PRINT" || kindParam === "PARCEL" ? kindParam : null;
    let isOwner = false;

    if (!resolvedKind || resolvedKind === "PRINT") {
      const { data: printOrder } = await admin
        .from("print_orders")
        .select("id, customer_id")
        .eq("id", orderId)
        .maybeSingle();

      if (printOrder) {
        resolvedKind = "PRINT";
        isOwner = printOrder.customer_id === user.id;
      }
    }

    if (!isOwner && (!resolvedKind || resolvedKind === "PARCEL")) {
      const { data: parcelOrder } = await admin
        .from("parcel_orders")
        .select("id, customer_id")
        .eq("id", orderId)
        .maybeSingle();

      if (parcelOrder) {
        resolvedKind = "PARCEL";
        isOwner = parcelOrder.customer_id === user.id;
      }
    }

    if (!resolvedKind) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    if (!isOwner) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const jobTable = resolvedKind === "PRINT" ? "print_jobs" : "parcel_jobs";
    const { data: jobRow } = await admin
      .from(jobTable)
      .select("partner_id, status")
      .eq("order_id", orderId)
      .maybeSingle();

    if (!jobRow?.partner_id) {
      return NextResponse.json({ partner: null });
    }

    const [{ data: profileRow }, { data: ratingRow }] = await Promise.all([
      admin
        .from("profiles")
        .select("id, name")
        .eq("id", jobRow.partner_id)
        .maybeSingle(),
      admin
        .from("partner_ratings")
        .select("avg_rating, review_count")
        .eq("partner_id", jobRow.partner_id)
        .maybeSingle(),
    ]);

    return NextResponse.json({
      partner: {
        partnerId: jobRow.partner_id,
        name: profileRow?.name ?? null,
        avgRating:
          typeof ratingRow?.avg_rating === "number"
            ? ratingRow.avg_rating
            : null,
        reviewCount:
          typeof ratingRow?.review_count === "number"
            ? ratingRow.review_count
            : 0,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
