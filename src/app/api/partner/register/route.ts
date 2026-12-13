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

    // Insert (or update if already exists) into public.partner_profiles
    const { data: existing } = await db
      .from("partner_profiles")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (existing) {
      const { data: updated, error: updateError } = await db
        .from("partner_profiles")
        .update({
          is_approved: true,
          is_online: false,
          zones,
        })
        .eq("user_id", user.id)
        .select("user_id, is_approved, is_online, zones")
        .single();

      if (updateError) {
        return NextResponse.json({ error: updateError.message }, { status: 500 });
      }
      return NextResponse.json({ partner: updated }, { status: 200 });
    }

    const { data: inserted, error: insertError } = await db
      .from("partner_profiles")
      .insert({
        user_id: user.id,
        is_approved: true,
        is_online: false,
        zones,
      })
      .select("user_id, is_approved, is_online, zones")
      .single();

    if (insertError) {
      return NextResponse.json({ error: insertError.message }, { status: 500 });
    }

    return NextResponse.json({ partner: inserted }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
