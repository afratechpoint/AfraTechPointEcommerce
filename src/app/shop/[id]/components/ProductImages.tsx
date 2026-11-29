"use client";

// ── ProductImages Component ──────────────────────────────────────
// Renders the main product image with:
//   - Desktop-only subtle hover zoom (never gets stuck on mobile touch!)
//   - Tap / click to open Fullscreen Gallery Lightbox with pinch-to-zoom,
//     double-tap zoom, +/- zoom buttons, pan, and gallery swipe
//   - Mobile swipe left/right between product photos & clickable thumbnails

import React, { useState, useRef } from "react";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight, ZoomIn } from "lucide-react";
import { cn } from "@/lib/utils";
import ImageGalleryLightbox from "@/components/ImageGalleryLightbox";

interface ProductImagesProps {
  /** All unique image URLs to display (main + gallery + variants) */
  images: string[];
  /** Currently active image driven by variant selection in the parent */
  activeImage: string;
  /** Notify parent when user clicks a thumbnail */
  onImageChange: (url: string) => void;
  productName: string;
}

export default function ProductImages({
  images,
  activeImage,
  onImageChange,
  productName,
}: ProductImagesProps) {
  const [backgroundPosition, setBackgroundPosition] = useState("50% 50%");
  const [isHoverZoomed, setIsHoverZoomed] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const touchSwipeRef = useRef<{ x: number; y: number } | null>(null);
  const suppressClickUntilRef = useRef<number>(0);

  const safeImages = images.length > 0 ? images : activeImage ? [activeImage] : [];
  const activeIndex = Math.max(0, safeImages.indexOf(activeImage));

  // Only allow hover-lens on fine-pointer desktop devices (never mobile touch)
  const canHoverZoom = () =>
    typeof window !== "undefined" &&
    window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canHoverZoom()) return;
    const { left, top, width, height } = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - left) / width) * 100;
    const y = ((e.clientY - top) / height) * 100;
    setBackgroundPosition(`${x}% ${y}%`);
  };

  const handleMouseEnter = () => {
    if (!canHoverZoom()) return;
    setIsHoverZoomed(true);
  };

  const handleMouseLeave = () => {
    setIsHoverZoomed(false);
    setBackgroundPosition("50% 50%");
  };

  const openGallery = () => {
    if (!activeImage) return;
    if (Date.now() < suppressClickUntilRef.current) return;
    setIsHoverZoomed(false);
    setGalleryOpen(true);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    touchSwipeRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchSwipeRef.current;
    touchSwipeRef.current = null;
    if (!start || e.changedTouches.length === 0) return;

    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;

    // Horizontal swipe on mobile switches gallery photo smoothly without opening modal
    if (safeImages.length > 1 && Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      suppressClickUntilRef.current = Date.now() + 350;
      if (dx < 0) scrollRight();
      else scrollLeft();
    }
  };

  const scrollLeft = () => {
    if (safeImages.length === 0) return;
    const currentIndex = safeImages.indexOf(activeImage);
    const prevIndex = currentIndex > 0 ? currentIndex - 1 : safeImages.length - 1;

    onImageChange(safeImages[prevIndex]);

    if (scrollRef.current) {
      if (currentIndex === 0) {
        scrollRef.current.scrollTo({ left: scrollRef.current.scrollWidth, behavior: "smooth" });
      } else {
        scrollRef.current.scrollBy({ left: -75, behavior: "smooth" });
      }
    }
  };

  const scrollRight = () => {
    if (safeImages.length === 0) return;
    const currentIndex = safeImages.indexOf(activeImage);
    const nextIndex = currentIndex < safeImages.length - 1 ? currentIndex + 1 : 0;

    onImageChange(safeImages[nextIndex]);

    if (scrollRef.current) {
      if (currentIndex === safeImages.length - 1) {
        scrollRef.current.scrollTo({ left: 0, behavior: "smooth" });
      } else {
        scrollRef.current.scrollBy({ left: 75, behavior: "smooth" });
      }
    }
  };

  return (
    <>
      <motion.div
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        className="lg:col-span-5 space-y-3 md:space-y-4"
      >
        {/* ── Main image: tap/click opens fullscreen gallery; desktop hover zooms ── */}
        <div
          role="button"
          tabIndex={0}
          aria-label={`View ${productName} in fullscreen gallery`}
          onClick={openGallery}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              openGallery();
            }
          }}
          onMouseMove={handleMouseMove}
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="relative aspect-square w-full max-w-[300px] md:max-w-[360px] lg:max-w-[400px] mx-auto border border-gray-100/80 bg-white overflow-hidden cursor-zoom-in group rounded-2xl md:rounded-3xl"
        >
          {/* Base image — fades out only during desktop hover zoom */}
          <motion.img
            src={activeImage}
            alt={productName}
            key={activeImage}
            initial={{ opacity: 0.85 }}
            animate={{ opacity: 1 }}
            className={cn(
              "absolute inset-0 w-full h-full object-contain p-3 transition-opacity duration-200",
              isHoverZoomed ? "opacity-0" : "opacity-100"
            )}
          />

          {/* Desktop-only Hover Zoom Lens */}
          <div
            className={cn(
              "hidden md:block absolute inset-0 w-full h-full pointer-events-none transition-opacity duration-200 bg-white",
              isHoverZoomed ? "opacity-100" : "opacity-0"
            )}
            style={{
              backgroundImage: `url(${activeImage})`,
              backgroundPosition,
              backgroundSize: "240%",
              backgroundRepeat: "no-repeat",
            }}
          />

          {/* Subtle floating tap-to-zoom pill badge */}
          <span className="pointer-events-none absolute bottom-3 right-3 z-10 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-black/70 text-white text-[11px] font-semibold backdrop-blur-sm shadow-sm md:opacity-80 md:group-hover:opacity-100 transition-opacity">
            <ZoomIn size={13} />
            <span className="md:hidden">Tap to zoom</span>
          </span>

          {/* Subtle photo counter badge on mobile when > 1 photo */}
          {safeImages.length > 1 && (
            <span className="pointer-events-none absolute bottom-3 left-3 z-10 inline-flex items-center px-2 py-1 rounded-full bg-black/60 text-white text-[10px] font-bold tabular-nums backdrop-blur-sm md:hidden">
              {activeIndex + 1}/{safeImages.length}
            </span>
          )}
        </div>

        {/* ── Thumbnail strip (only when > 1 image) ── */}
        {safeImages.length > 1 && (
          <div className="relative w-full max-w-[300px] md:max-w-[360px] lg:max-w-[400px] mx-auto pt-1 group">
            {/* Left Arrow */}
            <button
              type="button"
              onClick={scrollLeft}
              aria-label="Previous image"
              className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-2 md:-translate-x-4 w-8 h-8 md:w-10 md:h-10 bg-white rounded-full shadow-md border border-gray-100 flex items-center justify-center z-10 text-black hover:scale-110 transition-all active:scale-95 md:opacity-0 md:group-hover:opacity-100 cursor-pointer"
            >
              <ChevronLeft size={16} strokeWidth={3} />
            </button>

            {/* Scroll Container */}
            <div
              ref={scrollRef}
              className="flex items-center gap-2.5 overflow-x-auto no-scrollbar scroll-smooth snap-x py-2 px-1"
            >
              {safeImages.map((imgUrl, i) => (
                <button
                  type="button"
                  key={i}
                  onClick={() => onImageChange(imgUrl)}
                  aria-label={`Select photo ${i + 1}`}
                  className={cn(
                    "flex-shrink-0 w-14 h-14 md:w-16 md:h-16 lg:w-[72px] lg:h-[72px] aspect-square rounded-xl md:rounded-[14px] bg-white border shadow-sm transition-all duration-300 cursor-pointer overflow-hidden p-2 hover:scale-105 snap-center",
                    activeImage === imgUrl
                      ? "border-black border-[2px]"
                      : "border-gray-100 opacity-60 hover:opacity-100"
                  )}
                >
                  <img
                    src={imgUrl}
                    className="w-full h-full object-contain"
                    alt={`Thumbnail ${i + 1}`}
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = "none";
                    }}
                  />
                </button>
              ))}
            </div>

            {/* Right Arrow */}
            <button
              type="button"
              onClick={scrollRight}
              aria-label="Next image"
              className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-2 md:translate-x-4 w-8 h-8 md:w-10 md:h-10 bg-white rounded-full shadow-md border border-gray-100 flex items-center justify-center z-10 text-black hover:scale-110 transition-all active:scale-95 md:opacity-0 md:group-hover:opacity-100 cursor-pointer"
            >
              <ChevronRight size={16} strokeWidth={3} />
            </button>
          </div>
        )}
      </motion.div>

      {/* ── Fullscreen Gallery Lightbox with Pinch-to-Zoom, Double-Tap & +/- Controls ── */}
      <ImageGalleryLightbox
        open={galleryOpen}
        images={safeImages}
        currentIndex={activeIndex}
        productName={productName}
        onClose={() => setGalleryOpen(false)}
        onIndexChange={(idx) => {
          if (safeImages[idx]) onImageChange(safeImages[idx]);
        }}
      />
    </>
  );
}
