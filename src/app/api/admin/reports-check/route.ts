import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  try {
    const supabase = await createClient();

    // Count by target_type
    const { data: allReports } = await supabase
      .from("reports")
      .select("target_type");

    const countsByType: Record<string, number> = {};
    (allReports || []).forEach((r: any) => {
      countsByType[r.target_type] = (countsByType[r.target_type] || 0) + 1;
    });

    // Count null target_id
    const { count: nullCount } = await supabase
      .from("reports")
      .select("id", { count: "exact", head: true })
      .is("target_id", null);

    return NextResponse.json({
      counts_by_type: countsByType,
      null_target_count: nullCount || 0,
      total_reports: allReports?.length || 0,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
