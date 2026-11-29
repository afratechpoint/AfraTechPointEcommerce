export const OG_IMAGE_WIDTH = 1200;
export const OG_IMAGE_HEIGHT = 630;

export const ALLOWED_OG_IMAGE_HOSTS = new Set([
  "ik.imagekit.io",
  "i.ibb.co",
  "i.ibb.co.com",
  "images.unsplash.com",
  "firebasestorage.googleapis.com",
  "afratechpoint.shop",
  "www.afratechpoint.shop",
]);

export function isAllowedOgSourceUrl(rawUrl?: string | null): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (ALLOWED_OG_IMAGE_HOSTS.has(host)) return true;
    if (host.endsWith(".googleusercontent.com")) return true;
    return false;
  } catch {
    return false;
  }
}

/**
 * Converts any ImageKit URL into an exact 1200x630 (1.91:1) landscape JPEG
 * using blurred edge padding so square/portrait product images NEVER get cropped
 * and ALWAYS trigger Facebook's full-width large link preview card.
 */
export function buildImageKitOgUrl(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:") return null;
    if (parsed.hostname.toLowerCase() !== "ik.imagekit.io") return null;
    parsed.searchParams.set(
      "tr",
      `w-${OG_IMAGE_WIDTH},h-${OG_IMAGE_HEIGHT},cm-pad_resize,bg-blurred,f-jpg,q-90`
    );
    return parsed.toString();
  } catch {
    return null;
  }
}

export interface SocialOgImage {
  url: string;
  secureUrl: string;
  width: number;
  height: number;
  type: "image/jpeg" | "image/png";
  alt: string;
}

/**
 * Builds a guaranteed 1200x630 (1.91:1) social preview image descriptor.
 * - ImageKit images use ImageKit's edge CDN transform (1200x630 JPEG with blurred padding).
 * - Other images / site pages use our dynamic `/og` route (1200x630 PNG).
 */
export function buildSocialOgImage({
  rawImageUrl,
  title,
  subtitle,
  price,
  shopUrl,
}: {
  rawImageUrl?: string | null;
  title: string;
  subtitle?: string;
  price?: string;
  shopUrl: string;
}): SocialOgImage {
  const cleanShopUrl = shopUrl.replace(/\/+$/, "");
  const cleanTitle = String(title || "Afra Tech Point").trim().slice(0, 100);

  if (rawImageUrl) {
    const absImage = rawImageUrl.startsWith("http")
      ? rawImageUrl
      : `${cleanShopUrl}${rawImageUrl.startsWith("/") ? "" : "/"}${rawImageUrl}`;

    const imageKitUrl = buildImageKitOgUrl(absImage);
    if (imageKitUrl) {
      return {
        url: imageKitUrl,
        secureUrl: imageKitUrl,
        width: OG_IMAGE_WIDTH,
        height: OG_IMAGE_HEIGHT,
        type: "image/jpeg",
        alt: cleanTitle,
      };
    }

    const params = new URLSearchParams();
    params.set("title", cleanTitle);
    if (subtitle) params.set("subtitle", subtitle.trim().slice(0, 140));
    if (price) params.set("price", price.trim().slice(0, 30));
    if (isAllowedOgSourceUrl(absImage)) {
      params.set("image", absImage);
    }
    const ogUrl = `${cleanShopUrl}/og?${params.toString()}`;
    return {
      url: ogUrl,
      secureUrl: ogUrl,
      width: OG_IMAGE_WIDTH,
      height: OG_IMAGE_HEIGHT,
      type: "image/png",
      alt: cleanTitle,
    };
  }

  const params = new URLSearchParams();
  params.set("title", cleanTitle);
  if (subtitle) params.set("subtitle", subtitle.trim().slice(0, 140));
  if (price) params.set("price", price.trim().slice(0, 30));
  const ogUrl = `${cleanShopUrl}/og?${params.toString()}`;
  return {
    url: ogUrl,
    secureUrl: ogUrl,
    width: OG_IMAGE_WIDTH,
    height: OG_IMAGE_HEIGHT,
    type: "image/png",
    alt: cleanTitle,
  };
}
