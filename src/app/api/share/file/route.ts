import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@/lib/supabase/server";

const TWENTY_FOUR_HOURS_SECONDS = 60 * 60 * 24;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const filePath =
      typeof body?.filePath === "string" ? body.filePath.trim() : "";
    const orderId =
      typeof body?.orderId === "string" && body.orderId.trim()
        ? body.orderId.trim()
        : undefined;
    const jobId =
      typeof body?.jobId === "string" && body.jobId.trim()
        ? body.jobId.trim()
        : undefined;

    if (!filePath) {
      return NextResponse.json(
        { error: "filePath is required" },
        { status: 400 }
      );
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

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    let orderRow: {
      id: string;
      customer_id: string;
      file_path: string | null;
    } | null = null;
    let jobRow: {
      id: string;
      order_id: string;
      partner_id: string | null;
    } | null = null;

    if (jobId) {
      const { data: job } = await admin
        .from("print_jobs")
        .select("id, order_id, partner_id")
        .eq("id", jobId)
        .maybeSingle();

      if (job) {
        jobRow = job;
        const { data: order } = await admin
          .from("print_orders")
          .select("id, customer_id, file_path")
          .eq("id", job.order_id)
          .maybeSingle();
        orderRow = order ?? null;
      }
    } else if (orderId) {
      const [{ data: order }, { data: job }] = await Promise.all([
        admin
          .from("print_orders")
          .select("id, customer_id, file_path")
          .eq("id", orderId)
          .maybeSingle(),
        admin
          .from("print_jobs")
          .select("id, order_id, partner_id")
          .eq("order_id", orderId)
          .maybeSingle(),
      ]);
      orderRow = order ?? null;
      jobRow = job ?? null;
    } else {
      const { data: order } = await admin
        .from("print_orders")
        .select("id, customer_id, file_path")
        .eq("file_path", filePath)
        .maybeSingle();

      if (order) {
        orderRow = order;
        const { data: job } = await admin
          .from("print_jobs")
          .select("id, order_id, partner_id")
          .eq("order_id", order.id)
          .maybeSingle();
        jobRow = job ?? null;
      }
    }

    if (!orderRow) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    if (orderRow.file_path !== filePath) {
      return NextResponse.json(
        { error: "File does not match order" },
        { status: 403 }
      );
    }

    const isCustomer = orderRow.customer_id === user.id;
    const isAssignedPartner = Boolean(
      jobRow?.partner_id && jobRow.partner_id === user.id
    );

    if (!isCustomer && !isAssignedPartner) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { data, error } = await admin.storage
      .from("print-files")
      .createSignedUrl(filePath, TWENTY_FOUR_HOURS_SECONDS);

    if (error || !data?.signedUrl) {
      return NextResponse.json(
        { error: error?.message || "Could not create share link" },
        { status: 500 }
      );
    }

    return NextResponse.json({ url: data.signedUrl });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
