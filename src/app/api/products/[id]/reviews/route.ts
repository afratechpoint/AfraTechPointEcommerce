export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { verifyCatalogStaff, verifyUser } from "@/lib/auth-server";
import { storage } from "@/lib/storage";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { getClientIp, logSecurityEvent } from "@/lib/security/audit-log";
import { isSafeHttpUrl } from "@/lib/security/validation";

const submitReviewSchema = z.object({
  rating: z.number().int().min(1, "Please select a rating between 1 and 5.").max(5),
  comment: z
    .string()
    .trim()
    .min(3, "Review must be at least 3 characters long.")
    .max(1000, "Review cannot exceed 1000 characters."),
});

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const product = await storage.getProductById(id);
    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const summary = await storage.getProductReviews(id);
    return NextResponse.json(summary);
  } catch (err: any) {
    console.error("[Product Reviews GET] Error:", err?.message);
    return NextResponse.json({ error: "Failed to load reviews" }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ip = getClientIp(request);

  try {
    const userCaller = await verifyUser(request);
    if (!userCaller?.uid) {
      return NextResponse.json(
        { error: "Please sign in to submit a review." },
        { status: 401 }
      );
    }

    const rl = await checkRateLimit({
      bucket: "product_review_submit",
      identifier: userCaller.uid,
      limit: 10,
      windowMs: 10 * 60 * 1000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many review requests. Please wait a few minutes." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }

    const { id } = await params;
    const product = await storage.getProductById(id);
    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const rawBody = await request.json();
    const parsed = submitReviewSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid review payload." },
        { status: 400 }
      );
    }

    // Derive verified display name & photo strictly from server profile / verified token
    const profile = await storage.getUserProfile(userCaller.uid).catch(() => null);
    const userName =
      String(
        profile?.displayName ||
          userCaller.name ||
          (userCaller.email ? userCaller.email.split("@")[0] : "") ||
          "Customer"
      )
        .trim()
        .slice(0, 80) || "Customer";

    const rawPhoto = String(profile?.photoURL || userCaller.picture || "").trim();
    const userPhoto = rawPhoto && isSafeHttpUrl(rawPhoto) ? rawPhoto : undefined;

    // Server-side Verified Purchase check (cannot be spoofed by browser)
    let verifiedPurchase = false;
    try {
      const userOrders = await storage.getOrders({ userId: userCaller.uid });
      verifiedPurchase = userOrders.some((o: any) => {
        const payStatus = String(o?.paymentStatus || "").toLowerCase();
        const ordStatus = String(o?.orderStatus || o?.status || "").toLowerCase();
        if (payStatus === "cancelled" || payStatus === "failed" || ordStatus === "cancelled") {
          return false;
        }
        return Array.isArray(o?.items) && o.items.some((it: any) => it?.productId === id);
      });
    } catch {
      verifiedPurchase = false;
    }

    const result = await storage.upsertProductReview({
      productId: id,
      userId: userCaller.uid,
      userName,
      userPhoto,
      rating: parsed.data.rating,
      comment: parsed.data.comment,
      verifiedPurchase,
    });

    await logSecurityEvent({
      action: "reviews.upserted",
      severity: "info",
      actorUid: userCaller.uid,
      actorEmail: userCaller.email || null,
      ip,
      targetType: "product",
      targetId: id,
      outcome: "allowed",
      metadata: { rating: parsed.data.rating, verifiedPurchase },
    });

    try {
      revalidatePath(`/shop/${id}`);
      revalidatePath("/shop");
    } catch {}

    return NextResponse.json(result, { status: 200 });
  } catch (err: any) {
    console.error("[Product Reviews POST] Error:", err?.message);
    return NextResponse.json({ error: "Failed to save review" }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ip = getClientIp(request);

  try {
    const userCaller = await verifyUser(request);
    if (!userCaller?.uid) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const reviewId = request.nextUrl.searchParams.get("reviewId")?.trim() || `${id}_${userCaller.uid}`;

    const existing = await storage.getProductReviews(id);
    const targetReview = existing.reviews.find((r) => r.id === reviewId);
    if (!targetReview) {
      return NextResponse.json({ error: "Review not found" }, { status: 404 });
    }

    const isOwner = targetReview.userId === userCaller.uid;
    const staffCaller = !isOwner ? await verifyCatalogStaff(request, { checkRevoked: true }) : null;

    if (!isOwner && !staffCaller) {
      await logSecurityEvent({
        action: "reviews.delete_idor_attempt",
        severity: "high",
        actorUid: userCaller.uid,
        actorEmail: userCaller.email || null,
        ip,
        targetType: "review",
        targetId: reviewId,
        outcome: "denied",
        reason: "User attempted to delete another customer's product review",
      });
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const updated = await storage.deleteProductReview(id, reviewId);

    await logSecurityEvent({
      action: "reviews.deleted",
      severity: staffCaller ? "warn" : "info",
      actorUid: userCaller.uid,
      actorEmail: userCaller.email || null,
      actorRole: staffCaller?.resolvedRole || "customer",
      ip,
      targetType: "review",
      targetId: reviewId,
      outcome: "allowed",
    });

    try {
      revalidatePath(`/shop/${id}`);
      revalidatePath("/shop");
    } catch {}

    return NextResponse.json(updated);
  } catch (err: any) {
    console.error("[Product Reviews DELETE] Error:", err?.message);
    return NextResponse.json({ error: "Failed to delete review" }, { status: 500 });
  }
}
