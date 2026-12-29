import { NextResponse } from "next/server";
import { createClient, getUserOrThrow } from "@/lib/supabase/server";

const ALLOWED_MIME_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

export async function POST(request: Request) {
  try {
    const user = await getUserOrThrow();
    const supabase = await createClient();

    const formData = await request.formData();
    const jobKind = formData.get("job_kind") as string; // "PRINT" | "PARCEL" | "DELIVERY"
    const jobId = formData.get("job_id") as string;
    const orderId = formData.get("order_id") as string | null;
    const caption = formData.get("caption") as string | null;

    if (!jobKind || !jobId) {
      return NextResponse.json({ error: "job_kind and job_id are required" }, { status: 400 });
    }

    if (!["PRINT", "PARCEL", "DELIVERY"].includes(jobKind)) {
      return NextResponse.json({ error: "Invalid job_kind" }, { status: 400 });
    }

    const file = formData.get("photo") as File | null;
    if (!file) {
      return NextResponse.json({ error: "Photo is required" }, { status: 400 });
    }

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      return NextResponse.json(
        { error: "Invalid file type. Only JPG, PNG, and WebP are allowed." },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "File size exceeds the 5MB limit." },
        { status: 400 }
      );
    }

    // Verify the partner owns this job (without filtering by status)
    const jobTable = jobKind === "PRINT" ? "print_jobs" : "parcel_jobs";
    const { data: job, error: jobError } = await supabase
      .from(jobTable)
      .select("id, partner_id, order_id")
      .eq("id", jobId)
      .eq("partner_id", user.id)
      .maybeSingle();

    if (jobError) {
      return NextResponse.json(
        { error: `${jobError.code ?? "JOB_QUERY_ERROR"}: ${jobError.message}` },
        { status: 500 }
      );
    }

    if (!job?.partner_id) {
      return NextResponse.json(
        { error: "This job has no partner assigned" },
        { status: 403 }
      );
    }

    if (job.partner_id !== user.id) {
      return NextResponse.json(
        { error: "This job belongs to another partner" },
        { status: 403 }
      );
    }

    // Upload to job-proofs bucket
    const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
    const filePath = `${user.id}/${jobKind}_${jobId}_${Date.now()}.${ext}`;

    const buffer = Buffer.from(await file.arrayBuffer());
    const { error: uploadError } = await supabase.storage
      .from("job-proofs")
      .upload(filePath, buffer, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      return NextResponse.json({ error: `Failed to upload photo: ${uploadError.message}` }, { status: 500 });
    }

    const normalizedJobKind = String(jobKind).toUpperCase() === "PRINT" ? "PRINT" : "PARCEL";
    const resolvedJobId = job?.id ?? jobId;
    const proofPayload = {
      job_kind: normalizedJobKind,
      job_id: resolvedJobId,
      order_id: orderId || job?.order_id || null,
      partner_id: user.id,
      storage_path: filePath,
      caption: caption?.trim() || null,
    };
    console.log("record_job_proof payload:", {
      p_job_id: resolvedJobId,
      p_kind: normalizedJobKind,
      auth_uid: user.id,
    });

    // Record proof via RPC
    const { data: proofRecord, error: insertError } = await supabase.rpc(
      "record_job_proof",
      {
        p_job_id: resolvedJobId,
        p_kind: normalizedJobKind,
        p_storage_path: filePath,
        p_caption: caption?.trim() || null,
      }
    );

    if (insertError) {
      return NextResponse.json(
        { error: `${insertError.code ?? "INSERT_ERROR"}: ${insertError.message}` },
        { status: 500 }
      );
    }

    // Get signed URL for the uploaded photo
    const { data: signedData } = await supabase.storage
      .from("job-proofs")
      .createSignedUrl(filePath, 3600);

    return NextResponse.json(
      {
        proof: {
          ...proofRecord,
          signed_url: signedData?.signedUrl || null,
        },
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Unauthorized";
    return NextResponse.json({ error: msg }, { status: msg.includes("authenticated") ? 401 : 500 });
  }
}
