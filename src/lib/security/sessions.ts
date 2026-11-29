import { NextRequest } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { readData, writeData, sessionsFile } from "@/lib/db";

export type DeviceType = "mobile" | "tablet" | "desktop";
export type SessionStatus = "active" | "revoked" | "logged_out";

export interface UserSessionRecord {
  id: string; // `${uid}_${sessionId}`
  sessionId: string;
  uid: string;
  deviceType: DeviceType;
  deviceName: string;
  os: string;
  browser: string;
  isPwa: boolean;
  location: string;
  city: string;
  country: string;
  ipMasked: string;
  loginMethod: string;
  status: SessionStatus;
  createdAt: string;
  lastActiveAt: string;
  revokedAt?: string | null;
  loggedOutAt?: string | null;
}

const MAX_SESSIONS_PER_USER = 30;

function isFirebaseEnabled(): boolean {
  return process.env.NEXT_PUBLIC_USE_FIREBASE === "true";
}

/**
 * Masks an IP address for safe user-facing display (e.g. `103.145.•••.•••`).
 */
export function maskIpAddress(ip: string): string {
  const clean = String(ip || "").trim();
  if (!clean || clean === "unknown") return "";
  if (clean.includes(":")) {
    const parts = clean.split(":").filter(Boolean);
    if (parts.length <= 2) return clean;
    return `${parts.slice(0, 2).join(":")}:••••:••••`;
  }
  const octets = clean.split(".");
  if (octets.length === 4) {
    return `${octets[0]}.${octets[1]}.•••.•••`;
  }
  return clean.slice(0, 24);
}

function isPrivateOrLocalIp(ip: string): boolean {
  const clean = String(ip || "").trim().toLowerCase();
  if (!clean || clean === "unknown" || clean === "::1" || clean === "localhost") return true;
  if (clean.startsWith("::ffff:")) {
    return isPrivateOrLocalIp(clean.slice(7));
  }
  if (
    clean.startsWith("127.") ||
    clean.startsWith("10.") ||
    clean.startsWith("192.168.") ||
    clean.startsWith("169.254.") ||
    clean.startsWith("fc") ||
    clean.startsWith("fd") ||
    clean.startsWith("fe80:")
  ) {
    return true;
  }
  const match172 = clean.match(/^172\.(\d+)\./);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

function formatCountryName(codeOrName: string): string {
  const clean = String(codeOrName || "").trim();
  if (!clean) return "";
  if (/^[A-Za-z]{2}$/.test(clean)) {
    try {
      const display = new Intl.DisplayNames(["en"], { type: "region" });
      return display.of(clean.toUpperCase()) || clean.toUpperCase();
    } catch {
      return clean.toUpperCase();
    }
  }
  return clean;
}

function safeDecodeHeader(val: string | null): string {
  if (!val) return "";
  try {
    return decodeURIComponent(val).trim();
  } catch {
    return val.trim();
  }
}

/**
 * Resolves human-friendly city + country location from Vercel/Cloudflare edge headers,
 * with a fast HTTPS IP-geo fallback for public IPs and a clean "Local Network" label on LAN.
 */
export async function resolveRequestLocation(
  req: NextRequest,
  ip: string
): Promise<{ city: string; country: string; location: string }> {
  // 1. Vercel Edge Geo Headers (0ms, automatically injected on Vercel deployments)
  const vercelCity = safeDecodeHeader(req.headers.get("x-vercel-ip-city"));
  const vercelCountryRaw = safeDecodeHeader(req.headers.get("x-vercel-ip-country"));
  if (vercelCity || vercelCountryRaw) {
    const country = formatCountryName(vercelCountryRaw);
    const location = [vercelCity, country].filter(Boolean).join(", ") || "Unknown Location";
    return { city: vercelCity, country, location };
  }

  // 2. Cloudflare Geo Headers
  const cfCity = safeDecodeHeader(req.headers.get("cf-ipcity"));
  const cfCountryRaw = safeDecodeHeader(req.headers.get("cf-ipcountry"));
  if (cfCity || (cfCountryRaw && cfCountryRaw !== "XX" && cfCountryRaw !== "T1")) {
    const country = formatCountryName(cfCountryRaw);
    const location = [cfCity, country].filter(Boolean).join(", ") || "Unknown Location";
    return { city: cfCity, country, location };
  }

  // 3. Private / LAN / Localhost IP
  if (isPrivateOrLocalIp(ip)) {
    return { city: "", country: "", location: "Local Network" };
  }

  // 4. Deterministic offline behavior in security test mode
  if (process.env.AFRA_SECURITY_TEST_MODE === "1") {
    return { city: "Dhaka", country: "Bangladesh", location: "Dhaka, Bangladesh" };
  }

  // 5. Lightweight HTTPS IP geolocation fallback (2s timeout, fails gracefully)
  try {
    const cleanIp = ip.startsWith("::ffff:") ? ip.slice(7) : ip;
    const res = await fetch(
      `https://ipwho.is/${encodeURIComponent(cleanIp)}?fields=success,city,region,country`,
      {
        signal: AbortSignal.timeout(2000),
        headers: { Accept: "application/json" },
      }
    );
    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (data?.success) {
        const city = String(data.city || data.region || "").trim().slice(0, 60);
        const country = String(data.country || "").trim().slice(0, 60);
        const location = [city, country].filter(Boolean).join(", ");
        if (location) {
          return { city, country, location };
        }
      }
    }
  } catch {
    // Silent fallback
  }

  return { city: "", country: "", location: "Unknown Location" };
}

/**
 * Parses User-Agent into friendly Facebook/Instagram-style device, OS, and browser labels.
 */
export function parseDeviceInfo(
  userAgent: string,
  options?: { isPwa?: boolean; modelHint?: string }
): {
  deviceType: DeviceType;
  deviceName: string;
  os: string;
  browser: string;
} {
  const ua = String(userAgent || "");
  const lower = ua.toLowerCase();

  // ── 1. Browser ──
  let browser = "Browser";
  if (lower.includes("samsungbrowser")) browser = "Samsung Internet";
  else if (lower.includes("edg/") || lower.includes("edga/") || lower.includes("edgios/"))
    browser = "Microsoft Edge";
  else if (lower.includes("opr/") || lower.includes("opera")) browser = "Opera";
  else if (lower.includes("firefox/") || lower.includes("fxios/")) browser = "Firefox";
  else if (lower.includes("chrome/") || lower.includes("crios/")) browser = "Chrome";
  else if (lower.includes("safari/")) browser = "Safari";

  if (options?.isPwa) {
    browser = `${browser} · Installed App`;
  }

  // ── 2. OS & Device Type & Friendly Device Name ──
  let os = "Unknown OS";
  let deviceType: DeviceType = "desktop";
  let deviceName = "Unknown Device";

  const customModel = String(options?.modelHint || "").trim().slice(0, 48);

  if (lower.includes("ipad") || (lower.includes("macintosh") && lower.includes("mobile"))) {
    deviceType = "tablet";
    const m = ua.match(/OS (\d+)[._](\d+)/i);
    os = m ? `iPadOS ${m[1]}` : "iPadOS";
    deviceName = "iPad";
  } else if (lower.includes("iphone")) {
    deviceType = "mobile";
    const m = ua.match(/iPhone OS (\d+)[._](\d+)/i);
    os = m ? `iOS ${m[1]}` : "iOS";
    deviceName = "iPhone";
  } else if (lower.includes("android")) {
    const m = ua.match(/Android\s+(\d+(?:\.\d+)?)/i);
    os = m ? `Android ${m[1].split(".")[0]}` : "Android";
    deviceType = lower.includes("mobile") ? "mobile" : "tablet";

    // Attempt to identify friendly phone brand/model from UA or Client Hints
    const modelMatch = ua.match(/Android [^;)]+;\s*([^;)]+?)(?:\s+Build\/|[;)])/i);
    const rawModel = customModel || (modelMatch?.[1] ? modelMatch[1].trim() : "");
    const modelLower = rawModel.toLowerCase();

    if (modelLower && modelLower !== "k" && !modelLower.includes("wv")) {
      if (modelLower.startsWith("sm-") || modelLower.includes("samsung")) {
        deviceName = modelLower.startsWith("sm-") ? `Samsung (${rawModel})` : rawModel;
      } else if (
        modelLower.includes("redmi") ||
        modelLower.includes("poco") ||
        modelLower.includes("xiaomi") ||
        modelLower.startsWith("mi ")
      ) {
        deviceName = rawModel;
      } else if (modelLower.includes("pixel")) {
        deviceName = `Google ${rawModel}`;
      } else if (modelLower.includes("oneplus") || modelLower.startsWith("cph") || modelLower.startsWith("rmx")) {
        if (modelLower.startsWith("rmx")) deviceName = `Realme (${rawModel})`;
        else if (modelLower.startsWith("cph")) deviceName = `OPPO (${rawModel})`;
        else deviceName = rawModel;
      } else if (modelLower.includes("vivo") || modelLower.startsWith("v2")) {
        deviceName = rawModel.toLowerCase().includes("vivo") ? rawModel : `Vivo (${rawModel})`;
      } else if (
        modelLower.includes("tecno") ||
        modelLower.includes("infinix") ||
        modelLower.includes("itel") ||
        modelLower.includes("nokia") ||
        modelLower.includes("moto") ||
        modelLower.includes("huawei") ||
        modelLower.includes("honor")
      ) {
        deviceName = rawModel;
      } else {
        deviceName = rawModel.length <= 36 ? rawModel : deviceType === "tablet" ? "Android Tablet" : "Android Phone";
      }
    } else {
      deviceName = deviceType === "tablet" ? "Android Tablet" : "Android Phone";
    }
  } else if (lower.includes("windows")) {
    deviceType = "desktop";
    if (lower.includes("windows nt 10.0")) os = "Windows 10/11";
    else if (lower.includes("windows nt 6.3")) os = "Windows 8.1";
    else os = "Windows";
    deviceName = "Windows PC";
  } else if (lower.includes("macintosh") || lower.includes("mac os x")) {
    deviceType = "desktop";
    os = "macOS";
    deviceName = "Mac";
  } else if (lower.includes("cros")) {
    deviceType = "desktop";
    os = "ChromeOS";
    deviceName = "Chromebook";
  } else if (lower.includes("linux")) {
    deviceType = "desktop";
    os = "Linux";
    deviceName = "Linux PC";
  }

  return { deviceType, deviceName, os, browser };
}

function docIdFor(uid: string, sessionId: string) {
  return `${uid}_${sessionId}`;
}

function sortSessions(sessions: UserSessionRecord[]): UserSessionRecord[] {
  return [...sessions].sort((a, b) => {
    if (a.status === "active" && b.status !== "active") return -1;
    if (a.status !== "active" && b.status === "active") return 1;
    const tA = new Date(a.lastActiveAt || a.createdAt || 0).getTime();
    const tB = new Date(b.lastActiveAt || b.createdAt || 0).getTime();
    return tB - tA;
  });
}

// ── Persistence Layer (Firestore + Local JSON Fallback) ─────────────────────

export async function listUserSessions(uid: string): Promise<UserSessionRecord[]> {
  if (isFirebaseEnabled()) {
    try {
      const snap = await adminDb
        .collection("user_sessions")
        .where("uid", "==", uid)
        .get();
      const rows = snap.docs.map((d: any) => ({ id: d.id, ...d.data() })) as UserSessionRecord[];
      return sortSessions(rows);
    } catch (err: any) {
      console.warn("[Sessions] Firestore list failed, falling back:", err?.message);
    }
  }

  const all: UserSessionRecord[] = await readData(sessionsFile, []);
  return sortSessions(all.filter((s) => s.uid === uid));
}

export async function getUserSession(
  uid: string,
  sessionId: string
): Promise<UserSessionRecord | null> {
  const id = docIdFor(uid, sessionId);

  if (isFirebaseEnabled()) {
    try {
      const snap = await adminDb.collection("user_sessions").doc(id).get();
      if (!snap.exists) return null;
      const data = snap.data() as UserSessionRecord;
      if (data.uid !== uid) return null;
      return { ...data, id: snap.id };
    } catch (err: any) {
      console.warn("[Sessions] Firestore get failed, falling back:", err?.message);
    }
  }

  const all: UserSessionRecord[] = await readData(sessionsFile, []);
  return all.find((s) => s.id === id && s.uid === uid) || null;
}

export async function saveUserSession(record: UserSessionRecord): Promise<UserSessionRecord> {
  if (isFirebaseEnabled()) {
    try {
      await adminDb.collection("user_sessions").doc(record.id).set(record, { merge: true });
      // Prune oldest inactive sessions if user exceeds cap
      const all = await listUserSessions(record.uid);
      if (all.length > MAX_SESSIONS_PER_USER) {
        const overflow = all.slice(MAX_SESSIONS_PER_USER).filter((s) => s.status !== "active");
        await Promise.all(
          overflow.map((s) => adminDb.collection("user_sessions").doc(s.id).delete().catch(() => {}))
        );
      }
      return record;
    } catch (err: any) {
      console.warn("[Sessions] Firestore save failed, falling back:", err?.message);
    }
  }

  const all: UserSessionRecord[] = await readData(sessionsFile, []);
  const idx = all.findIndex((s) => s.id === record.id);
  if (idx >= 0) {
    all[idx] = { ...all[idx], ...record };
  } else {
    all.push(record);
  }

  // Keep per-user history bounded
  const userRows = sortSessions(all.filter((s) => s.uid === record.uid));
  const keepIds = new Set(userRows.slice(0, MAX_SESSIONS_PER_USER).map((s) => s.id));
  const pruned = all.filter((s) => s.uid !== record.uid || keepIds.has(s.id));

  await writeData(sessionsFile, pruned);
  return record;
}

export async function updateUserSessionStatus(
  uid: string,
  sessionId: string,
  nextStatus: "revoked" | "logged_out"
): Promise<UserSessionRecord | null> {
  const existing = await getUserSession(uid, sessionId);
  if (!existing) return null;

  const now = new Date().toISOString();
  const updated: UserSessionRecord = {
    ...existing,
    status: nextStatus,
    ...(nextStatus === "revoked" ? { revokedAt: now } : { loggedOutAt: now }),
  };

  await saveUserSession(updated);
  return updated;
}

export async function revokeAllOtherUserSessions(
  uid: string,
  keepSessionId: string
): Promise<number> {
  const sessions = await listUserSessions(uid);
  const targets = sessions.filter(
    (s) => s.status === "active" && s.sessionId !== keepSessionId
  );

  if (targets.length === 0) return 0;

  const now = new Date().toISOString();

  if (isFirebaseEnabled()) {
    try {
      const batch = adminDb.batch();
      for (const s of targets) {
        batch.update(adminDb.collection("user_sessions").doc(s.id), {
          status: "revoked",
          revokedAt: now,
        });
      }
      await batch.commit();
      return targets.length;
    } catch (err: any) {
      console.warn("[Sessions] Firestore batch revoke failed, falling back:", err?.message);
    }
  }

  const all: UserSessionRecord[] = await readData(sessionsFile, []);
  const targetIds = new Set(targets.map((t) => t.id));
  const next = all.map((s) =>
    targetIds.has(s.id) ? { ...s, status: "revoked" as const, revokedAt: now } : s
  );
  await writeData(sessionsFile, next);
  return targets.length;
}

export async function clearInactiveUserSessions(uid: string): Promise<number> {
  const sessions = await listUserSessions(uid);
  const inactive = sessions.filter((s) => s.status !== "active");
  if (inactive.length === 0) return 0;

  if (isFirebaseEnabled()) {
    try {
      const batch = adminDb.batch();
      for (const s of inactive) {
        batch.delete(adminDb.collection("user_sessions").doc(s.id));
      }
      await batch.commit();
      return inactive.length;
    } catch (err: any) {
      console.warn("[Sessions] Firestore clear history failed, falling back:", err?.message);
    }
  }

  const all: UserSessionRecord[] = await readData(sessionsFile, []);
  const removeIds = new Set(inactive.map((s) => s.id));
  await writeData(
    sessionsFile,
    all.filter((s) => !removeIds.has(s.id))
  );
  return inactive.length;
}
