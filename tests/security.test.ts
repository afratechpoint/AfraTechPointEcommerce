import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";

// Configure isolated non-production security test environment BEFORE loading route modules
process.env.AFRA_SECURITY_TEST_MODE = "1";
process.env.NEXT_PUBLIC_USE_FIREBASE = "false";
process.env.ADMIN_EMAIL = "owner@afratechpoint.shop";
process.env.NEXT_PUBLIC_ADMIN_EMAILS = "owner@afratechpoint.shop";
process.env.OTP_ENCRYPTION_SECRET = "unit-test-32-byte-secret-key-material-2026";
process.env.STEADFAST_WEBHOOK_TOKEN = "steadfast-test-webhook-secret-token-99";
process.env.IMAGEKIT_PRIVATE_KEY = "test_ik_private_key_not_real";

import {
  setTokenVerifierForTesting,
  resolveUserRole,
  type VerifiedCaller,
} from "@/lib/auth-server";
import { storage } from "@/lib/storage";
import { resetMemoryRateLimitsForTesting, checkRateLimit } from "@/lib/security/rate-limit";
import {
  generateSecureOtp,
  hashOtp,
  verifyOtpHash,
  encryptTransientSecret,
  decryptTransientSecret,
} from "@/lib/security/crypto-helpers";
import { detectSafeImageMagicBytes } from "@/lib/security/file-validation";
import { safeJsonLdStringify } from "@/lib/security/validation";
import type { GoogleAuthAdapterUser } from "@/lib/security/google-onboarding";

import { GET as getProfile, POST as postProfile } from "@/app/api/profile/route";
import { GET as getOrders, POST as postOrders } from "@/app/api/orders/route";
import {
  GET as getOrderById,
  PATCH as patchOrderById,
  DELETE as deleteOrderById,
} from "@/app/api/orders/[id]/route";
import { GET as getProducts, POST as postProducts } from "@/app/api/products/route";
import {
  GET as getProductById,
  PUT as putProductById,
  DELETE as deleteProductById,
} from "@/app/api/products/[id]/route";
import { PUT as putSettings } from "@/app/api/settings/route";
import { GET as getAdsTxt } from "@/app/ads.txt/route";
import { GET as getLlmsTxt } from "@/app/llms.txt/route";
import { GET as getLlmsFullTxt } from "@/app/llms-full.txt/route";
import robots from "@/app/robots";
import { isAdSenseAllowedPath } from "@/lib/adsense";
import { buildSocialOgImage, isAllowedOgSourceUrl } from "@/lib/og-image";
import { POST as postUpload } from "@/app/api/upload/route";
import { POST as postSteadfastWebhook } from "@/app/api/webhooks/steadfast/route";
import { GET as getGeoDivision } from "@/app/api/geo/division/[division]/route";
import { POST as postSpellcheck } from "@/app/api/admin/spellcheck/route";
import { POST as postSendVerification } from "@/app/api/auth/send-verification/route";
import { POST as postPushToken } from "@/app/api/push-token/route";
import {
  GET as getNotifications,
  POST as postNotifications,
  DELETE as deleteNotifications,
} from "@/app/api/notifications/route";
import { syncUserToFirestore } from "@/app/actions/auth";
import { dispatchWelcomeEmail } from "@/app/actions/email";

// ── Four Distinct Test Identities (Phase 13) ──────────────────────────────
// Identity A: Unauthenticated visitor (no Authorization header)
const TOKEN_CUSTOMER_B = "test-token-customer-alice";
const TOKEN_CUSTOMER_C = "test-token-customer-bob";
const TOKEN_ADMIN_D = "test-token-admin-owner";
const TOKEN_SHOP_MANAGER = "test-token-shop-manager";
const TOKEN_SUBSTRING_ATTACKER = "test-token-substring-attacker";
const TOKEN_GOOGLE_NEW = "test-token-google-new-user-001";
const TOKEN_GOOGLE_RETURNING = "test-token-google-returning-002";
const TOKEN_GOOGLE_LEGACY = "test-token-google-legacy-003";

const IDENTITIES: Record<string, VerifiedCaller> = {
  [TOKEN_CUSTOMER_B]: {
    uid: "cust_alice_001",
    email: "alice@example.com",
    email_verified: true,
    role: "customer",
  },
  [TOKEN_CUSTOMER_C]: {
    uid: "cust_bob_002",
    email: "bob@example.com",
    email_verified: true,
    role: "customer",
  },
  [TOKEN_ADMIN_D]: {
    uid: "admin_owner_001",
    email: "owner@afratechpoint.shop",
    email_verified: true,
    role: "admin",
  },
  [TOKEN_SHOP_MANAGER]: {
    uid: "staff_shop_001",
    email: "manager@afratechpoint.shop",
    email_verified: true,
    role: "shop_manager",
  },
  // Substring of `owner@afratechpoint.shop` (`techpoint.shop` / `afratechpoint.shop`)
  [TOKEN_SUBSTRING_ATTACKER]: {
    uid: "cust_sub_003",
    email: "afratechpoint.shop",
    email_verified: true,
  },
  [TOKEN_GOOGLE_NEW]: {
    uid: "google_temp_new_001",
    email: "newgoogleuser@gmail.com",
    name: "New Google User",
    email_verified: true,
    firebase: { sign_in_provider: "google.com" },
  },
  [TOKEN_GOOGLE_RETURNING]: {
    uid: "google_returning_002",
    email: "returninguser@gmail.com",
    name: "Returning User",
    email_verified: true,
    firebase: { sign_in_provider: "google.com" },
  },
  [TOKEN_GOOGLE_LEGACY]: {
    uid: "google_legacy_003",
    email: "legacyuser@gmail.com",
    name: "Legacy Google User",
    email_verified: true,
    firebase: { sign_in_provider: "google.com" },
  },
};

function makeJsonRequest(
  url: string,
  method: string,
  body?: unknown,
  token?: string,
  extraHeaders?: Record<string, string>
): NextRequest {
  const headers: Record<string, string> = {
    "x-forwarded-for": "203.0.113.42",
    ...(body !== undefined ? { "content-type": "application/json" } : {}),
    ...(token ? { authorization: `Bearer ${token}` } : {}),
    ...(extraHeaders || {}),
  };
  return new NextRequest(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

let tempDataDir = "";

async function seedIsolatedTestData() {
  resetMemoryRateLimitsForTesting();
  storage.clearMemoryCacheForTesting();

  await fs.writeFile(
    path.join(tempDataDir, "settings.json"),
    JSON.stringify(
      {
        storeName: "Afra Tech Point",
        currencySymbol: "৳",
        deliveryCharge: 120,
        codEnabled: true,
        paymentMethods: [
          { id: "bkash", name: "bKash", accountNumber: "01700000000", enabled: true },
          { id: "nagad", name: "Nagad", accountNumber: "01800000000", enabled: true },
        ],
      },
      null,
      2
    )
  );

  await fs.writeFile(
    path.join(tempDataDir, "products.json"),
    JSON.stringify(
      [
        {
          id: "prod_earbuds",
          name: "HOCO EQ34 Plus",
          regularPrice: 1500,
          salePrice: 1200,
          stock: 5,
          category: "Audio",
          image: "/logo.png",
          productKind: "physical",
          variants: [
            { id: "v_black", name: "Black", regularPrice: 1500, salePrice: 1200, stock: 3 },
            { id: "v_white", name: "White", regularPrice: 1500, salePrice: 1250, stock: 2 },
          ],
        },
        {
          id: "prod_win_key",
          name: "Windows 11 Pro Key",
          regularPrice: 800,
          salePrice: 500,
          stock: 2,
          category: "Software",
          image: "/logo.png",
          productKind: "virtual",
          virtualType: "license",
          virtualConfig: {
            stockMode: "pool",
            licensePool: [
              { id: "k1", key: "WIN11-SECRET-KEY-AAAA1" },
              { id: "k2", key: "WIN11-SECRET-KEY-BBBB2" },
            ],
          },
        },
      ],
      null,
      2
    )
  );

  await fs.writeFile(path.join(tempDataDir, "orders.json"), "[]");
  await fs.writeFile(path.join(tempDataDir, "profiles.json"), "{}");
  await fs.writeFile(path.join(tempDataDir, "media.json"), "[]");
}

describe("Afra Tech Point — End-to-End Security Regression Suite", () => {
  before(async () => {
    tempDataDir = await fs.mkdtemp(path.join(os.tmpdir(), "afra-security-audit-"));
    process.env.AFRA_DATA_DIR = tempDataDir;
    setTokenVerifierForTesting(async (token) => IDENTITIES[token] || null);
  });

  after(async () => {
    setTokenVerifierForTesting(null);
    if (tempDataDir) {
      await fs.rm(tempDataDir, { recursive: true, force: true });
    }
  });

  beforeEach(async () => {
    await seedIsolatedTestData();
  });

  it("1. Rejects unauthenticated access (Identity A) across protected APIs and Server Actions", async () => {
    const ordersGet = await getOrders(makeJsonRequest("http://localhost:3000/api/orders", "GET"));
    assert.equal(ordersGet.status, 401);

    const ordersPost = await postOrders(
      makeJsonRequest("http://localhost:3000/api/orders", "POST", { items: [] })
    );
    assert.equal(ordersPost.status, 401);

    const settingsPut = await putSettings(
      makeJsonRequest("http://localhost:3000/api/settings", "PUT", { storeName: "Hacked" })
    );
    assert.equal(settingsPut.status, 401);

    const spellRes = await postSpellcheck(
      makeJsonRequest("http://localhost:3000/api/admin/spellcheck", "POST", { text: "hello world" })
    );
    assert.equal(spellRes.status, 401);

    const verifyEmailRes = await postSendVerification(
      makeJsonRequest("http://localhost:3000/api/auth/send-verification", "POST", {
        email: "victim@example.com",
      })
    );
    assert.equal(verifyEmailRes.status, 401);

    const syncRes = await syncUserToFirestore("invalid-token", "Attacker");
    assert.equal(syncRes.success, false);

    const emailActionRes = await dispatchWelcomeEmail("victim@example.com", "Victim");
    assert.equal(emailActionRes.success, false);
  });

  it("2. Blocks customer-to-admin privilege escalation via POST /api/profile mass assignment & substring email", async () => {
    // Customer B attempts to inject `role: "admin"` and `isAdmin: true`
    const escalateRes = await postProfile(
      makeJsonRequest(
        "http://localhost:3000/api/profile",
        "POST",
        { data: { displayName: "Alice", role: "admin", isAdmin: true } },
        TOKEN_CUSTOMER_B
      )
    );
    assert.equal(escalateRes.status, 400);

    // Legitimate profile update by Customer B still succeeds cleanly
    const validRes = await postProfile(
      makeJsonRequest(
        "http://localhost:3000/api/profile",
        "POST",
        { data: { displayName: "Alice Rahman", phone: "01711223344", division: "Dhaka" } },
        TOKEN_CUSTOMER_B
      )
    );
    assert.equal(validRes.status, 200);

    const readBack = await getProfile(
      makeJsonRequest("http://localhost:3000/api/profile", "GET", undefined, TOKEN_CUSTOMER_B)
    );
    const profileJson = await readBack.json();
    assert.equal(profileJson.displayName, "Alice Rahman");
    assert.equal("role" in profileJson, false);

    // Substring email check (`afratechpoint.shop` inside `owner@afratechpoint.shop`) must NOT grant admin
    const subRole = await resolveUserRole(IDENTITIES[TOKEN_SUBSTRING_ATTACKER]);
    assert.equal(subRole, "customer");
  });

  it("3. Enforces RBAC: Customer B cannot access admin endpoints while Admin D succeeds", async () => {
    const custAllOrders = await getOrders(
      makeJsonRequest("http://localhost:3000/api/orders?all=true", "GET", undefined, TOKEN_CUSTOMER_B)
    );
    assert.equal(custAllOrders.status, 401);

    const custCreateProd = await postProducts(
      makeJsonRequest(
        "http://localhost:3000/api/products",
        "POST",
        { name: "Fake Item", regularPrice: 10 },
        TOKEN_CUSTOMER_B
      )
    );
    assert.equal(custCreateProd.status, 401);

    const custDeleteProd = await deleteProductById(
      makeJsonRequest("http://localhost:3000/api/products/prod_earbuds", "DELETE", undefined, TOKEN_CUSTOMER_B),
      { params: Promise.resolve({ id: "prod_earbuds" }) }
    );
    assert.equal(custDeleteProd.status, 401);

    const custPushAdmin = await postPushToken(
      makeJsonRequest(
        "http://localhost:3000/api/push-token",
        "POST",
        { uid: "admin", token: "a".repeat(40) },
        TOKEN_CUSTOMER_B
      )
    );
    assert.equal(custPushAdmin.status, 403);

    // Admin D succeeds on settings update & product creation, while shop_manager is blocked from settings & order deletion
    const smSettings = await putSettings(
      makeJsonRequest(
        "http://localhost:3000/api/settings",
        "PUT",
        { storeName: "Shop Manager Override" },
        TOKEN_SHOP_MANAGER
      )
    );
    assert.equal(smSettings.status, 401);

    const smCreateProd = await postProducts(
      makeJsonRequest(
        "http://localhost:3000/api/products",
        "POST",
        { name: "USB-C Hub", regularPrice: 950, stock: 10 },
        TOKEN_SHOP_MANAGER
      )
    );
    assert.equal(smCreateProd.status, 200);

    const smDeleteOrder = await deleteOrderById(
      makeJsonRequest("http://localhost:3000/api/orders/some-id", "DELETE", undefined, TOKEN_SHOP_MANAGER),
      { params: Promise.resolve({ id: "some-id" }) }
    );
    assert.equal(smDeleteOrder.status, 401);

    const adminSettings = await putSettings(
      makeJsonRequest(
        "http://localhost:3000/api/settings",
        "PUT",
        { storeName: "Afra Tech Point Official", deliveryCharge: 130 },
        TOKEN_ADMIN_D
      )
    );
    assert.equal(adminSettings.status, 200);
  });

  it("4. Strips secret licensePool/credentialPool from public product endpoints while preserving Admin access", async () => {
    const pubListRes = await getProducts(makeJsonRequest("http://localhost:3000/api/products", "GET"));
    const pubList = await pubListRes.json();
    const pubWin = pubList.find((p: any) => p.id === "prod_win_key");
    assert.ok(pubWin);
    assert.equal(pubWin.virtualConfig?.licensePool, undefined);
    assert.equal(pubWin.virtualConfig?.poolCount, 2);

    const pubDetailRes = await getProductById(
      makeJsonRequest("http://localhost:3000/api/products/prod_win_key", "GET"),
      { params: Promise.resolve({ id: "prod_win_key" }) }
    );
    const pubDetail = await pubDetailRes.json();
    assert.equal(pubDetail.virtualConfig?.licensePool, undefined);

    const adminDetailRes = await getProductById(
      makeJsonRequest("http://localhost:3000/api/products/prod_win_key", "GET", undefined, TOKEN_ADMIN_D),
      { params: Promise.resolve({ id: "prod_win_key" }) }
    );
    const adminDetail = await adminDetailRes.json();
    assert.equal(adminDetail.virtualConfig?.licensePool?.length, 2);
  });

  it("5. Defeats price, deliveryCharge, userId, and paymentStatus tampering on checkout + enforces BOLA/IDOR", async () => {
    // Customer B attempts to buy 2x White Earbuds (server salePrice=1250 each + 120 delivery = 2620)
    // while sending forged price=1, deliveryCharge=0, paymentStatus='confirmed', userId='cust_bob_002'
    const orderRes = await postOrders(
      makeJsonRequest(
        "http://localhost:3000/api/orders",
        "POST",
        {
          userId: "cust_bob_002",
          items: [
            {
              productId: "prod_earbuds",
              variantName: "White",
              quantity: 2,
              price: 1,
            },
          ],
          shippingAddress: {
            fullName: "Alice Rahman",
            phone: "01711223344",
            address: "Road 5",
            division: "Dhaka",
            district: "Dhaka",
            upazila: "Uttara",
          },
          payment: {
            method: "Cash on Delivery",
          },
          total: 2,
          totalAmount: 2,
          deliveryCharge: 0,
          paymentStatus: "confirmed",
          orderStatus: "delivered",
        },
        TOKEN_CUSTOMER_B
      )
    );

    assert.equal(orderRes.status, 201);
    const created = await orderRes.json();
    assert.equal(created.userId, "cust_alice_001"); // Derived from token, not spoofed body
    assert.equal(created.subtotal, 2500); // 2 * 1250 server variant price
    assert.equal(created.deliveryCharge, 120); // Trusted server delivery charge
    assert.equal(created.totalAmount, 2620);
    assert.equal(created.paymentStatus, "pending_cod"); // Forged 'confirmed' rejected
    assert.equal(created.orderStatus, "pending");

    // Cross-customer IDOR/BOLA: Customer C (Bob) CANNOT view Alice's order or order list
    const bobListAlice = await getOrders(
      makeJsonRequest(
        "http://localhost:3000/api/orders?userId=cust_alice_001",
        "GET",
        undefined,
        TOKEN_CUSTOMER_C
      )
    );
    assert.equal(bobListAlice.status, 403);

    const bobReadAliceOrder = await getOrderById(
      makeJsonRequest(
        `http://localhost:3000/api/orders/${created.id}`,
        "GET",
        undefined,
        TOKEN_CUSTOMER_C
      ),
      { params: Promise.resolve({ id: created.id }) }
    );
    assert.equal(bobReadAliceOrder.status, 403);

    // Owner (Alice) CAN view her own order
    const aliceReadOwn = await getOrderById(
      makeJsonRequest(
        `http://localhost:3000/api/orders/${created.id}`,
        "GET",
        undefined,
        TOKEN_CUSTOMER_B
      ),
      { params: Promise.resolve({ id: created.id }) }
    );
    assert.equal(aliceReadOwn.status, 200);
  });

  it("6. Protects digital license keys before payment confirmation and blocks duplicate TrxID reuse", async () => {
    const createRes = await postOrders(
      makeJsonRequest(
        "http://localhost:3000/api/orders",
        "POST",
        {
          items: [{ productId: "prod_win_key", quantity: 1 }],
          payment: {
            method: "bKash",
            senderNumber: "01711223344",
            transactionId: "BKASH998877",
          },
        },
        TOKEN_CUSTOMER_B
      )
    );
    assert.equal(createRes.status, 201);
    const unpaidOrder = await createRes.json();

    // 1. 201 response MUST NOT leak pre-allocated license key while payment is pending
    assert.equal(unpaidOrder.paymentStatus, "pending");
    assert.equal(unpaidOrder.deliveries, undefined);

    // 2. Customer order list MUST NOT leak pre-allocated license key while payment is pending
    const listRes = await getOrders(
      makeJsonRequest(
        "http://localhost:3000/api/orders?userId=cust_alice_001",
        "GET",
        undefined,
        TOKEN_CUSTOMER_B
      )
    );
    const listJson = await listRes.json();
    assert.equal(listJson[0].deliveries, undefined);

    // 3. Customer C attempts to reuse the exact same TrxID `bkash998877` (case-insensitive) -> 409 Conflict
    const dupTrxRes = await postOrders(
      makeJsonRequest(
        "http://localhost:3000/api/orders",
        "POST",
        {
          items: [{ productId: "prod_win_key", quantity: 1 }],
          payment: {
            method: "bKash",
            senderNumber: "01811223344",
            transactionId: "bkash998877",
          },
        },
        TOKEN_CUSTOMER_C
      )
    );
    assert.equal(dupTrxRes.status, 409);

    // 4. Admin confirms payment -> Customer B can now read the delivered license key
    const confirmRes = await patchOrderById(
      makeJsonRequest(
        `http://localhost:3000/api/orders/${unpaidOrder.id}`,
        "PATCH",
        { paymentStatus: "confirmed" },
        TOKEN_ADMIN_D
      ),
      { params: Promise.resolve({ id: unpaidOrder.id }) }
    );
    assert.equal(confirmRes.status, 200);

    const paidViewRes = await getOrderById(
      makeJsonRequest(
        `http://localhost:3000/api/orders/${unpaidOrder.id}`,
        "GET",
        undefined,
        TOKEN_CUSTOMER_B
      ),
      { params: Promise.resolve({ id: unpaidOrder.id }) }
    );
    const paidOrder = await paidViewRes.json();
    assert.equal(paidOrder.deliveries?.length, 1);
    assert.match(paidOrder.deliveries[0].value, /^WIN11-SECRET-KEY-/);

    // 5. Once refunded, order cannot transition back to confirmed AND deliveries are hidden from customer
    const refundRes = await patchOrderById(
      makeJsonRequest(
        `http://localhost:3000/api/orders/${unpaidOrder.id}`,
        "PATCH",
        { paymentStatus: "refunded" },
        TOKEN_ADMIN_D
      ),
      { params: Promise.resolve({ id: unpaidOrder.id }) }
    );
    assert.equal(refundRes.status, 200);

    const revertPaidAttempt = await patchOrderById(
      makeJsonRequest(
        `http://localhost:3000/api/orders/${unpaidOrder.id}`,
        "PATCH",
        { paymentStatus: "confirmed" },
        TOKEN_ADMIN_D
      ),
      { params: Promise.resolve({ id: unpaidOrder.id }) }
    );
    assert.equal(revertPaidAttempt.status, 400);
  });

  it("7. Prevents overselling and duplicate license key delivery under concurrent race conditions + idempotent cancel restore", async () => {
    // Pool has exactly 2 keys (`WIN11-SECRET-KEY-AAAA1`, `WIN11-SECRET-KEY-BBBB2`).
    // Fire 4 concurrent checkout requests simultaneously via Promise.all!
    const concurrentRequests = [1, 2, 3, 4].map((n) =>
      postOrders(
        makeJsonRequest(
          "http://localhost:3000/api/orders",
          "POST",
          {
            items: [{ productId: "prod_win_key", quantity: 1 }],
            payment: {
              method: "bKash",
              senderNumber: "01711223344",
              transactionId: `RACE_TRX_00${n}`,
            },
          },
          n % 2 === 0 ? TOKEN_CUSTOMER_B : TOKEN_CUSTOMER_C,
          { "x-forwarded-for": `198.51.100.${n}` }
        )
      )
    );

    const responses = await Promise.all(concurrentRequests);
    const statuses = responses.map((r) => r.status).sort();
    assert.deepEqual(statuses, [201, 201, 400, 400]);

    // Verify via Admin that the 2 created orders got 2 STRICTLY DISTINCT keys and remaining stock == 0
    const allOrdersRes = await getOrders(
      makeJsonRequest("http://localhost:3000/api/orders?all=true", "GET", undefined, TOKEN_ADMIN_D)
    );
    const allOrders = await allOrdersRes.json();
    assert.equal(allOrders.length, 2);
    assert.notEqual(allOrders[0].deliveries[0].value, allOrders[1].deliveries[0].value);

    // Cancel the first unpaid order TWICE — stock/key pool must restore EXACTLY ONCE (to 1, not 2!)
    const targetOrderId = allOrders[0].id;
    await patchOrderById(
      makeJsonRequest(
        `http://localhost:3000/api/orders/${targetOrderId}`,
        "PATCH",
        { orderStatus: "cancelled", cancellationReason: "Invalid TrxID" },
        TOKEN_ADMIN_D
      ),
      { params: Promise.resolve({ id: targetOrderId }) }
    );
    await patchOrderById(
      makeJsonRequest(
        `http://localhost:3000/api/orders/${targetOrderId}`,
        "PATCH",
        { orderStatus: "cancelled", cancellationReason: "Duplicate click" },
        TOKEN_ADMIN_D
      ),
      { params: Promise.resolve({ id: targetOrderId }) }
    );

    const prodAfterCancelRes = await getProductById(
      makeJsonRequest("http://localhost:3000/api/products/prod_win_key", "GET", undefined, TOKEN_ADMIN_D),
      { params: Promise.resolve({ id: "prod_win_key" }) }
    );
    const prodAfterCancel = await prodAfterCancelRes.json();
    assert.equal(prodAfterCancel.virtualConfig.licensePool.length, 1);
  });

  it("8. Blocks SVG/HTML MIME-spoofed uploads while allowing valid raster image magic bytes", async () => {
    const svgSpoof = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>');
    assert.equal(detectSafeImageMagicBytes(svgSpoof), null);

    const pngHeader = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    assert.deepEqual(detectSafeImageMagicBytes(pngHeader), {
      mimeType: "image/png",
      extension: ".png",
    });

    // End-to-end POST /api/upload with SVG disguised as image/png
    const form = new FormData();
    form.append("files", new Blob([svgSpoof], { type: "image/png" }), "avatar.png");
    const uploadReq = new NextRequest("http://localhost:3000/api/upload", {
      method: "POST",
      headers: { authorization: `Bearer ${TOKEN_ADMIN_D}` },
      body: form,
    });
    const uploadRes = await postUpload(uploadReq);
    assert.equal(uploadRes.status, 400);
    const uploadJson = await uploadRes.json();
    assert.equal(uploadJson.success, false);
  });

  it("9. Enforces Steadfast webhook Bearer authentication & replay idempotency", async () => {
    // Create and ship an order first
    const createRes = await postOrders(
      makeJsonRequest(
        "http://localhost:3000/api/orders",
        "POST",
        {
          items: [{ productId: "prod_earbuds", variantName: "Black", quantity: 1 }],
          shippingAddress: {
            fullName: "Alice",
            phone: "01711223344",
            division: "Dhaka",
            district: "Dhaka",
            upazila: "Dhanmondi",
          },
          payment: { method: "Cash on Delivery" },
        },
        TOKEN_CUSTOMER_B
      )
    );
    const order = await createRes.json();
    await storage.updateOrder(order.id, { courierConsignmentId: 55443322 });

    // Forged / missing webhook token -> 401
    const badHook = await postSteadfastWebhook(
      makeJsonRequest(
        "http://localhost:3000/api/webhooks/steadfast",
        "POST",
        { notification_type: "delivery_status", consignment_id: 55443322, status: "delivered" },
        "wrong-secret-token"
      )
    );
    assert.equal(badHook.status, 401);

    // Authentic webhook token -> 200 & updates order to delivered
    const validHook = await postSteadfastWebhook(
      makeJsonRequest(
        "http://localhost:3000/api/webhooks/steadfast",
        "POST",
        { notification_type: "delivery_status", consignment_id: 55443322, status: "delivered" },
        process.env.STEADFAST_WEBHOOK_TOKEN
      )
    );
    assert.equal(validHook.status, 200);

    // Replayed identical webhook -> 200 idempotent no-op
    const replayHook = await postSteadfastWebhook(
      makeJsonRequest(
        "http://localhost:3000/api/webhooks/steadfast",
        "POST",
        { notification_type: "delivery_status", consignment_id: 55443322, status: "delivered" },
        process.env.STEADFAST_WEBHOOK_TOKEN
      )
    );
    const replayJson = await replayHook.json();
    assert.match(replayJson.message, /Duplicate event ignored/i);
  });

  it("10. Blocks XSS URIs, JSON-LD script breakout, geo path traversal, and verifies OTP crypto & rate limiting", async () => {
    // 1. `javascript:` URI in checkout targetUrl -> 400
    const xssOrderRes = await postOrders(
      makeJsonRequest(
        "http://localhost:3000/api/orders",
        "POST",
        {
          items: [{ productId: "prod_win_key", quantity: 1 }],
          payment: {
            method: "bKash",
            senderNumber: "01711223344",
            transactionId: "XSS_TEST_TRX1",
          },
          fulfillment: {
            targetUrl: "javascript:alert(document.domain)",
          },
        },
        TOKEN_CUSTOMER_B
      )
    );
    assert.equal(xssOrderRes.status, 400);

    // 2. `javascript:` URI in Admin Settings navLinks -> 400
    const xssSettingsRes = await putSettings(
      makeJsonRequest(
        "http://localhost:3000/api/settings",
        "PUT",
        {
          navLinks: [{ id: "1", label: "Evil", href: "javascript:alert(1)" }],
        },
        TOKEN_ADMIN_D
      )
    );
    assert.equal(xssSettingsRes.status, 400);

    // 3. JSON-LD `</script>` breakout protection
    const serialized = safeJsonLdStringify({ name: "</script><script>alert(1)</script>" });
    assert.equal(serialized.includes("</script>"), false);
    assert.equal(serialized.includes("\\u003c/script\\u003e"), true);

    // 4. Geo path traversal blocked
    const traversalRes = await getGeoDivision(
      new Request("http://localhost:3000/api/geo/division/..%2fadmin"),
      { params: Promise.resolve({ division: "../admin" }) }
    );
    assert.equal(traversalRes.status, 400);

    // 5. OTP CSPRNG + HMAC-SHA256 + AES-256-GCM encryption & tamper resistance
    const otp = generateSecureOtp();
    assert.match(otp, /^\d{6}$/);
    const { hash, salt } = hashOtp(otp);
    assert.equal(verifyOtpHash(otp, hash, salt), true);
    assert.equal(verifyOtpHash("000000", hash, salt), false || otp === "000000");

    const encrypted = encryptTransientSecret("MyS3cretP@ss!");
    assert.equal(encrypted.includes("MyS3cretP@ss!"), false);
    assert.equal(decryptTransientSecret(encrypted), "MyS3cretP@ss!");
    assert.throws(() => decryptTransientSecret(`${encrypted}tampered`));

    // 6. Rate limiter enforces sliding/fixed window ceiling
    const r1 = await checkRateLimit({ bucket: "unit_rl", identifier: "ip1", limit: 2, windowMs: 60000 });
    const r2 = await checkRateLimit({ bucket: "unit_rl", identifier: "ip1", limit: 2, windowMs: 60000 });
    const r3 = await checkRateLimit({ bucket: "unit_rl", identifier: "ip1", limit: 2, windowMs: 60000 });
    assert.equal(r1.allowed, true);
    assert.equal(r2.allowed, true);
    assert.equal(r3.allowed, false);
  });

  it("11. Enforces notification BOLA/IDOR protections and validates firestore.rules invariants", async () => {
    // Customer B cannot read Customer C's or Admin's notifications
    const readAdminNotifs = await getNotifications(
      makeJsonRequest(
        "http://localhost:3000/api/notifications?recipient=admin&limit=5000",
        "GET",
        undefined,
        TOKEN_CUSTOMER_B
      )
    );
    assert.equal(readAdminNotifs.status, 401);

    const readBobNotifs = await getNotifications(
      makeJsonRequest(
        "http://localhost:3000/api/notifications?recipient=cust_bob_002",
        "GET",
        undefined,
        TOKEN_CUSTOMER_B
      )
    );
    assert.equal(readBobNotifs.status, 403);

    const clearAdminNotifs = await deleteNotifications(
      makeJsonRequest(
        "http://localhost:3000/api/notifications?all=true&recipient=admin",
        "DELETE",
        undefined,
        TOKEN_CUSTOMER_B
      )
    );
    assert.equal(clearAdminNotifs.status, 403);

    const markUnknownNotif = await postNotifications(
      makeJsonRequest(
        "http://localhost:3000/api/notifications",
        "POST",
        { id: "non_existent_notif_999" },
        TOKEN_CUSTOMER_B
      )
    );
    assert.equal(markUnknownNotif.status, 404);

    // Structural verification of `firestore.rules` least-privilege invariants
    const rulesText = await fs.readFile(path.join(process.cwd(), "firestore.rules"), "utf8");
    assert.match(rulesText, /rules_version\s*=\s*'2'/);
    assert.equal(/allow\s+read,\s*write:\s*if\s*true/i.test(rulesText), false);
    assert.match(rulesText, /match\s+\/products\/\{productId\}[\s\S]*?allow\s+read:\s*if\s+isCatalogStaff\(\)/);
    assert.match(rulesText, /match\s+\/otps\/\{email\}[\s\S]*?allow\s+read,\s*write:\s*if\s+false/);
    assert.match(rulesText, /match\s+\/used_transactions\/\{trxId\}[\s\S]*?allow\s+read,\s*write:\s*if\s+false/);
    assert.match(rulesText, /match\s+\/security_audit_logs\/\{logId\}[\s\S]*?allow\s+read,\s*write:\s*if\s+false/);
    assert.match(rulesText, /match\s+\/\{document=\*\*\}[\s\S]*?allow\s+read,\s*write:\s*if\s+false/);
  });

  it("12. Preserves virtual product custom fields (e.g. Facebook URL) on orders and verifies dual PWA manifests", async () => {
    const { extractOrderCustomFields, toSafeExternalUrl } = await import("@/lib/order-custom-fields");
    const { GET: getShopManifest } = await import("@/app/api/manifest/shop/route");
    const { GET: getAdminManifest } = await import("@/app/api/manifest/admin/route");

    // 1. Create a virtual social product with a Facebook URL custom field
    const createSocial = await postProducts(
      makeJsonRequest(
        "http://localhost:3000/api/products",
        "POST",
        {
          name: "Facebook Page Followers 1K",
          regularPrice: 350,
          category: "Social",
          productKind: "virtual",
          virtualType: "social",
          virtualConfig: {
            stockMode: "unlimited",
            customFields: [
              { id: "cf_fb_1", label: "Facebook URL", placeholder: "https://facebook.com/yourpage" },
            ],
          },
        },
        TOKEN_ADMIN_D
      )
    );
    assert.equal(createSocial.status, 200);
    const socialProd = await createSocial.json();

    // 2. Customer B places an order supplying customFieldAnswers (item-level + fulfillment-level)
    const orderRes = await postOrders(
      makeJsonRequest(
        "http://localhost:3000/api/orders",
        "POST",
        {
          items: [
            {
              productId: socialProd.id,
              quantity: 1,
              customFieldAnswers: [
                { label: "Facebook URL", value: "https://facebook.com/afratechpoint" },
              ],
            },
          ],
          payment: {
            method: "bKash",
            senderNumber: "01799998888",
            transactionId: "TXNFBURL2026",
          },
          fulfillment: {
            customFields: [
              {
                product: "Facebook Page Followers 1K",
                label: "Facebook URL",
                value: "https://facebook.com/afratechpoint",
              },
            ],
          },
        },
        TOKEN_CUSTOMER_B
      )
    );
    assert.equal(orderRes.status, 201);
    const created = await orderRes.json();

    // 3. Verify Admin GET /api/orders/[id] returns both item-level & fulfillment-level custom fields
    const adminGet = await getOrderById(
      makeJsonRequest(
        `http://localhost:3000/api/orders/${created.id}`,
        "GET",
        undefined,
        TOKEN_ADMIN_D
      ),
      { params: Promise.resolve({ id: created.id }) }
    );
    assert.equal(adminGet.status, 200);
    const adminOrder = await adminGet.json();
    assert.equal(adminOrder.items[0].customFieldAnswers?.[0]?.label, "Facebook URL");
    assert.equal(
      adminOrder.items[0].customFieldAnswers?.[0]?.value,
      "https://facebook.com/afratechpoint"
    );
    assert.equal(adminOrder.fulfillment?.customFields?.[0]?.label, "Facebook URL");
    assert.equal(
      adminOrder.fulfillment?.customFields?.[0]?.value,
      "https://facebook.com/afratechpoint"
    );

    const extracted = extractOrderCustomFields(adminOrder);
    assert.equal(extracted.hasAny, true);
    assert.equal(extracted.customFields.length, 1); // deduplicated cleanly
    assert.equal(toSafeExternalUrl("https://facebook.com/afratechpoint"), "https://facebook.com/afratechpoint");
    assert.equal(toSafeExternalUrl("facebook.com/afratechpoint"), "https://facebook.com/afratechpoint");
    assert.equal(toSafeExternalUrl("javascript:alert(1)"), null);
    assert.equal(toSafeExternalUrl("data:text/html,<script>alert(1)</script>"), null);

    // 4. Verify dual PWA manifests are completely separate and valid
    const shopMf = await (await getShopManifest()).json();
    const adminMf = await (await getAdminManifest()).json();
    assert.notEqual(shopMf.id, adminMf.id);
    assert.equal(shopMf.scope, "/");
    assert.equal(adminMf.scope, "/admin");
    assert.ok(adminMf.start_url.startsWith(adminMf.scope));
    assert.equal(shopMf.display, "standalone");
    assert.equal(adminMf.display, "standalone");
  });

  it("13. Enforces authenticated product reviews, real aggregate rating sync, Verified Purchase & delete IDOR protection", async () => {
    const {
      GET: getReviews,
      POST: postReview,
      DELETE: deleteReview,
    } = await import("@/app/api/products/[id]/reviews/route");

    // 1. Create a fresh product — initial rating must be 0 with 0 reviews (no demo 4.9!)
    const prodRes = await postProducts(
      makeJsonRequest(
        "http://localhost:3000/api/products",
        "POST",
        {
          name: "Real Review Test Earbuds",
          regularPrice: 1500,
          stock: 10,
          category: "Audio",
          productKind: "physical",
        },
        TOKEN_ADMIN_D
      )
    );
    assert.equal(prodRes.status, 200);
    const prod = await prodRes.json();

    const initialProdGet = await getProductById(
      makeJsonRequest(`http://localhost:3000/api/products/${prod.id}`, "GET"),
      { params: Promise.resolve({ id: prod.id }) }
    );
    assert.equal(initialProdGet.status, 200);
    const initialProdData = await initialProdGet.json();
    assert.equal(initialProdData.rating, 0);
    assert.equal(initialProdData.reviewCount, 0);

    // 2. Unauthenticated visitor cannot submit a review
    const anonPost = await postReview(
      makeJsonRequest(
        `http://localhost:3000/api/products/${prod.id}/reviews`,
        "POST",
        { rating: 5, comment: "Unauthorized spam review" }
      ),
      { params: Promise.resolve({ id: prod.id }) }
    );
    assert.equal(anonPost.status, 401);

    // 3. Customer B places an order for this product, then submits a 5-star review -> verifiedPurchase = true
    const buyRes = await postOrders(
      makeJsonRequest(
        "http://localhost:3000/api/orders",
        "POST",
        {
          items: [{ productId: prod.id, quantity: 1 }],
          shippingAddress: { fullName: "Alice", phone: "01711112222", address: "Dhaka" },
          payment: { method: "Cash on Delivery" },
        },
        TOKEN_CUSTOMER_B
      )
    );
    assert.equal(buyRes.status, 201);

    const revB = await postReview(
      makeJsonRequest(
        `http://localhost:3000/api/products/${prod.id}/reviews`,
        "POST",
        { rating: 5, comment: "Amazing sound quality and fast delivery!" },
        TOKEN_CUSTOMER_B
      ),
      { params: Promise.resolve({ id: prod.id }) }
    );
    assert.equal(revB.status, 200);
    const revBData = await revB.json();
    assert.equal(revBData.review.verifiedPurchase, true);
    assert.equal(revBData.averageRating, 5);
    assert.equal(revBData.reviewCount, 1);

    // 4. Customer C (did not buy) submits a 3-star review -> verifiedPurchase = false, average = 4.0
    const revC = await postReview(
      makeJsonRequest(
        `http://localhost:3000/api/products/${prod.id}/reviews`,
        "POST",
        { rating: 3, comment: "Decent build, average bass." },
        TOKEN_CUSTOMER_C
      ),
      { params: Promise.resolve({ id: prod.id }) }
    );
    assert.equal(revC.status, 200);
    const revCData = await revC.json();
    assert.equal(revCData.review.verifiedPurchase, false);
    assert.equal(revCData.averageRating, 4);
    assert.equal(revCData.reviewCount, 2);

    // 5. Public GET /api/products/[id] and GET /api/products/[id]/reviews both reflect real 4.0 / 2
    const publicGet = await getReviews(
      makeJsonRequest(`http://localhost:3000/api/products/${prod.id}/reviews`, "GET"),
      { params: Promise.resolve({ id: prod.id }) }
    );
    assert.equal(publicGet.status, 200);
    const publicSummary = await publicGet.json();
    assert.equal(publicSummary.averageRating, 4);
    assert.equal(publicSummary.reviewCount, 2);

    // 6. IDOR check: Customer C cannot delete Customer B's review
    const idorDel = await deleteReview(
      makeJsonRequest(
        `http://localhost:3000/api/products/${prod.id}/reviews?reviewId=${encodeURIComponent(revBData.review.id)}`,
        "DELETE",
        undefined,
        TOKEN_CUSTOMER_C
      ),
      { params: Promise.resolve({ id: prod.id }) }
    );
    assert.equal(idorDel.status, 403);

    // 7. Customer B deletes own review -> average updates cleanly to 3.0 / 1
    const ownDel = await deleteReview(
      makeJsonRequest(
        `http://localhost:3000/api/products/${prod.id}/reviews?reviewId=${encodeURIComponent(revBData.review.id)}`,
        "DELETE",
        undefined,
        TOKEN_CUSTOMER_B
      ),
      { params: Promise.resolve({ id: prod.id }) }
    );
    assert.equal(ownDel.status, 200);
    const afterDel = await ownDel.json();
    assert.equal(afterDel.averageRating, 3);
    assert.equal(afterDel.reviewCount, 1);
  });

  it("14. Restricts Admin Customer Details API to admins and accurately aggregates ordered, cancelled, and returned items", async () => {
    const { GET: getCustomerDetail } = await import("@/app/api/admin/customers/[uid]/route");

    // 1. Seed a product + 3 distinct orders for Customer B (1 delivered, 1 cancelled, 1 refunded/returned)
    const prodRes = await postProducts(
      makeJsonRequest(
        "http://localhost:3000/api/products",
        "POST",
        {
          name: "Customer History Watch",
          regularPrice: 2000,
          stock: 10,
          category: "Watches",
          productKind: "physical",
        },
        TOKEN_ADMIN_D
      )
    );
    assert.equal(prodRes.status, 200);
    const prod = await prodRes.json();

    const makeOrder = async (trxId: string) => {
      const r = await postOrders(
        makeJsonRequest(
          "http://localhost:3000/api/orders",
          "POST",
          {
            items: [{ productId: prod.id, quantity: 1 }],
            shippingAddress: { fullName: "Alice", phone: "01711112222", address: "Dhaka" },
            payment: { method: "bKash", senderNumber: "01711112222", transactionId: trxId },
          },
          TOKEN_CUSTOMER_B
        )
      );
      assert.equal(r.status, 201);
      return await r.json();
    };

    const ordDelivered = await makeOrder("TXNCUSTDET1");
    const ordCancelled = await makeOrder("TXNCUSTDET2");
    const ordReturned = await makeOrder("TXNCUSTDET3");

    await patchOrderById(
      makeJsonRequest(
        `http://localhost:3000/api/orders/${ordDelivered.id}`,
        "PATCH",
        { paymentStatus: "confirmed", orderStatus: "delivered" },
        TOKEN_ADMIN_D
      ),
      { params: Promise.resolve({ id: ordDelivered.id }) }
    );
    await patchOrderById(
      makeJsonRequest(
        `http://localhost:3000/api/orders/${ordCancelled.id}`,
        "PATCH",
        { orderStatus: "cancelled", cancellationReason: "Changed mind" },
        TOKEN_ADMIN_D
      ),
      { params: Promise.resolve({ id: ordCancelled.id }) }
    );
    await patchOrderById(
      makeJsonRequest(
        `http://localhost:3000/api/orders/${ordReturned.id}`,
        "PATCH",
        { paymentStatus: "refunded", courierStatus: "returned" },
        TOKEN_ADMIN_D
      ),
      { params: Promise.resolve({ id: ordReturned.id }) }
    );

    // 2. Unauthenticated & non-admin callers are denied
    const anonRes = await getCustomerDetail(
      makeJsonRequest("http://localhost:3000/api/admin/customers/cust_alice_001", "GET"),
      { params: Promise.resolve({ uid: "cust_alice_001" }) }
    );
    assert.equal(anonRes.status, 401);

    const custRes = await getCustomerDetail(
      makeJsonRequest(
        "http://localhost:3000/api/admin/customers/cust_alice_001",
        "GET",
        undefined,
        TOKEN_CUSTOMER_B
      ),
      { params: Promise.resolve({ uid: "cust_alice_001" }) }
    );
    assert.equal(custRes.status, 401);

    // 3. Admin receives complete aggregated order stats & product breakdown
    const adminRes = await getCustomerDetail(
      makeJsonRequest(
        "http://localhost:3000/api/admin/customers/cust_alice_001",
        "GET",
        undefined,
        TOKEN_ADMIN_D
      ),
      { params: Promise.resolve({ uid: "cust_alice_001" }) }
    );
    assert.equal(adminRes.status, 200);
    const detail = await adminRes.json();
    assert.equal(detail.customer.uid, "cust_alice_001");
    assert.equal(detail.stats.totalOrders, 3);
    assert.equal(detail.stats.completedOrders, 1);
    assert.equal(detail.stats.cancelledOrders, 1);
    assert.equal(detail.stats.returnedOrders, 1);
    assert.equal(detail.orderedProducts.length, 1);
    assert.equal(detail.orderedProducts[0].totalQty, 3);
    assert.equal(detail.orderedProducts[0].deliveredQty, 1);
    assert.equal(detail.orderedProducts[0].cancelledQty, 1);
    assert.equal(detail.orderedProducts[0].returnedQty, 1);
  });

  it("15. Enforces mandatory Gmail OTP + Password setup before opening new Google accounts, while letting returning password-enabled Google users sign in", async () => {
    const { POST: postGoogleInitiate } = await import("@/app/api/auth/google/initiate/route");
    const { POST: postGoogleResend } = await import("@/app/api/auth/google/resend/route");
    const { POST: postGoogleVerifyOtp } = await import("@/app/api/auth/google/verify-otp/route");
    const { POST: postGoogleComplete } = await import("@/app/api/auth/google/complete/route");
    const {
      setGoogleOnboardingTestHooks,
      resetGoogleOnboardingTestState,
    } = await import("@/lib/security/google-onboarding");

    const usersByUid = new Map<string, GoogleAuthAdapterUser & { password?: string }>();
    const existingProfiles = new Set<string>();
    const syncedProfiles: Array<{ uid: string; email: string }> = [];
    const sentEmails: Array<{ to: string; otp: string }> = [];
    let createdCounter = 1;

    // Seed 3 initial Firebase Auth states:
    // 1. Brand-new Google popup user (no password, no Firestore profile)
    usersByUid.set("google_temp_new_001", {
      uid: "google_temp_new_001",
      email: "newgoogleuser@gmail.com",
      displayName: "New Google User",
      providerData: [{ providerId: "google.com" }],
    });
    // 2. Returning user who ALREADY configured a password
    usersByUid.set("google_returning_002", {
      uid: "google_returning_002",
      email: "returninguser@gmail.com",
      displayName: "Returning User",
      providerData: [{ providerId: "google.com" }, { providerId: "password" }],
    });
    existingProfiles.add("google_returning_002");
    // 3. Legacy Google-only user who ALREADY has a Firestore profile / orders but no password yet
    usersByUid.set("google_legacy_003", {
      uid: "google_legacy_003",
      email: "legacyuser@gmail.com",
      displayName: "Legacy Google User",
      providerData: [{ providerId: "google.com" }],
    });
    existingProfiles.add("google_legacy_003");

    setGoogleOnboardingTestHooks({
      getUserByUid: async (uid) => usersByUid.get(uid) || null,
      getUserByEmail: async (email) =>
        Array.from(usersByUid.values()).find((u) => (u.email || "").toLowerCase() === email.toLowerCase()) || null,
      deleteUser: async (uid) => {
        usersByUid.delete(uid);
      },
      createUser: async (input) => {
        const uid = `created_uid_${createdCounter++}`;
        const rec = {
          uid,
          email: input.email,
          displayName: input.displayName,
          photoURL: input.photoURL,
          password: input.password,
          providerData: [{ providerId: "password" }],
        };
        usersByUid.set(uid, rec);
        return rec;
      },
      updateUser: async (uid, input) => {
        const current = usersByUid.get(uid);
        if (!current) throw new Error("not found");
        const next = {
          ...current,
          password: input.password,
          displayName: input.displayName || current.displayName,
          providerData: [...current.providerData, { providerId: "password" }],
        };
        usersByUid.set(uid, next);
        return next;
      },
      createCustomToken: async (uid) => `custom-token-for-${uid}`,
      hasExistingFirestoreProfile: async (uid) => existingProfiles.has(uid),
      syncProfile: async (uid, email) => {
        syncedProfiles.push({ uid, email });
        existingProfiles.add(uid);
      },
      sendOtpEmail: async ({ to, otp }) => {
        sentEmails.push({ to, otp });
        return { success: true };
      },
    });

    try {
      // A. Returning user who already has a password -> ready immediately, NO OTP required
      const returningRes = await postGoogleInitiate(
        makeJsonRequest("http://localhost:3000/api/auth/google/initiate", "POST", {
          idToken: TOKEN_GOOGLE_RETURNING,
        })
      );
      assert.equal(returningRes.status, 200);
      const returningData = await returningRes.json();
      assert.equal(returningData.status, "ready");
      assert.equal(sentEmails.length, 0);

      // B. Brand-new Google user -> premature Auth user MUST be deleted, OTP sent, NO account created yet!
      const newInitRes = await postGoogleInitiate(
        makeJsonRequest("http://localhost:3000/api/auth/google/initiate", "POST", {
          idToken: TOKEN_GOOGLE_NEW,
        })
      );
      assert.equal(newInitRes.status, 200);
      const newInitData = await newInitRes.json();
      assert.equal(newInitData.status, "otp_required");
      assert.equal(newInitData.email, "newgoogleuser@gmail.com");
      assert.ok(newInitData.resendToken);
      assert.equal(usersByUid.has("google_temp_new_001"), false, "Premature Firebase user must be deleted");
      assert.equal(sentEmails.length, 1);
      const issuedOtp = sentEmails[0].otp;
      assert.match(issuedOtp, /^\d{6}$/);

      // C. Forged resendToken is rejected on /resend and /verify-otp
      const badResendRes = await postGoogleResend(
        makeJsonRequest("http://localhost:3000/api/auth/google/resend", "POST", {
          email: "newgoogleuser@gmail.com",
          resendToken: "a".repeat(64),
        })
      );
      assert.equal(badResendRes.status, 403);

      // D. Wrong OTP is rejected and does NOT issue setupToken
      const wrongOtpRes = await postGoogleVerifyOtp(
        makeJsonRequest("http://localhost:3000/api/auth/google/verify-otp", "POST", {
          email: "newgoogleuser@gmail.com",
          otp: issuedOtp === "000000" ? "111111" : "000000",
          resendToken: newInitData.resendToken,
        })
      );
      assert.equal(wrongOtpRes.status, 400);

      // E. Correct OTP verifies Gmail and issues setupToken, STILL without creating the account!
      const verifyOtpRes = await postGoogleVerifyOtp(
        makeJsonRequest("http://localhost:3000/api/auth/google/verify-otp", "POST", {
          email: "newgoogleuser@gmail.com",
          otp: issuedOtp,
          resendToken: newInitData.resendToken,
        })
      );
      assert.equal(verifyOtpRes.status, 200);
      const verifyOtpData = await verifyOtpRes.json();
      assert.equal(verifyOtpData.success, true);
      assert.ok(verifyOtpData.setupToken);
      // Confirm NO user exists for newgoogleuser@gmail.com yet until password is set!
      assert.equal(
        Array.from(usersByUid.values()).some((u) => u.email === "newgoogleuser@gmail.com"),
        false,
        "Account must NOT exist before password setup completes"
      );

      // F. OTP replay is rejected
      const replayOtpRes = await postGoogleVerifyOtp(
        makeJsonRequest("http://localhost:3000/api/auth/google/verify-otp", "POST", {
          email: "newgoogleuser@gmail.com",
          otp: issuedOtp,
          resendToken: newInitData.resendToken,
        })
      );
      assert.equal(replayOtpRes.status, 400);

      // G. Weak password / mismatched confirmPassword / forged setupToken are rejected on /complete
      const weakPwRes = await postGoogleComplete(
        makeJsonRequest("http://localhost:3000/api/auth/google/complete", "POST", {
          email: "newgoogleuser@gmail.com",
          setupToken: verifyOtpData.setupToken,
          password: "123",
          confirmPassword: "123",
        })
      );
      assert.equal(weakPwRes.status, 400);

      const badTokenComplete = await postGoogleComplete(
        makeJsonRequest("http://localhost:3000/api/auth/google/complete", "POST", {
          email: "newgoogleuser@gmail.com",
          setupToken: "b".repeat(64),
          password: "StrongPassword123!",
          confirmPassword: "StrongPassword123!",
        })
      );
      assert.equal(badTokenComplete.status, 403);

      // H. Valid password setup creates the account, syncs profile, and returns customToken
      const completeRes = await postGoogleComplete(
        makeJsonRequest("http://localhost:3000/api/auth/google/complete", "POST", {
          email: "newgoogleuser@gmail.com",
          setupToken: verifyOtpData.setupToken,
          password: "StrongPassword123!",
          confirmPassword: "StrongPassword123!",
        })
      );
      assert.equal(completeRes.status, 200);
      const completeData = await completeRes.json();
      assert.equal(completeData.success, true);
      assert.match(completeData.customToken, /^custom-token-for-created_uid_/);

      const createdRecord = Array.from(usersByUid.values()).find(
        (u) => u.email === "newgoogleuser@gmail.com"
      );
      assert.ok(createdRecord);
      assert.equal(createdRecord?.password, "StrongPassword123!");
      assert.equal(
        createdRecord?.providerData.some((p) => p.providerId === "password"),
        true
      );

      // I. Replaying setupToken fails
      const replayComplete = await postGoogleComplete(
        makeJsonRequest("http://localhost:3000/api/auth/google/complete", "POST", {
          email: "newgoogleuser@gmail.com",
          setupToken: verifyOtpData.setupToken,
          password: "AnotherPassword123!",
          confirmPassword: "AnotherPassword123!",
        })
      );
      assert.equal(replayComplete.status, 400);

      // J. Legacy Google-only user (already in Firestore): NOT deleted on initiate,
      // still required to verify Gmail OTP + set password, and keeps their original UID!
      const legacyInitRes = await postGoogleInitiate(
        makeJsonRequest("http://localhost:3000/api/auth/google/initiate", "POST", {
          idToken: TOKEN_GOOGLE_LEGACY,
        })
      );
      assert.equal(legacyInitRes.status, 200);
      const legacyInitData = await legacyInitRes.json();
      assert.equal(legacyInitData.status, "otp_required");
      assert.equal(usersByUid.has("google_legacy_003"), true, "Legacy user UID must be preserved");
      const legacyOtp = sentEmails[sentEmails.length - 1].otp;

      const legacyVerifyRes = await postGoogleVerifyOtp(
        makeJsonRequest("http://localhost:3000/api/auth/google/verify-otp", "POST", {
          email: "legacyuser@gmail.com",
          otp: legacyOtp,
          resendToken: legacyInitData.resendToken,
        })
      );
      assert.equal(legacyVerifyRes.status, 200);
      const legacyVerifyData = await legacyVerifyRes.json();

      const legacyCompleteRes = await postGoogleComplete(
        makeJsonRequest("http://localhost:3000/api/auth/google/complete", "POST", {
          email: "legacyuser@gmail.com",
          setupToken: legacyVerifyData.setupToken,
          password: "LegacyNewPassword!99",
          confirmPassword: "LegacyNewPassword!99",
        })
      );
      assert.equal(legacyCompleteRes.status, 200);
      const legacyCompleteData = await legacyCompleteRes.json();
      assert.equal(legacyCompleteData.customToken, "custom-token-for-google_legacy_003");
      assert.equal(
        usersByUid.get("google_legacy_003")?.providerData.some((p) => p.providerId === "password"),
        true
      );
    } finally {
      resetGoogleOnboardingTestState();
      setGoogleOnboardingTestHooks(null);
    }
  });

  it("16. Renders all redesigned brand email templates cleanly with valid public HTTPS logo URLs and no broken empty shipping fields", async () => {
    const { render } = await import("@react-email/render");
    const templates = await import("@/emails/renderers/index");

    const sampleItems = [{ name: "Facebook Page Boost", price: 300, quantity: 1 }];
    const rendered: Array<{ name: string; html: string }> = [
      {
        name: "OtpEmail(login)",
        html: await render(
          templates.OtpEmail({ customerName: "Afra Tech", otp: "386249", actionType: "login" })
        ),
      },
      {
        name: "OtpEmail(google_setup)",
        html: await render(
          templates.OtpEmail({ customerName: "Afra Tech", otp: "914720", actionType: "google_setup" })
        ),
      },
      {
        name: "NewOrderAdminNotification(virtual)",
        html: await render(
          templates.NewOrderAdminNotification({
            orderId: "0xc6ixze99",
            customerName: "Nazmul Huda",
            customerEmail: "hudanazmul04@gmail.com",
            total: 300,
            items: sampleItems,
            shippingAddress: { fullName: "Nazmul Huda", address: "", city: "", phone: "" },
            paymentMethod: "bKash",
          })
        ),
      },
      {
        name: "OrderConfirmation",
        html: await render(
          templates.OrderConfirmation({
            customerName: "Alice",
            orderId: "ord_12345678",
            items: sampleItems,
            total: 300,
            shippingAddress: { fullName: "Alice", address: "Dhanmondi", city: "Dhaka", phone: "01711112222" },
            orderDate: new Date("2026-11-28T10:00:00Z"),
            paymentMethod: "bKash",
          })
        ),
      },
      {
        name: "PaymentConfirmed",
        html: await render(
          templates.PaymentConfirmed({
            orderId: "ord_12345678",
            customerName: "Alice",
            amount: 300,
            items: sampleItems,
            paymentMethod: "bKash",
          })
        ),
      },
      {
        name: "OrderStatusUpdate",
        html: await render(
          templates.OrderStatusUpdate({
            orderId: "ord_12345678",
            customerName: "Alice",
            status: "shipped",
            trackingInfo: "SF-99887766",
          })
        ),
      },
      {
        name: "WelcomeEmail",
        html: await render(templates.WelcomeEmail({ customerName: "Alice" })),
      },
      {
        name: "PasswordResetEmail",
        html: await render(
          templates.PasswordResetEmail({
            customerName: "Alice",
            resetLink: "https://afratechpoint.shop/reset-password?oobCode=test",
          })
        ),
      },
      {
        name: "EmailVerificationEmail",
        html: await render(
          templates.EmailVerificationEmail({
            customerName: "Alice",
            verificationLink: "https://afratechpoint.shop/verify-email?oobCode=test",
          })
        ),
      },
      {
        name: "ContactAutoReply",
        html: await render(templates.ContactAutoReply({ name: "Alice" })),
      },
      {
        name: "ContactAdminNotification",
        html: await render(
          templates.ContactAdminNotification({
            name: "Alice",
            email: "alice@example.com",
            subject: "Order help",
            message: "Hello team!",
          })
        ),
      },
    ];

    for (const item of rendered) {
      assert.ok(item.html.includes("https://afratechpoint.shop/logo.png"), `${item.name} must use public HTTPS logo`);
      assert.equal(item.html.includes("/email-logo.png"), false, `${item.name} must not emit relative /email-logo.png`);
      assert.equal(item.html.includes("i.ibb.co.com"), false, `${item.name} must not rely on external ibb logo`);
    }

    // Virtual admin email must gracefully show digital fulfillment instead of broken empty phone icon
    const virtualAdmin = rendered.find((r) => r.name === "NewOrderAdminNotification(virtual)")!;
    assert.ok(virtualAdmin.html.includes("Digital / Virtual fulfillment"));
    assert.equal(virtualAdmin.html.includes("Phone: </"), false);

    // OTP email must embed contiguous 6-digit code for 1-tap copy
    const otpHtml = rendered.find((r) => r.name === "OtpEmail(login)")!.html;
    assert.ok(otpHtml.includes(">386249<"));
  });

  it("17. Tracks per-device login sessions with device/location info, enforces BOLA isolation, and permanently revokes remotely logged-out devices", async () => {
    const {
      GET: getSessions,
      POST: postSession,
      DELETE: deleteSession,
    } = await import("@/app/api/account/sessions/route");

    const SID_PHONE_A = "sess_alice_phone_a_0001";
    const SID_LAPTOP_B = "sess_alice_laptop_b_0002";
    const SID_TABLET_C = "sess_alice_tablet_c_0003";

    // 1. Unauthenticated callers are strictly denied
    const anonGet = await getSessions(
      makeJsonRequest("http://localhost:3000/api/account/sessions", "GET")
    );
    assert.equal(anonGet.status, 401);

    // 2. Alice logs in on Samsung Phone A (Dhaka) and Windows Laptop B (Chattogram) + Tablet C
    const regPhoneA = await postSession(
      makeJsonRequest(
        "http://localhost:3000/api/account/sessions",
        "POST",
        { sessionId: SID_PHONE_A, isPwa: true, modelHint: "SM-S918B" },
        TOKEN_CUSTOMER_B,
        {
          "user-agent":
            "Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36",
          "x-vercel-ip-city": "Dhaka",
          "x-vercel-ip-country": "BD",
          "x-forwarded-for": "103.145.88.12",
        }
      )
    );
    assert.equal(regPhoneA.status, 200);
    const phoneAData = await regPhoneA.json();
    assert.equal(phoneAData.session.deviceType, "mobile");
    assert.equal(phoneAData.session.deviceName, "Samsung (SM-S918B)");
    assert.equal(phoneAData.session.location, "Dhaka, Bangladesh");
    assert.equal(phoneAData.session.ipAddress, "103.145.88.12");

    // 2b. Accurate GPS coordinates update locationSource to "gps" and preserve full IP address
    const gpsPhoneA = await postSession(
      makeJsonRequest(
        "http://localhost:3000/api/account/sessions",
        "POST",
        {
          sessionId: SID_PHONE_A,
          isPwa: true,
          modelHint: "SM-S918B",
          coordinates: { lat: 23.8041, lon: 90.3667, accuracy: 25 },
        },
        TOKEN_CUSTOMER_B,
        {
          "user-agent":
            "Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36",
          "x-forwarded-for": "103.145.88.12",
        }
      )
    );
    assert.equal(gpsPhoneA.status, 200);
    const gpsPhoneAData = await gpsPhoneA.json();
    assert.equal(gpsPhoneAData.session.locationSource, "gps");
    assert.equal(gpsPhoneAData.session.location, "Mirpur, Dhaka, Bangladesh");
    assert.equal(gpsPhoneAData.session.ipAddress, "103.145.88.12");

    // 2c. Coarse inaccurate desktop PC coordinates (> 5km accuracy) are rejected in favor of IP location
    const coarseDesktop = await postSession(
      makeJsonRequest(
        "http://localhost:3000/api/account/sessions",
        "POST",
        {
          sessionId: SID_LAPTOP_B,
          coordinates: { lat: 22.701, lon: 90.3535, accuracy: 85000 },
        },
        TOKEN_CUSTOMER_B,
        {
          "user-agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
          "x-vercel-ip-city": "Chattogram",
          "x-vercel-ip-country": "BD",
          "x-forwarded-for": "103.220.44.9",
        }
      )
    );
    assert.equal(coarseDesktop.status, 200);
    const coarseDesktopData = await coarseDesktop.json();
    assert.equal(coarseDesktopData.session.locationSource, "ip");
    assert.equal(coarseDesktopData.session.location, "Chattogram, Bangladesh");

    const regLaptopB = await postSession(
      makeJsonRequest(
        "http://localhost:3000/api/account/sessions",
        "POST",
        { sessionId: SID_LAPTOP_B, isPwa: false },
        TOKEN_CUSTOMER_B,
        {
          "user-agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
          "x-vercel-ip-city": "Chattogram",
          "x-vercel-ip-country": "BD",
          "x-forwarded-for": "103.220.44.9",
        }
      )
    );
    assert.equal(regLaptopB.status, 200);
    const laptopBData = await regLaptopB.json();
    assert.equal(laptopBData.session.deviceType, "desktop");
    assert.equal(laptopBData.session.deviceName, "Windows PC");
    assert.equal(laptopBData.session.location, "Chattogram, Bangladesh");

    const regTabletC = await postSession(
      makeJsonRequest(
        "http://localhost:3000/api/account/sessions",
        "POST",
        { sessionId: SID_TABLET_C },
        TOKEN_CUSTOMER_B,
        {
          "user-agent":
            "Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
          "x-vercel-ip-city": "Sylhet",
          "x-vercel-ip-country": "BD",
        }
      )
    );
    assert.equal(regTabletC.status, 200);

    // 3. Cross-user BOLA/IDOR protection: Customer C (Bob) CANNOT see or revoke Alice's devices!
    const bobList = await getSessions(
      makeJsonRequest("http://localhost:3000/api/account/sessions", "GET", undefined, TOKEN_CUSTOMER_C)
    );
    assert.equal(bobList.status, 200);
    const bobListJson = await bobList.json();
    assert.equal(bobListJson.sessions.length, 0);

    const bobRevokeAlice = await deleteSession(
      makeJsonRequest(
        "http://localhost:3000/api/account/sessions",
        "DELETE",
        { sessionId: SID_LAPTOP_B },
        TOKEN_CUSTOMER_C
      )
    );
    assert.equal(bobRevokeAlice.status, 404);

    // 4. Alice remotely logs out Laptop B from Phone A
    const revokeB = await deleteSession(
      makeJsonRequest(
        "http://localhost:3000/api/account/sessions",
        "DELETE",
        { sessionId: SID_LAPTOP_B },
        TOKEN_CUSTOMER_B
      )
    );
    assert.equal(revokeB.status, 200);

    // 5. Laptop B's heartbeat AND status check MUST return 401 SESSION_REVOKED (never reactivates!)
    const checkB = await getSessions(
      makeJsonRequest(
        `http://localhost:3000/api/account/sessions?checkSessionId=${SID_LAPTOP_B}&onlyCheck=1`,
        "GET",
        undefined,
        TOKEN_CUSTOMER_B
      )
    );
    assert.equal(checkB.status, 401);
    const checkBJson = await checkB.json();
    assert.equal(checkBJson.code, "SESSION_REVOKED");

    const reactivateAttemptB = await postSession(
      makeJsonRequest(
        "http://localhost:3000/api/account/sessions",
        "POST",
        { sessionId: SID_LAPTOP_B },
        TOKEN_CUSTOMER_B
      )
    );
    assert.equal(reactivateAttemptB.status, 401);

    // 6. Phone A stays active and can log out all remaining other devices (Tablet C) in one click
    const revokeOthers = await deleteSession(
      makeJsonRequest(
        "http://localhost:3000/api/account/sessions",
        "DELETE",
        { revokeAllOthers: true, currentSessionId: SID_PHONE_A },
        TOKEN_CUSTOMER_B
      )
    );
    assert.equal(revokeOthers.status, 200);
    const revokeOthersJson = await revokeOthers.json();
    assert.equal(revokeOthersJson.revokedCount, 1);

    const aliceFinalList = await getSessions(
      makeJsonRequest("http://localhost:3000/api/account/sessions", "GET", undefined, TOKEN_CUSTOMER_B)
    );
    const finalSessions = (await aliceFinalList.json()).sessions;
    assert.equal(finalSessions.filter((s: any) => s.status === "active").length, 1);
    assert.equal(finalSessions.find((s: any) => s.status === "active").sessionId, SID_PHONE_A);
    assert.equal(finalSessions.filter((s: any) => s.status === "revoked").length, 2);
  });

  it("18. Preserves hero banner description and subtitle fields through PUT /api/settings", async () => {
    const putRes = await putSettings(
      makeJsonRequest(
        "http://localhost:3000/api/settings",
        "PUT",
        {
          banners: [
            {
              id: "banner_prod_1",
              title: "HOCO EQ34 Plus Headset",
              description: "Crystal clear ANC+ENC wireless earbuds with 28-hour battery.",
              imageUrl: "https://ik.imagekit.io/demo/hoco.png",
              linkUrl: "/shop/prod_123",
            },
          ],
        },
        TOKEN_ADMIN_D
      )
    );
    assert.equal(putRes.status, 200);
    const saved = await putRes.json();
    assert.equal(saved.banners.length, 1);
    assert.equal(
      saved.banners[0].description,
      "Crystal clear ANC+ENC wireless earbuds with 28-hour battery."
    );
    assert.equal(
      saved.banners[0].subtitle,
      "Crystal clear ANC+ENC wireless earbuds with 28-hour battery."
    );
    assert.equal(saved.banners[0].linkUrl, "/shop/prod_123");
  });

  it("19. Validates AdSense Publisher/Slot IDs, generates /ads.txt dynamically, and enforces route policy guards", async () => {
    // 1. Before configuration, /ads.txt returns 404
    const unconfiguredRes = await getAdsTxt();
    assert.equal(unconfiguredRes.status, 404);

    // 2. Rejects malformed/XSS Publisher ID and non-numeric Ad Slot ID
    const badPubRes = await putSettings(
      makeJsonRequest(
        "http://localhost:3000/api/settings",
        "PUT",
        {
          adsenseEnabled: true,
          adsensePublisherId: 'ca-pub-123"><script>alert(1)</script>',
        },
        TOKEN_ADMIN_D
      )
    );
    assert.equal(badPubRes.status, 400);

    const badSlotRes = await putSettings(
      makeJsonRequest(
        "http://localhost:3000/api/settings",
        "PUT",
        {
          adsenseHomeSlot: "not-a-slot-id!",
        },
        TOKEN_ADMIN_D
      )
    );
    assert.equal(badSlotRes.status, 400);

    // 3. Valid pub-... auto-normalizes to ca-pub-... and activates dynamic /ads.txt
    const okRes = await putSettings(
      makeJsonRequest(
        "http://localhost:3000/api/settings",
        "PUT",
        {
          adsenseEnabled: true,
          adsensePublisherId: "pub-1234567890123456",
          adsenseHomeSlot: "9876543210",
          adsenseShopSlot: "1234567890",
        },
        TOKEN_ADMIN_D
      )
    );
    assert.equal(okRes.status, 200);
    const saved = await okRes.json();
    assert.equal(saved.adsenseEnabled, true);
    assert.equal(saved.adsensePublisherId, "ca-pub-1234567890123456");
    assert.equal(saved.adsenseHomeSlot, "9876543210");

    const adsTxtRes = await getAdsTxt();
    assert.equal(adsTxtRes.status, 200);
    const adsTxtBody = (await adsTxtRes.text()).trim();
    assert.equal(
      adsTxtBody,
      "google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0"
    );

    // 4. Policy route guard blocks admin/auth/checkout/account and allows public storefront pages
    for (const blocked of [
      "/admin",
      "/admin/settings",
      "/login",
      "/register",
      "/reset-password",
      "/verify-email",
      "/cart",
      "/checkout",
      "/account",
    ]) {
      assert.equal(isAdSenseAllowedPath(blocked), false, `Expected ${blocked} to be blocked`);
    }
    for (const allowed of ["/", "/shop", "/shop/prod_123", "/privacy", "/terms", "/about", "/contact"]) {
      assert.equal(isAdSenseAllowedPath(allowed), true, `Expected ${allowed} to be allowed`);
    }
  });

  it("20. Serves dynamic /llms.txt & /llms-full.txt without leaking digital secrets, and welcomes AI crawlers in robots.txt", async () => {
    const [llmsRes, llmsFullRes] = await Promise.all([getLlmsTxt(), getLlmsFullTxt()]);
    assert.equal(llmsRes.status, 200);
    assert.equal(llmsFullRes.status, 200);
    assert.match(llmsRes.headers.get("content-type") || "", /^text\/markdown/i);
    assert.match(llmsFullRes.headers.get("content-type") || "", /^text\/markdown/i);

    const llmsBody = await llmsRes.text();
    const llmsFullBody = await llmsFullRes.text();

    // Includes store metadata, catalog links, and FAQs
    assert.match(llmsBody, /# Afra Tech Point/);
    assert.match(llmsBody, /\/shop\/prod_win_key/);
    assert.match(llmsFullBody, /## Frequently Asked Questions/);
    assert.match(llmsFullBody, /## Complete Product Catalog/);

    // MUST NEVER leak secret license keys or account credentials from virtualConfig pools
    assert.equal(llmsBody.includes("WIN11-SECRET-KEY"), false);
    assert.equal(llmsFullBody.includes("WIN11-SECRET-KEY"), false);
    assert.equal(llmsFullBody.includes("licensePool"), false);
    assert.equal(llmsFullBody.includes("credentialPool"), false);

    // robots.txt explicitly welcomes AI Search crawlers while keeping private areas disallowed
    const robotsConfig = robots();
    const rules = Array.isArray(robotsConfig.rules) ? robotsConfig.rules : [robotsConfig.rules];
    const agents = rules.map((r) => r.userAgent);
    for (const bot of ["OAI-SearchBot", "PerplexityBot", "ClaudeBot", "Google-Extended", "Bingbot", "Mediapartners-Google"]) {
      assert.equal(agents.includes(bot), true, `Expected ${bot} in robots.txt`);
    }
    const oaiRule = rules.find((r) => r.userAgent === "OAI-SearchBot");
    assert.equal(oaiRule?.allow, "/");
    assert.equal(Array.isArray(oaiRule?.disallow) && oaiRule.disallow.includes("/admin/"), true);
  });

  it("21. Builds guaranteed 1200x630 landscape OG images for Facebook large cards and blocks SSRF image sources", () => {
    const ikOg = buildSocialOgImage({
      rawImageUrl:
        "https://ik.imagekit.io/afratechpoint/products/sample_square.webp?tr=w-400",
      title: "Instagram Combo Package",
      shopUrl: "https://www.afratechpoint.shop",
    });
    assert.equal(ikOg.width, 1200);
    assert.equal(ikOg.height, 630);
    assert.equal(ikOg.type, "image/jpeg");
    assert.match(
      ikOg.url,
      /tr=w-1200%2Ch-630%2Ccm-pad_resize%2Cbg-blurred%2Cf-jpg%2Cq-90/
    );

    // Non-ImageKit allowlisted URL routes cleanly through /og
    const externalOg = buildSocialOgImage({
      rawImageUrl: "https://i.ibb.co/example/pic.png",
      title: "Smart Watch",
      price: "৳1999",
      shopUrl: "https://www.afratechpoint.shop",
    });
    assert.equal(externalOg.width, 1200);
    assert.equal(externalOg.height, 630);
    assert.equal(externalOg.type, "image/png");
    assert.match(externalOg.url, /^https:\/\/www\.afratechpoint\.shop\/og\?/);
    assert.match(externalOg.url, /image=https%3A%2F%2Fi\.ibb\.co/);

    // Disallowed / SSRF internal URL MUST be stripped and rejected
    assert.equal(isAllowedOgSourceUrl("http://169.254.169.254/latest/meta-data/"), false);
    assert.equal(isAllowedOgSourceUrl("https://evil.example.com/payload.png"), false);
    const ssrfOg = buildSocialOgImage({
      rawImageUrl: "http://169.254.169.254/latest/meta-data/",
      title: "Test",
      shopUrl: "https://www.afratechpoint.shop",
    });
    assert.equal(ssrfOg.url.includes("169.254.169.254"), false);
  });
});
