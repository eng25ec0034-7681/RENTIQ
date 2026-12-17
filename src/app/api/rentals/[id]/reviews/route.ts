import { NextResponse } from "next/server";
import { createClient, getUserOrThrow } from "@/lib/supabase/server";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rentalId } = await params;
    const user = await getUserOrThrow();

    const supabase = await createClient();

    // Verify user is a participant of this rental
    const { data: rental, error: fetchErr } = await supabase
      .from("rentals")
      .select("id, renter_id, owner_id")
      .eq("id", rentalId)
      .single();

    if (fetchErr || !rental) {
      return NextResponse.json({ error: "Rental not found" }, { status: 404 });
    }

    if (rental.renter_id !== user.id && rental.owner_id !== user.id) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    // Get reviews for this rental
    const { data: reviews, error: reviewsErr } = await supabase
      .from("rental_reviews")
      .select("id, reviewer_role, reviewee_id, rating, comment, created_at")
      .eq("rental_id", rentalId);

    if (reviewsErr) {
      return NextResponse.json({ error: reviewsErr.message }, { status: 500 });
    }

    // Get reviewer names
    const reviewsWithNames = await Promise.all(
      (reviews || []).map(async (review) => {
        const { data: profile } = await supabase
          .from("profiles")
          .select("name")
          .eq("id", review.reviewee_id)
          .single();
        return {
          ...review,
          reviewee_name: profile?.name || "Unknown",
        };
      })
    );

    return NextResponse.json({ reviews: reviewsWithNames });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Unauthorized";
    return NextResponse.json({ error: msg }, { status: msg.includes("authenticated") ? 401 : 500 });
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rentalId } = await params;
    const user = await getUserOrThrow();

    const supabase = await createClient();

    // Verify rental exists and is completed
    const { data: rental, error: fetchErr } = await supabase
      .from("rentals")
      .select("id, renter_id, owner_id, status")
      .eq("id", rentalId)
      .single();

    if (fetchErr || !rental) {
      return NextResponse.json({ error: "Rental not found" }, { status: 404 });
    }

    if (rental.status !== "COMPLETED") {
      return NextResponse.json({ error: "Can only review completed rentals" }, { status: 400 });
    }

    // Verify user is a participant
    if (rental.renter_id !== user.id && rental.owner_id !== user.id) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }

    const body = await request.json();
    const { rating, comment } = body;

    if (!rating || rating < 1 || rating > 5) {
      return NextResponse.json({ error: "Rating must be between 1 and 5" }, { status: 400 });
    }

    if (comment && comment.length > 300) {
      return NextResponse.json({ error: "Comment must be 300 characters or less" }, { status: 400 });
    }

    // Determine reviewer role and reviewee
    const reviewerRole = user.id === rental.owner_id ? "OWNER" : "RENTER";
    const revieweeId = user.id === rental.owner_id ? rental.renter_id : rental.owner_id;

    // Check if already reviewed
    const { data: existingReview } = await supabase
      .from("rental_reviews")
      .select("id")
      .eq("rental_id", rentalId)
      .eq("reviewer_role", reviewerRole)
      .eq("reviewee_id", revieweeId)
      .single();

    if (existingReview) {
      return NextResponse.json({ error: "You have already reviewed this rental" }, { status: 400 });
    }

    // Insert review
    const { data: review, error: insertErr } = await supabase
      .from("rental_reviews")
      .insert({
        rental_id: rentalId,
        reviewer_role: reviewerRole,
        reviewee_id: revieweeId,
        rating,
        comment: comment || null,
      })
      .select()
      .single();

    if (insertErr) {
      return NextResponse.json({ error: insertErr.message }, { status: 500 });
    }

    return NextResponse.json({ review }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Unauthorized";
    return NextResponse.json({ error: msg }, { status: msg.includes("authenticated") ? 401 : 500 });
  }
}
