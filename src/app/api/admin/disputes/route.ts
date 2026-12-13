import { NextRequest, NextResponse } from "next/server";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_STATUSES = ["open", "resolved", "dismissed"] as const;
type ReportStatus = (typeof ALLOWED_STATUSES)[number];

async function requireAdminClient() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }

  const { data: roleRow, error: roleError } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .in("role", ["admin", "super_admin"])
    .maybeSingle();

  if (roleError || !roleRow) {
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const db =
    supabaseUrl && serviceRoleKey
      ? createServiceClient(supabaseUrl, serviceRoleKey, {
          auth: { persistSession: false },
        })
      : supabase;

  return { db };
}

async function resolveProfileName(
  db: any,
  userId: string | null | undefined
): Promise<string | null> {
  if (!userId) return null;
  const { data } = await db
    .from("profiles")
    .select("name")
    .eq("id", userId)
    .maybeSingle();
  return data?.name ?? null;
}

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminClient();
    if ("error" in auth && auth.error) return auth.error;
    const db = auth.db;

    const reportId = request.nextUrl.searchParams.get("id");

    if (!reportId) {
      const { data: rows, error } = await db
        .from("reports")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      const reports = Array.isArray(rows) ? rows : [];
      const reporterIds = Array.from(
        new Set(reports.map((r: any) => r.reporter_id).filter(Boolean))
      );

      const profileMap: Record<string, string> = {};
      if (reporterIds.length > 0) {
        const { data: profiles } = await db
          .from("profiles")
          .select("id, name")
          .in("id", reporterIds);
        for (const p of profiles ?? []) {
          if (p?.id) profileMap[p.id] = p.name ?? "Unknown";
        }
      }

      const items = reports.map((r: any) => ({
        id: r.id,
        order_id: r.order_id ?? r.target_id,
        reporter_id: r.reporter_id,
        reporter_name: profileMap[r.reporter_id] ?? "Unknown",
        target_type: r.target_type,
        target_id: r.target_id,
        reason: r.reason,
        status: ALLOWED_STATUSES.includes(r.status) ? r.status : "open",
        created_at: r.created_at,
      }));

      return NextResponse.json({ reports: items });
    }

    // Detail view for a specific report
    const { data: report, error: reportError } = await db
      .from("reports")
      .select("*")
      .eq("id", reportId)
      .maybeSingle();

    if (reportError || !report) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 });
    }

    const lookupOrderId: string = report.order_id ?? report.target_id;
    let orderDetails: Record<string, unknown> | null = null;
    let customerName: string | null = null;
    let partnerName: string | null = null;

    // 1. Check rentals
    const { data: rental } = await db
      .from("rentals")
      .select("id, listing_id, renter_id, owner_id, start_date, end_date, status, total_amount, fulfillment")
      .eq("id", lookupOrderId)
      .maybeSingle();

    if (rental) {
      orderDetails = {
        kind: "RENTAL",
        id: rental.id,
        status: rental.status,
        total_amount: rental.total_amount,
        fulfillment: rental.fulfillment,
        start_date: rental.start_date,
        end_date: rental.end_date,
      };
      [customerName, partnerName] = await Promise.all([
        resolveProfileName(db, rental.renter_id),
        resolveProfileName(db, rental.owner_id),
      ]);
    }

    // 2. Check print_orders
    if (!orderDetails) {
      const { data: printOrder } = await db
        .from("print_orders")
        .select("id, customer_id, pickup_zone, drop_point, total_amount, payment_status, status, created_at")
        .eq("id", lookupOrderId)
        .maybeSingle();

      if (printOrder) {
        const { data: printJob } = await db
          .from("print_jobs")
          .select("id, partner_id, status")
          .eq("order_id", printOrder.id)
          .maybeSingle();

        orderDetails = {
          kind: "PRINT",
          id: printOrder.id,
          status: printJob?.status ?? printOrder.status,
          total_amount: printOrder.total_amount,
          payment_status: printOrder.payment_status,
          pickup_zone: printOrder.pickup_zone,
          drop_point: printOrder.drop_point,
        };
        [customerName, partnerName] = await Promise.all([
          resolveProfileName(db, printOrder.customer_id),
          resolveProfileName(db, printJob?.partner_id),
        ]);
      }
    }

    // 3. Check parcel_orders
    if (!orderDetails) {
      const { data: parcelOrder } = await db
        .from("parcel_orders")
        .select("id, customer_id, pickup_zone, drop_point, total_amount, payment_status, status, created_at")
        .eq("id", lookupOrderId)
        .maybeSingle();

      if (parcelOrder) {
        const { data: parcelJob } = await db
          .from("parcel_jobs")
          .select("id, partner_id, status")
          .eq("order_id", parcelOrder.id)
          .maybeSingle();

        orderDetails = {
          kind: "PARCEL",
          id: parcelOrder.id,
          status: parcelJob?.status ?? parcelOrder.status,
          total_amount: parcelOrder.total_amount,
          payment_status: parcelOrder.payment_status,
          pickup_zone: parcelOrder.pickup_zone,
          drop_point: parcelOrder.drop_point,
        };
        [customerName, partnerName] = await Promise.all([
          resolveProfileName(db, parcelOrder.customer_id),
          resolveProfileName(db, parcelJob?.partner_id),
        ]);
      }
    }

    // Load pickup/delivery photos as signed URLs from job_photos (or job_proofs / rental_evidence fallback)
    const photos: Array<{ id: string; label: string; url: string; created_at?: string }> = [];

    try {
      const { data: jobPhotos } = await db
        .from("job_photos")
        .select("*")
        .eq("order_id", lookupOrderId);

      if (Array.isArray(jobPhotos)) {
        for (const jp of jobPhotos) {
          const path = jp.storage_path ?? jp.photo_path ?? jp.path;
          if (typeof path === "string" && path) {
            const bucket = jp.bucket ?? "job-photos";
            const { data: signed } = await db.storage
              .from(bucket)
              .createSignedUrl(path, 3600);
            if (signed?.signedUrl) {
              photos.push({
                id: jp.id ?? path,
                label: jp.photo_type ?? jp.type ?? jp.stage ?? "Photo",
                url: signed.signedUrl,
                created_at: jp.created_at,
              });
            }
          }
        }
      }
    } catch {
      // job_photos may not exist yet
    }

    try {
      const { data: proofs } = await db
        .from("job_proofs")
        .select("id, storage_path, caption, created_at")
        .eq("order_id", lookupOrderId);

      if (Array.isArray(proofs)) {
        for (const proof of proofs) {
          if (proof.storage_path) {
            const { data: signed } = await db.storage
              .from("job-proofs")
              .createSignedUrl(proof.storage_path, 3600);
            if (signed?.signedUrl) {
              photos.push({
                id: proof.id,
                label: proof.caption || "Job proof",
                url: signed.signedUrl,
                created_at: proof.created_at,
              });
            }
          }
        }
      }
    } catch {
      // ignore if unavailable
    }

    if (rental) {
      try {
        const { data: evidenceRows } = await db
          .from("rental_evidence")
          .select("id, type, photo_paths, created_at")
          .eq("rental_id", rental.id);

        if (Array.isArray(evidenceRows)) {
          for (const ev of evidenceRows) {
            for (const path of ev.photo_paths ?? []) {
              const { data: signed } = await db.storage
                .from("rental-evidence")
                .createSignedUrl(path, 3600);
              if (signed?.signedUrl) {
                photos.push({
                  id: `${ev.id}-${path}`,
                  label: ev.type ?? "Evidence",
                  url: signed.signedUrl,
                  created_at: ev.created_at,
                });
              }
            }
          }
        }
      } catch {
        // ignore if unavailable
      }
    }

    // Load messages from order's conversation (if any)
    let messages: Array<{
      id: string;
      sender_id: string;
      sender_name: string;
      body: string;
      created_at: string;
    }> = [];

    let conversationId: string | null = null;

    if (rental) {
      const { data: conv } = await db
        .from("conversations")
        .select("id")
        .eq("rental_id", rental.id)
        .maybeSingle();
      conversationId = conv?.id ?? null;
    }

    if (!conversationId && report.target_type === "MESSAGE") {
      const { data: msg } = await db
        .from("messages")
        .select("conversation_id")
        .eq("id", report.target_id)
        .maybeSingle();
      conversationId = msg?.conversation_id ?? null;
    }

    if (conversationId) {
      const { data: rawMsgs } = await db
        .from("messages")
        .select("id, sender_id, body, created_at")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: true })
        .limit(100);

      if (Array.isArray(rawMsgs) && rawMsgs.length > 0) {
        const senderIds = Array.from(
          new Set(rawMsgs.map((m: any) => m.sender_id).filter(Boolean))
        );
        const senderMap: Record<string, string> = {};
        if (senderIds.length > 0) {
          const { data: senderProfiles } = await db
            .from("profiles")
            .select("id, name")
            .in("id", senderIds);
          for (const sp of senderProfiles ?? []) {
            if (sp?.id) senderMap[sp.id] = sp.name ?? "Unknown";
          }
        }
        messages = rawMsgs.map((m: any) => ({
          id: m.id,
          sender_id: m.sender_id,
          sender_name: senderMap[m.sender_id] ?? "Unknown",
          body: m.body,
          created_at: m.created_at,
        }));
      }
    }

    return NextResponse.json({
      detail: {
        order: orderDetails,
        customer_name: customerName,
        partner_name: partnerName,
        photos,
        messages,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminClient();
    if ("error" in auth && auth.error) return auth.error;
    const db = auth.db;

    const body = await request.json().catch(() => null);
    const id = typeof body?.id === "string" ? body.id.trim() : "";
    const status = typeof body?.status === "string" ? body.status.trim().toLowerCase() : "";

    if (!id || !ALLOWED_STATUSES.includes(status as ReportStatus)) {
      return NextResponse.json(
        { error: "Valid report id and status (open, resolved, dismissed) are required" },
        { status: 400 }
      );
    }

    const { error } = await db
      .from("reports")
      .update({ status })
      .eq("id", id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, id, status });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
