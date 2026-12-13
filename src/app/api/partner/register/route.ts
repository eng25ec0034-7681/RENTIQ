import { NextRequest, NextResponse } from "next/server";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

const MOBILE_REGEX = /^[6-9][0-9]{9}$/;

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const phone =
      typeof body?.phone === "string" ? body.phone.replace(/\D/g, "").trim() : "";
    const zones: string[] = Array.isArray(body?.zones)
      ? body.zones
          .filter((z: unknown): z is string => typeof z === "string" && z.trim().length > 0)
          .map((z: string) => z.trim())
      : [];

    if (!MOBILE_REGEX.test(phone)) {
      return NextResponse.json(
        { error: "Enter a valid 10-digit mobile number starting with 6-9." },
        { status: 400 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const db =
      supabaseUrl && serviceRoleKey
        ? createServiceClient(supabaseUrl, serviceRoleKey, {
            auth: { persistSession: false },
          })
        : supabase;

    // Save phone on public.profiles
    const { error: phoneError } = await db
      .from("profiles")
      .update({ phone })
      .eq("id", user.id);

    if (phoneError) {
      return NextResponse.json({ error: phoneError.message }, { status: 500 });
    }

    const payload = {
      user_id: user.id,
      is_approved: true,
      is_online: false,
      zones,
    };
    console.log("partner_profiles upsert payload:", payload);

    const { data: partner, error: upsertError } = await db
      .from("partner_profiles")
      .upsert(payload, { onConflict: "user_id" })
      .select("user_id, is_approved, is_online, radius_km, created_at, updated_at, zones")
      .single();

    if (upsertError || !partner) {
      if (upsertError) {
        console.error(
          "partner_profiles upsert error:",
          upsertError.code,
          upsertError.message
        );
      }
      return NextResponse.json(
        { error: upsertError?.message || "Could not register partner" },
        { status: 500 }
      );
    }

    return NextResponse.json({ partner }, { status: 200 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
