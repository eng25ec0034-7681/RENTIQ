import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { createClient } from "@supabase/supabase-js";

export async function POST(req: NextRequest) {
  const { filePath, jobId } = await req.json();

  if (!filePath || !jobId) {
    return NextResponse.json(
      { error: "filePath and jobId are required" },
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

  // The partner may only fetch files for jobs assigned to them.
  const { data: job } = await supabase
    .from("print_jobs")
    .select("id, partner_id")
    .eq("id", jobId)
    .eq("partner_id", user.id)
    .maybeSingle();

  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 403 });
  }

  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  );

  const { data, error } = await admin.storage
    .from("print-files")
    .createSignedUrl(filePath, 300);

  if (error || !data?.signedUrl) {
    return NextResponse.json(
      { error: error?.message || "Could not create link" },
      { status: 500 }
    );
  }

  return NextResponse.json({ url: data.signedUrl });
}
