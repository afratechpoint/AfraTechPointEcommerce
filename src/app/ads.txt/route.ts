export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { storage } from "@/lib/storage";
import {
  getEnvAdSensePublisherId,
  isValidAdSensePublisherId,
  normalizeAdSensePublisherId,
  toAdsTxtLine,
} from "@/lib/adsense";

export async function GET() {
  let publisherId = "";

  try {
    const settings = await storage.getSettings();
    const fromSettings = normalizeAdSensePublisherId(settings?.adsensePublisherId);
    if (isValidAdSensePublisherId(fromSettings)) {
      publisherId = fromSettings;
    }
  } catch {
    // Fall back to environment variable if storage lookup fails
  }

  if (!publisherId) {
    publisherId = getEnvAdSensePublisherId();
  }

  const line = toAdsTxtLine(publisherId);

  if (!line) {
    return new NextResponse(
      "# Google AdSense Publisher ID has not been configured yet.\n",
      {
        status: 404,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  }

  return new NextResponse(`${line}\n`, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=300, stale-while-revalidate=3600",
    },
  });
}
