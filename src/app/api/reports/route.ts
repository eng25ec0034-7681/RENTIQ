import { NextResponse } from "next/server";
import { createClient, getUserOrThrow } from "@/lib/supabase/server";
import { reportSchema } from "@/lib/validation/messageSchema";

export async function POST(request: Request) {
  try {
    const user = await getUserOrThrow();
    const body = await request.json();

    const parsed = reportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { target_type, target_id, reason, order_id, order_kind } = parsed.data;

    const supabase = await createClient();

    let finalTargetId = target_id;

    // When reporting a user on a service order, resolve the other party's ID
    if (target_type === "USER" && order_id && order_kind) {
      const jobTable = order_kind.toUpperCase() === "PARCEL" ? "parcel_jobs" : "print_jobs";
      const { data: job } = await supabase
        .from(jobTable)
        .select("partner_id, customer_id")
        .eq("order_id", order_id)
        .maybeSingle();

      if (job) {
        // If reporter is the customer, target the partner
        if (job.customer_id === user.id && job.partner_id) {
          finalTargetId = job.partner_id;
        }
        // If reporter is the partner, target the customer
        else if (job.partner_id === user.id && job.customer_id) {
          finalTargetId = job.customer_id;
        }
      }
    }

    const { data: report, error } = await supabase
      .from("reports")
      .insert({
        reporter_id: user.id,
        target_type,
        target_id: finalTargetId,
        reason,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, report }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Unauthorized";
    return NextResponse.json({ error: msg }, { status: msg.includes("authenticated") ? 401 : 500 });
  }
}
