export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { verifyAdmin } from "@/lib/auth-server";
import { storage } from "@/lib/storage";
import { getClientIp, logSecurityEvent } from "@/lib/security/audit-log";

export type CustomerOrderCategory = "completed" | "active" | "cancelled" | "returned";

function isReturnedOrRefundedOrder(order: any): boolean {
  const payStatus = String(order?.paymentStatus || "").toLowerCase();
  const courierStatus = String(order?.courierStatus || "").toLowerCase();
  return (
    payStatus === "refunded" ||
    courierStatus.includes("return") ||
    courierStatus === "partial_delivered"
  );
}

export function classifyCustomerOrder(order: any): CustomerOrderCategory {
  if (isReturnedOrRefundedOrder(order)) return "returned";
  const payStatus = String(order?.paymentStatus || "pending").toLowerCase();
  const ordStatus = String(order?.orderStatus || order?.status || "pending").toLowerCase();
  if (ordStatus === "cancelled" || payStatus === "cancelled" || payStatus === "failed") {
    return "cancelled";
  }
  if (ordStatus === "delivered" || ordStatus === "completed") {
    return "completed";
  }
  return "active";
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ uid: string }> }
) {
  const ip = getClientIp(request);
  const adminCaller = await verifyAdmin(request, { checkRevoked: true });
  if (!adminCaller) {
    await logSecurityEvent({
      action: "admin.customers.detail",
      severity: "high",
      ip,
      outcome: "denied",
      reason: "Unauthorized attempt to read customer details",
    });
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { uid } = await params;
    const cleanUid = String(uid || "").trim();
    if (!cleanUid || cleanUid.length > 128) {
      return NextResponse.json({ error: "Invalid customer ID" }, { status: 400 });
    }

    // 1. Gather profile from Auth + Firestore / local storage
    const profileDoc = await storage.getUserProfile(cleanUid).catch(() => null);
    let authUser: any = null;
    if (process.env.NEXT_PUBLIC_USE_FIREBASE === "true") {
      try {
        const { adminAuth } = await import("@/lib/firebase/admin");
        authUser = await adminAuth.getUser(cleanUid);
      } catch {
        authUser = null;
      }
    }

    const customerEmail = String(authUser?.email || profileDoc?.email || "")
      .trim()
      .toLowerCase();

    // 2. Gather all orders belonging to this customer (matched by userId or verified email)
    const allOrders = await storage.getOrders({});
    const customerOrders = (allOrders || [])
      .filter((o: any) => {
        if (o?.userId === cleanUid || o?.uid === cleanUid) return true;
        if (
          customerEmail &&
          o?.userEmail &&
          String(o.userEmail).trim().toLowerCase() === customerEmail
        ) {
          return true;
        }
        return false;
      })
      .sort(
        (a: any, b: any) =>
          new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );

    if (!profileDoc && !authUser && customerOrders.length === 0) {
      return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    }

    // Pull fallback phone / address / name from most recent order if missing in profile
    const latestOrderWithPhone = customerOrders.find(
      (o: any) => o?.shippingAddress?.phone || o?.customer?.phone || o?.payment?.senderNumber
    );
    const latestOrderWithAddress = customerOrders.find(
      (o: any) => o?.shippingAddress?.address || o?.shippingAddress?.district || o?.customer?.address
    );

    const customerProfile = {
      uid: cleanUid,
      email: authUser?.email || profileDoc?.email || customerOrders[0]?.userEmail || "",
      emailVerified: Boolean(authUser?.emailVerified),
      displayName:
        profileDoc?.displayName ||
        authUser?.displayName ||
        latestOrderWithAddress?.shippingAddress?.fullName ||
        latestOrderWithAddress?.customer?.name ||
        "Unnamed Customer",
      phone:
        profileDoc?.phone ||
        latestOrderWithPhone?.shippingAddress?.phone ||
        latestOrderWithPhone?.customer?.phone ||
        latestOrderWithPhone?.payment?.senderNumber ||
        "",
      address:
        profileDoc?.address ||
        latestOrderWithAddress?.shippingAddress?.address ||
        latestOrderWithAddress?.customer?.address ||
        "",
      division: profileDoc?.division || latestOrderWithAddress?.shippingAddress?.division || "",
      district: profileDoc?.district || latestOrderWithAddress?.shippingAddress?.district || "",
      upazila: profileDoc?.upazila || latestOrderWithAddress?.shippingAddress?.upazila || "",
      bio: profileDoc?.bio || "",
      photoURL: profileDoc?.photoURL || authUser?.photoURL || "",
      role: authUser?.customClaims?.role || profileDoc?.role || "customer",
      createdAt:
        authUser?.metadata?.creationTime ||
        profileDoc?.createdAt ||
        customerOrders[customerOrders.length - 1]?.createdAt ||
        null,
      lastSignInTime: authUser?.metadata?.lastSignInTime || profileDoc?.lastLogin || null,
      disabled: Boolean(authUser?.disabled),
    };

    // 3. Compute complete order statistics & per-product purchase/cancel/return breakdown
    let completedOrders = 0;
    let activeOrders = 0;
    let cancelledOrders = 0;
    let returnedOrders = 0;
    let refundedOrders = 0;
    let physicalOrders = 0;
    let virtualOrders = 0;
    let totalSpent = 0;
    let confirmedSpent = 0;
    let cancelledAmount = 0;
    let refundedAmount = 0;

    const productSummaryMap = new Map<
      string,
      {
        key: string;
        productId: string;
        name: string;
        variantName: string | null;
        image: string;
        productKind: string;
        totalQty: number;
        deliveredQty: number;
        activeQty: number;
        cancelledQty: number;
        returnedQty: number;
        totalAmount: number;
        lastOrderedAt: string;
      }
    >();

    const enrichedOrders = customerOrders.map((o: any) => {
      const category = classifyCustomerOrder(o);
      const amount = Number(o.totalAmount ?? o.total ?? 0);
      const payStatus = String(o.paymentStatus || "pending").toLowerCase();
      const courierStatus = String(o.courierStatus || "").toLowerCase();
      const isVirtual =
        o.hasPhysical === false ||
        (Array.isArray(o.items) &&
          o.items.length > 0 &&
          o.items.every((it: any) => it?.productKind === "virtual"));

      if (isVirtual) virtualOrders++;
      else physicalOrders++;

      if (payStatus === "refunded") {
        refundedOrders++;
        refundedAmount += amount;
      }

      if (category === "completed") {
        completedOrders++;
        totalSpent += amount;
        confirmedSpent += amount;
      } else if (category === "active") {
        activeOrders++;
        totalSpent += amount;
        if (payStatus === "confirmed") confirmedSpent += amount;
      } else if (category === "cancelled") {
        cancelledOrders++;
        cancelledAmount += amount;
      } else if (category === "returned") {
        returnedOrders++;
      }

      if (Array.isArray(o.items)) {
        for (const it of o.items) {
          const pid = String(it?.productId || it?.id || it?.name || "item");
          const vName = it?.variantName ? String(it.variantName) : null;
          const key = `${pid}::${(vName || "").toLowerCase()}`;
          const qty = Math.max(1, Number(it?.quantity || 1));
          const lineAmt = Number(it?.price || 0) * qty;

          const existing = productSummaryMap.get(key) || {
            key,
            productId: String(it?.productId || it?.id || ""),
            name: String(it?.name || "Product"),
            variantName: vName,
            image: String(it?.image || ""),
            productKind: String(it?.productKind || "physical"),
            totalQty: 0,
            deliveredQty: 0,
            activeQty: 0,
            cancelledQty: 0,
            returnedQty: 0,
            totalAmount: 0,
            lastOrderedAt: o.createdAt || "",
          };

          existing.totalQty += qty;
          if (category === "completed") {
            existing.deliveredQty += qty;
            existing.totalAmount += lineAmt;
          } else if (category === "active") {
            existing.activeQty += qty;
            existing.totalAmount += lineAmt;
          } else if (category === "cancelled") {
            existing.cancelledQty += qty;
          } else if (category === "returned") {
            existing.returnedQty += qty;
          }
          if (!existing.image && it?.image) existing.image = String(it.image);
          if (
            o.createdAt &&
            new Date(o.createdAt).getTime() > new Date(existing.lastOrderedAt || 0).getTime()
          ) {
            existing.lastOrderedAt = o.createdAt;
          }

          productSummaryMap.set(key, existing);
        }
      }

      return {
        id: o.id,
        createdAt: o.createdAt,
        totalAmount: amount,
        subtotal: Number(o.subtotal ?? amount),
        deliveryCharge: Number(o.deliveryCharge ?? 0),
        paymentStatus: o.paymentStatus || "pending",
        orderStatus: o.orderStatus || o.status || "pending",
        category,
        isVirtual,
        isCourierReturned: courierStatus.includes("return") || courierStatus === "partial_delivered",
        isRefunded: payStatus === "refunded",
        cancellationReason: o.cancellationReason || "",
        courier: o.courier || "",
        courierTrackingCode: o.courierTrackingCode || "",
        courierStatus: o.courierStatus || "",
        payment: o.payment || o.paymentDetails || {},
        shippingAddress: o.shippingAddress || {},
        fulfillment: o.fulfillment || null,
        items: Array.isArray(o.items) ? o.items : [],
      };
    });

    const resolvedCount = completedOrders + cancelledOrders + returnedOrders;
    const deliverySuccessRate =
      resolvedCount > 0 ? Math.round((completedOrders / resolvedCount) * 100) : null;

    const orderedProducts = Array.from(productSummaryMap.values()).sort(
      (a, b) => b.totalQty - a.totalQty
    );

    return NextResponse.json({
      customer: customerProfile,
      stats: {
        totalOrders: enrichedOrders.length,
        completedOrders,
        activeOrders,
        cancelledOrders,
        returnedOrders,
        refundedOrders,
        physicalOrders,
        virtualOrders,
        totalSpent,
        confirmedSpent,
        cancelledAmount,
        refundedAmount,
        deliverySuccessRate,
      },
      orderedProducts,
      orders: enrichedOrders,
    });
  } catch (err: any) {
    console.error("[Admin Customer Detail GET] Error:", err?.message);
    return NextResponse.json({ error: "Failed to load customer details" }, { status: 500 });
  }
}
