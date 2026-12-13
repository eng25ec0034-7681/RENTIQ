import { NextRequest, NextResponse } from "next/server";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import * as webpush from "web-push";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { partnerIds, title, body: messageBody, jobId } = body as {
      partnerIds: string[];
      title: string;
      body: string;
      jobId?: string;
    };

    if (!Array.isArray(partnerIds) || partnerIds.length === 0) {
      return NextResponse.json({ error: "partnerIds is required and must be a non-empty array" }, { status: 400 });
    }

    if (!title || !messageBody) {
      return NextResponse.json({ error: "title and body are required" }, { status: 400 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json({ error: "Server configuration error" }, { status: 500 });
    }

    const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY;

    if (!vapidPublicKey || !vapidPrivateKey) {
      return NextResponse.json({ error: "VAPID keys not configured" }, { status: 500 });
    }

    webpush.setVapidDetails(
      `mailto:admin@rentiq.com`,
      vapidPublicKey,
      vapidPrivateKey
    );

    const admin = createServiceClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    // Fetch all push subscriptions for the given partner IDs
    const { data: subscriptions, error: fetchError } = await admin
      .from("push_subscriptions")
      .select("id, user_id, endpoint, p256dh, auth")
      .in("user_id", partnerIds);

    if (fetchError) {
      console.error("Error fetching push subscriptions:", fetchError);
      return NextResponse.json({ error: "Failed to fetch subscriptions" }, { status: 500 });
    }

    if (!subscriptions || subscriptions.length === 0) {
      return NextResponse.json({ sent: 0, expired: 0 });
    }

    const payload = JSON.stringify({
      title,
      body: messageBody,
      jobId,
    });

    let sentCount = 0;
    const expiredSubscriptionIds: string[] = [];

    // Send push notification to each subscription
    for (const sub of subscriptions) {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
          },
          payload
        );
        sentCount++;
      } catch (err: any) {
        const statusCode = err?.statusCode;
        // Delete expired subscriptions (404 Gone, 410 Gone)
        if (statusCode === 404 || statusCode === 410) {
          expiredSubscriptionIds.push(sub.id);
        }
        console.error(`Push notification failed for ${sub.endpoint}:`, err?.message || err);
      }
    }

    // Delete expired subscriptions
    if (expiredSubscriptionIds.length > 0) {
      const { error: deleteError } = await admin
        .from("push_subscriptions")
        .delete()
        .in("id", expiredSubscriptionIds);

      if (deleteError) {
        console.error("Error deleting expired subscriptions:", deleteError);
      }
    }

    return NextResponse.json({
      sent: sentCount,
      expired: expiredSubscriptionIds.length,
    });
  } catch (err: any) {
    console.error("Push send error:", err);
    return NextResponse.json(
      { error: err?.message || "Internal server error" },
      { status: 500 }
    );
  }
}
