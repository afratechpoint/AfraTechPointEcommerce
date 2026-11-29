import { NextRequest } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { readData, writeData, sessionsFile } from "@/lib/db";

export type DeviceType = "mobile" | "tablet" | "desktop";
export type SessionStatus = "active" | "revoked" | "logged_out";
export type LocationSource = "gps" | "ip";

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
  locationSource?: LocationSource;
  isp?: string;
  ipAddress: string;
  ipMasked?: string;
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
 * Normalizes an IP address (strips IPv4-mapped IPv6 prefix `::ffff:`).
 */
export function normalizeIpAddress(ip: string): string {
  const clean = String(ip || "").trim();
  if (!clean || clean.toLowerCase() === "unknown") return "";
  if (clean.toLowerCase().startsWith("::ffff:")) {
    return clean.slice(7).trim();
  }
  return clean.slice(0, 64);
}

/**
 * Masks an IP address (kept for legacy display compatibility if needed).
 */
export function maskIpAddress(ip: string): string {
  const clean = normalizeIpAddress(ip);
  if (!clean) return "";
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
  const clean = normalizeIpAddress(ip).toLowerCase();
  if (!clean || clean === "::1" || clean === "localhost") return true;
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

function dedupeLocationParts(parts: Array<string | undefined | null>): string {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of parts) {
    const clean = String(raw || "").trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    // Skip redundant "Dhaka Division" when "Dhaka" is already included
    if (
      key.endsWith(" division") &&
      seen.has(key.replace(/\s+division$/, ""))
    ) {
      continue;
    }
    seen.add(key);
    out.push(clean);
  }
  return out.join(", ");
}

/**
 * Reverse-geocodes exact GPS / Wi-Fi coordinates into a clean human-readable
 * area + city + country string (e.g. "Mirpur, Dhaka, Bangladesh").
 * Raw coordinates are NEVER persisted — only the resolved area/city/country.
 */
export async function reverseGeocodeCoordinates(
  lat: number,
  lon: number
): Promise<{ city: string; country: string; location: string } | null> {
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    return null;
  }

  // Deterministic offline response in security test mode
  if (process.env.AFRA_SECURITY_TEST_MODE === "1") {
    return {
      city: "Mirpur, Dhaka",
      country: "Bangladesh",
      location: "Mirpur, Dhaka, Bangladesh",
    };
  }

  // 1. Primary: OpenStreetMap Nominatim (detailed suburb/thana/upazila/city accuracy)
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&lat=${encodeURIComponent(
      lat.toFixed(5)
    )}&lon=${encodeURIComponent(lon.toFixed(5))}&accept-language=en`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(2500),
      headers: {
        Accept: "application/json",
        "User-Agent": "AfraTechPoint-Security/1.0 (https://afratechpoint.shop)",
      },
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      const addr = data?.address || {};
      const area = String(
        addr.suburb ||
          addr.neighbourhood ||
          addr.quarter ||
          addr.city_district ||
          addr.town ||
          addr.village ||
          ""
      )
        .trim()
        .slice(0, 60);
      const city = String(
        addr.city || addr.municipality || addr.state_district || addr.county || addr.state || ""
      )
        .trim()
        .slice(0, 60);
      const country = String(addr.country || "").trim().slice(0, 60);
      const location = dedupeLocationParts([area, city, country]);
      if (location) {
        return {
          city: dedupeLocationParts([area, city]) || city || area,
          country,
          location,
        };
      }
    }
  } catch {
    // Fall through to BigDataCloud
  }

  // 2. Fallback: BigDataCloud free reverse geocode
  try {
    const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
      lat.toFixed(5)
    )}&longitude=${encodeURIComponent(lon.toFixed(5))}&localityLanguage=en`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(2500),
      headers: { Accept: "application/json" },
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (data) {
        const locality = String(data.locality || "").trim().slice(0, 60);
        const city = String(data.city || data.principalSubdivision || "").trim().slice(0, 60);
        const country = String(data.countryName || "").trim().slice(0, 60);
        const location = dedupeLocationParts([locality, city, country]);
        if (location) {
          return {
            city: dedupeLocationParts([locality, city]) || city || locality,
            country,
            location,
          };
        }
      }
    }
  } catch {
    // Silent fallback
  }

  return null;
}

/**
 * Resolves approximate IP-based location + ISP.
 * For public IPs, prefers fresher IP intelligence (`ipwho.is`) over Vercel's
 * coarse edge MaxMind headers (which often misroute Bangladesh ISPs to nearby hubs),
 * then falls back cleanly to Vercel/Cloudflare headers.
 */
export async function resolveRequestLocation(
  req: NextRequest,
  rawIp: string
): Promise<{ city: string; country: string; location: string; isp: string }> {
  const ip = normalizeIpAddress(rawIp);

  const vercelCity = safeDecodeHeader(req.headers.get("x-vercel-ip-city"));
  const vercelCountry = formatCountryName(
    safeDecodeHeader(req.headers.get("x-vercel-ip-country"))
  );
  const cfCity = safeDecodeHeader(req.headers.get("cf-ipcity"));
  const cfCountryRaw = safeDecodeHeader(req.headers.get("cf-ipcountry"));
  const cfCountry =
    cfCountryRaw && cfCountryRaw !== "XX" && cfCountryRaw !== "T1"
      ? formatCountryName(cfCountryRaw)
      : "";

  // 1. Offline deterministic behavior in security test mode
  if (process.env.AFRA_SECURITY_TEST_MODE === "1") {
    const city = vercelCity || cfCity || "Dhaka";
    const country = vercelCountry || cfCountry || "Bangladesh";
    return {
      city,
      country,
      location: dedupeLocationParts([city, country]) || "Dhaka, Bangladesh",
      isp: "",
    };
  }

  // 2. Private / LAN / Localhost IP
  if (isPrivateOrLocalIp(ip)) {
    return { city: "", country: "", location: "Local Network", isp: "" };
  }

  // 3. Live IP intelligence (fresher ISP/city accuracy + ISP name)
  try {
    const res = await fetch(
      `https://ipwho.is/${encodeURIComponent(ip)}?fields=success,city,region,country,connection`,
      {
        signal: AbortSignal.timeout(2200),
        headers: { Accept: "application/json" },
      }
    );
    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (data?.success) {
        const city = String(data.city || data.region || "").trim().slice(0, 60);
        const country = String(data.country || "").trim().slice(0, 60);
        const isp = String(data.connection?.isp || data.connection?.org || "")
          .trim()
          .slice(0, 64);
        const location = dedupeLocationParts([city, country]);
        if (location) {
          return { city, country, location, isp };
        }
      }
    }
  } catch {
    // Fall back to edge headers below
  }

  // 4. Fallback: Vercel Edge / Cloudflare Geo Headers
  if (vercelCity || vercelCountry) {
    return {
      city: vercelCity,
      country: vercelCountry,
      location: dedupeLocationParts([vercelCity, vercelCountry]) || "Unknown Location",
      isp: "",
    };
  }

  if (cfCity || cfCountry) {
    return {
      city: cfCity,
      country: cfCountry,
      location: dedupeLocationParts([cfCity, cfCountry]) || "Unknown Location",
      isp: "",
    };
  }

  return { city: "", country: "", location: "Unknown Location", isp: "" };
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
      } else if (
        modelLower.includes("oneplus") ||
        modelLower.startsWith("cph") ||
        modelLower.startsWith("rmx")
      ) {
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
        deviceName =
          rawModel.length <= 36
            ? rawModel
            : deviceType === "tablet"
            ? "Android Tablet"
            : "Android Phone";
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
      const snap = await adminDb.collection("user_sessions").where("uid", "==", uid).get();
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
      const all = await listUserSessions(record.uid);
      if (all.length > MAX_SESSIONS_PER_USER) {
        const overflow = all.slice(MAX_SESSIONS_PER_USER).filter((s) => s.status !== "active");
        await Promise.all(
          overflow.map((s) =>
            adminDb.collection("user_sessions").doc(s.id).delete().catch(() => {})
          )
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
