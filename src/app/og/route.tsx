import { ImageResponse } from "next/og";
import { NextRequest } from "next/server";
import {
  isAllowedOgSourceUrl,
  OG_IMAGE_HEIGHT,
  OG_IMAGE_WIDTH,
} from "@/lib/og-image";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const title = (searchParams.get("title") || "Afra Tech Point")
    .trim()
    .slice(0, 90);
  const subtitle = (
    searchParams.get("subtitle") ||
    "Best Online Tech & Gadget Shop in Bangladesh"
  )
    .trim()
    .slice(0, 140);
  const price = (searchParams.get("price") || "").trim().slice(0, 24);
  const rawImage = searchParams.get("image");
  const safeImage = isAllowedOgSourceUrl(rawImage) ? rawImage!.trim() : null;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background:
            "linear-gradient(135deg, #09090b 0%, #18181b 55%, #111827 100%)",
          color: "#ffffff",
          padding: "56px 64px",
          fontFamily: "sans-serif",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            height: "100%",
            width: safeImage ? "62%" : "100%",
            paddingRight: safeImage ? "36px" : "0px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <div
              style={{
                width: "44px",
                height: "44px",
                borderRadius: "12px",
                background: "#ffffff",
                color: "#09090b",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "24px",
                fontWeight: 900,
              }}
            >
              A
            </div>
            <div
              style={{
                fontSize: "24px",
                fontWeight: 800,
                letterSpacing: "-0.02em",
                color: "#f4f4f5",
              }}
            >
              AFRA TECH POINT
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "18px",
            }}
          >
            <div
              style={{
                fontSize: safeImage ? "50px" : "60px",
                fontWeight: 900,
                lineHeight: 1.1,
                letterSpacing: "-0.03em",
                color: "#ffffff",
              }}
            >
              {title}
            </div>
            <div
              style={{
                fontSize: "24px",
                lineHeight: 1.4,
                color: "#a1a1aa",
                fontWeight: 500,
              }}
            >
              {subtitle}
            </div>
            {price ? (
              <div
                style={{
                  display: "flex",
                  marginTop: "6px",
                }}
              >
                <div
                  style={{
                    background: "#ffffff",
                    color: "#09090b",
                    padding: "10px 24px",
                    borderRadius: "999px",
                    fontSize: "26px",
                    fontWeight: 900,
                  }}
                >
                  {price}
                </div>
              </div>
            ) : null}
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              borderTop: "1px solid rgba(255,255,255,0.12)",
              paddingTop: "22px",
              fontSize: "20px",
              color: "#d4d4d8",
            }}
          >
            <span>afratechpoint.shop</span>
            <span>Fast Delivery Across Bangladesh</span>
          </div>
        </div>

        {safeImage ? (
          <div
            style={{
              width: "38%",
              height: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "rgba(255,255,255,0.06)",
              borderRadius: "28px",
              border: "1px solid rgba(255,255,255,0.12)",
              overflow: "hidden",
              padding: "18px",
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={safeImage}
              alt={title}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "contain",
                borderRadius: "18px",
              }}
            />
          </div>
        ) : null}
      </div>
    ),
    {
      width: OG_IMAGE_WIDTH,
      height: OG_IMAGE_HEIGHT,
      headers: {
        "Cache-Control":
          "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800",
      },
    }
  );
}
