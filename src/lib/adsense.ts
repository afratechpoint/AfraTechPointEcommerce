export const ADSENSE_PUBLISHER_ID_REGEX = /^ca-pub-\d{16}$/;
export const ADSENSE_SLOT_ID_REGEX = /^\d{6,20}$/;
export const GOOGLE_ADS_TXT_CERT_AUTHORITY_ID = "f08c47fec0942fa0";

/**
 * Routes where Google AdSense scripts and ad slots MUST NEVER be loaded or rendered
 * (auth walls, transactional checkout/cart screens, private customer account, and admin panel).
 */
export const ADSENSE_BLOCKED_PREFIXES = [
  "/admin",
  "/login",
  "/register",
  "/reset-password",
  "/verify-email",
  "/cart",
  "/checkout",
  "/account",
] as const;

/**
 * Normalizes user-entered Publisher IDs:
 * - trims surrounding whitespace
 * - lowercases prefix (`CA-PUB-...` -> `ca-pub-...`)
 * - auto-prepends `ca-` if user pasted `pub-1234567890123456`
 */
export function normalizeAdSensePublisherId(raw?: string | null): string {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "";
  const lower = trimmed.toLowerCase();
  if (/^pub-\d{16}$/.test(lower)) {
    return `ca-${lower}`;
  }
  return lower;
}

export function isValidAdSensePublisherId(value?: string | null): boolean {
  if (!value) return false;
  return ADSENSE_PUBLISHER_ID_REGEX.test(String(value).trim());
}

export function isValidAdSenseSlotId(value?: string | null): boolean {
  if (!value) return false;
  return ADSENSE_SLOT_ID_REGEX.test(String(value).trim());
}

/**
 * Converts a validated `ca-pub-XXXXXXXXXXXXXXXX` publisher ID to the exact
 * IAB ads.txt authorization line required by Google AdSense.
 */
export function toAdsTxtLine(publisherId?: string | null): string | null {
  const normalized = normalizeAdSensePublisherId(publisherId);
  if (!isValidAdSensePublisherId(normalized)) return null;
  const pubId = normalized.replace(/^ca-/, "");
  return `google.com, ${pubId}, DIRECT, ${GOOGLE_ADS_TXT_CERT_AUTHORITY_ID}`;
}

export function getEnvAdSensePublisherId(): string {
  const normalized = normalizeAdSensePublisherId(
    process.env.NEXT_PUBLIC_ADSENSE_PUBLISHER_ID
  );
  return isValidAdSensePublisherId(normalized) ? normalized : "";
}

export function isAdSenseAllowedPath(pathname?: string | null): boolean {
  if (!pathname) return false;
  const clean = pathname.split("?")[0].split("#")[0].toLowerCase();
  return !ADSENSE_BLOCKED_PREFIXES.some(
    (prefix) => clean === prefix || clean.startsWith(`${prefix}/`)
  );
}
