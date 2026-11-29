import { MetadataRoute } from "next";
import { getAppUrl } from "@/lib/app-url";

const PRIVATE_DISALLOW = [
  "/admin/",
  "/api/",
  "/account/",
  "/checkout/",
  "/cart/",
  "/login",
  "/register",
  "/reset-password",
  "/verify-email",
  "/_next/",
];

const AI_SEARCH_CRAWLERS = [
  "OAI-SearchBot",
  "ChatGPT-User",
  "GPTBot",
  "PerplexityBot",
  "ClaudeBot",
  "anthropic-ai",
  "Google-Extended",
  "Applebot-Extended",
  "Bingbot",
];

export default function robots(): MetadataRoute.Robots {
  const shopUrl = getAppUrl();

  return {
    rules: [
      {
        userAgent: "Mediapartners-Google",
        allow: "/",
      },
      ...AI_SEARCH_CRAWLERS.map((userAgent) => ({
        userAgent,
        allow: "/",
        disallow: PRIVATE_DISALLOW,
      })),
      {
        userAgent: "*",
        allow: "/",
        disallow: PRIVATE_DISALLOW,
      },
    ],
    sitemap: `${shopUrl}/sitemap.xml`,
    host: shopUrl,
  };
}
