export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { storage } from "@/lib/storage";
import { getAppUrl } from "@/lib/app-url";
import { buildLlmsFullTxt } from "@/lib/llms-txt";

export async function GET() {
  const shopUrl = getAppUrl();
  let settings: any = {};
  let products: any[] = [];

  try {
    const [rawSettings, rawProducts] = await Promise.all([
      storage.getSettings(),
      storage.getProducts(),
    ]);
    settings = rawSettings || {};
    products = Array.isArray(rawProducts) ? rawProducts : [];
  } catch {
    settings = {};
    products = [];
  }

  const body = buildLlmsFullTxt(settings, products, shopUrl);

  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, max-age=300, stale-while-revalidate=3600",
    },
  });
}
