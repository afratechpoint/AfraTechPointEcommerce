import { getAppUrl } from "@/lib/app-url";

const PUBLIC_LOGO_FALLBACK = "https://afratechpoint.shop/logo.png";

/**
 * Canonical store URL used for links inside transactional emails.
 * Uses the shared resolver so emails never contain localhost links.
 */
export function getShopUrl() {
  return getAppUrl();
}

function isPublicHttpsUrl(value: string | undefined | null): boolean {
  if (!value) return false;
  try {
    const u = new URL(value.trim());
    if (u.protocol !== "https:") return false;
    const host = u.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host.startsWith("192.168.") ||
      host.startsWith("10.")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Resolves a guaranteed public HTTPS brand logo URL that Gmail / Apple Mail / Outlook
 * image proxies can load reliably — never emits relative `/...` or localhost URLs.
 */
export function getEmailLogoUrl(propLogo?: string, propShopUrl?: string): string {
  if (isPublicHttpsUrl(propLogo)) {
    return propLogo!.trim();
  }
  if (isPublicHttpsUrl(process.env.NEXT_PUBLIC_SHOP_LOGO_URL)) {
    return process.env.NEXT_PUBLIC_SHOP_LOGO_URL!.trim();
  }
  const baseShop = propShopUrl || getShopUrl();
  if (isPublicHttpsUrl(baseShop)) {
    return `${baseShop.replace(/\/+$/, "")}/logo.png`;
  }
  return PUBLIC_LOGO_FALLBACK;
}
