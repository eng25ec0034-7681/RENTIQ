import { NextResponse } from "next/server";
import { createClient, getUserOrThrow } from "@/lib/supabase/server";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: userId } = await params;
    const user = await getUserOrThrow();

    const supabase = await createClient();

    // Get user ratings
    const { data: rating, error: ratingErr } = await supabase
      .from("user_ratings")
      .select("avg_rating, review_count")
      .eq("user_id", userId)
      .single();

    // Get user disputes
    const { data: dispute, error: disputeErr } = await supabase
      .from("user_disputes")
      .select("dispute_count")
      .eq("user_id", userId)
      .single();

    // Get recent reviews (last 3)
    const { data: recentReviews, error: reviewsErr } = await supabase
      .from("rental_reviews")
      .select("rating, comment, created_at")
      .eq("reviewee_id", userId)
      .order("created_at", { ascending: false })
      .limit(3);

    if (ratingErr && ratingErr.code !== "PGRST116") {
      return NextResponse.json({ error: ratingErr.message }, { status: 500 });
    }

    if (disputeErr && disputeErr.code !== "PGRST116") {
      return NextResponse.json({ error: disputeErr.message }, { status: 500 });
    }

    if (reviewsErr) {
      return NextResponse.json({ error: reviewsErr.message }, { status: 500 });
    }

    return NextResponse.json({
      avg_rating: rating?.avg_rating || null,
      review_count: rating?.review_count || 0,
      dispute_count: dispute?.dispute_count || 0,
      recent_reviews: recentReviews || [],
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Unauthorized";
    return NextResponse.json({ error: msg }, { status: msg.includes("authenticated") ? 401 : 500 });
  }
}
