"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface ImageGalleryLightboxProps {
  open: boolean;
  images: string[];
  currentIndex: number;
  productName: string;
  onClose: () => void;
  onIndexChange: (index: number) => void;
}

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const ZOOM_STEPS = [1, 1.75, 2.5, 3.25, 4];

function clamp(val: number, min: number, max: number) {
  return Math.min(max, Math.max(min, val));
}

function getTouchDistance(t1: React.Touch, t2: React.Touch) {
  const dx = t1.clientX - t2.clientX;
  const dy = t1.clientY - t2.clientY;
  return Math.hypot(dx, dy);
}

function getTouchMidpoint(t1: React.Touch, t2: React.Touch) {
  return {
    x: (t1.clientX + t2.clientX) / 2,
    y: (t1.clientY + t2.clientY) / 2,
  };
}

export default function ImageGalleryLightbox({
  open,
  images,
  currentIndex,
  productName,
  onClose,
  onIndexChange,
}: ImageGalleryLightboxProps) {
  const [mounted, setMounted] = useState(false);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [swipeDrag, setSwipeDrag] = useState({ x: 0, y: 0 });

  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const thumbsRef = useRef<HTMLDivElement>(null);

  // Refs for smooth gesture tracking without stale closures
  const scaleRef = useRef(1);
  const offsetRef = useRef({ x: 0, y: 0 });
  const lastTapRef = useRef<{ time: number; x: number; y: number }>({
    time: 0,
    x: 0,
    y: 0,
  });

  // Active gesture state
  const gestureRef = useRef<{
    mode: "none" | "pinch" | "pan" | "swipe";
    startScale: number;
    startDistance: number;
    startMidpoint: { x: number; y: number };
    startOffset: { x: number; y: number };
    startPointer: { x: number; y: number };
    moved: boolean;
  }>({
    mode: "none",
    startScale: 1,
    startDistance: 0,
    startMidpoint: { x: 0, y: 0 },
    startOffset: { x: 0, y: 0 },
    startPointer: { x: 0, y: 0 },
    moved: false,
  });

  useEffect(() => {
    setMounted(true);
  }, []);

  // Keep refs synced with state
  useEffect(() => {
    scaleRef.current = scale;
  }, [scale]);

  useEffect(() => {
    offsetRef.current = offset;
  }, [offset]);

  const clampOffset = useCallback((x: number, y: number, targetScale: number) => {
    if (targetScale <= 1.01) return { x: 0, y: 0 };
    const stage = stageRef.current;
    const img = imgRef.current;
    const baseW = img?.clientWidth || stage?.clientWidth || 320;
    const baseH = img?.clientHeight || stage?.clientHeight || 320;
    const stageW = stage?.clientWidth || baseW;
    const stageH = stage?.clientHeight || baseH;

    const maxX = Math.max(0, (baseW * targetScale - stageW) / 2 + 40);
    const maxY = Math.max(0, (baseH * targetScale - stageH) / 2 + 40);

    return {
      x: clamp(x, -maxX, maxX),
      y: clamp(y, -maxY, maxY),
    };
  }, []);

  const resetZoom = useCallback(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
    setSwipeDrag({ x: 0, y: 0 });
    scaleRef.current = 1;
    offsetRef.current = { x: 0, y: 0 };
  }, []);

  // Reset zoom whenever image changes or modal opens/closes
  useEffect(() => {
    resetZoom();
  }, [currentIndex, open, resetZoom]);

  // Lock body scroll while lightbox is open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  // Auto-scroll active thumbnail into view
  useEffect(() => {
    if (!open || !thumbsRef.current) return;
    const activeThumb = thumbsRef.current.children[currentIndex] as HTMLElement | undefined;
    activeThumb?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [currentIndex, open]);

  const goPrev = useCallback(() => {
    if (images.length <= 1) return;
    const nextIdx = currentIndex > 0 ? currentIndex - 1 : images.length - 1;
    onIndexChange(nextIdx);
  }, [currentIndex, images.length, onIndexChange]);

  const goNext = useCallback(() => {
    if (images.length <= 1) return;
    const nextIdx = currentIndex < images.length - 1 ? currentIndex + 1 : 0;
    onIndexChange(nextIdx);
  }, [currentIndex, images.length, onIndexChange]);

  const zoomToScale = useCallback(
    (nextScale: number, focalClientX?: number, focalClientY?: number) => {
      const clamped = clamp(Number(nextScale.toFixed(2)), MIN_SCALE, MAX_SCALE);
      if (clamped <= 1.02) {
        resetZoom();
        return;
      }

      if (
        typeof focalClientX === "number" &&
        typeof focalClientY === "number" &&
        stageRef.current
      ) {
        const rect = stageRef.current.getBoundingClientRect();
        const cx = focalClientX - (rect.left + rect.width / 2);
        const cy = focalClientY - (rect.top + rect.height / 2);
        const prevScale = scaleRef.current;
        const ratio = clamped / prevScale;
        const nextX = cx - (cx - offsetRef.current.x) * ratio;
        const nextY = cy - (cy - offsetRef.current.y) * ratio;
        const bounded = clampOffset(nextX, nextY, clamped);
        setScale(clamped);
        setOffset(bounded);
        scaleRef.current = clamped;
        offsetRef.current = bounded;
      } else {
        const bounded = clampOffset(offsetRef.current.x, offsetRef.current.y, clamped);
        setScale(clamped);
        setOffset(bounded);
        scaleRef.current = clamped;
        offsetRef.current = bounded;
      }
    },
    [clampOffset, resetZoom]
  );

  const handleZoomIn = useCallback(() => {
    const nextStep = ZOOM_STEPS.find((s) => s > scaleRef.current + 0.1) ?? MAX_SCALE;
    zoomToScale(nextStep);
  }, [zoomToScale]);

  const handleZoomOut = useCallback(() => {
    const prevSteps = ZOOM_STEPS.filter((s) => s < scaleRef.current - 0.1);
    const prevStep = prevSteps.length > 0 ? prevSteps[prevSteps.length - 1] : MIN_SCALE;
    zoomToScale(prevStep);
  }, [zoomToScale]);

  // Keyboard shortcuts (Escape, Arrows, +, -, 0)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft") goPrev();
      else if (e.key === "ArrowRight") goNext();
      else if (e.key === "+" || e.key === "=") handleZoomIn();
      else if (e.key === "-") handleZoomOut();
      else if (e.key === "0") resetZoom();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, goPrev, goNext, handleZoomIn, handleZoomOut, resetZoom]);

  // Desktop non-passive wheel zoom
  useEffect(() => {
    if (!open) return;
    const el = stageRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = -e.deltaY * 0.0025;
      const next = clamp(scaleRef.current + delta * scaleRef.current, MIN_SCALE, MAX_SCALE);
      zoomToScale(next, e.clientX, e.clientY);
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [open, zoomToScale]);

  // ── Touch Handlers (Pinch-to-Zoom, Pan, Double-Tap, Gallery Swipe) ──
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const dist = getTouchDistance(e.touches[0], e.touches[1]);
      const mid = getTouchMidpoint(e.touches[0], e.touches[1]);
      setIsDragging(true);
      setSwipeDrag({ x: 0, y: 0 });
      gestureRef.current = {
        mode: "pinch",
        startScale: scaleRef.current,
        startDistance: dist,
        startMidpoint: mid,
        startOffset: { ...offsetRef.current },
        startPointer: mid,
        moved: true,
      };
      return;
    }

    if (e.touches.length === 1) {
      const touch = e.touches[0];
      const now = Date.now();
      const dt = now - lastTapRef.current.time;
      const distFromLast = Math.hypot(
        touch.clientX - lastTapRef.current.x,
        touch.clientY - lastTapRef.current.y
      );

      // Double-tap toggles 1x <-> 2.5x right at the tapped location
      if (dt < 300 && distFromLast < 36) {
        lastTapRef.current = { time: 0, x: 0, y: 0 };
        gestureRef.current.mode = "none";
        if (scaleRef.current > 1.1) {
          resetZoom();
        } else {
          zoomToScale(2.5, touch.clientX, touch.clientY);
        }
        return;
      }

      lastTapRef.current = { time: now, x: touch.clientX, y: touch.clientY };
      setIsDragging(true);
      gestureRef.current = {
        mode: scaleRef.current > 1.05 ? "pan" : "swipe",
        startScale: scaleRef.current,
        startDistance: 0,
        startMidpoint: { x: touch.clientX, y: touch.clientY },
        startOffset: { ...offsetRef.current },
        startPointer: { x: touch.clientX, y: touch.clientY },
        moved: false,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const g = gestureRef.current;

    if (e.touches.length === 2 && g.mode === "pinch" && g.startDistance > 0) {
      const dist = getTouchDistance(e.touches[0], e.touches[1]);
      const mid = getTouchMidpoint(e.touches[0], e.touches[1]);
      const nextScale = clamp(g.startScale * (dist / g.startDistance), MIN_SCALE, MAX_SCALE);

      if (stageRef.current) {
        const rect = stageRef.current.getBoundingClientRect();
        const startRelX = g.startMidpoint.x - (rect.left + rect.width / 2);
        const startRelY = g.startMidpoint.y - (rect.top + rect.height / 2);
        const currRelX = mid.x - (rect.left + rect.width / 2);
        const currRelY = mid.y - (rect.top + rect.height / 2);

        const ratio = nextScale / g.startScale;
        const rawX = currRelX - (startRelX - g.startOffset.x) * ratio;
        const rawY = currRelY - (startRelY - g.startOffset.y) * ratio;
        const bounded = clampOffset(rawX, rawY, nextScale);

        setScale(nextScale);
        setOffset(bounded);
        scaleRef.current = nextScale;
        offsetRef.current = bounded;
      }
      return;
    }

    if (e.touches.length === 1) {
      const touch = e.touches[0];
      const dx = touch.clientX - g.startPointer.x;
      const dy = touch.clientY - g.startPointer.y;
      if (Math.hypot(dx, dy) > 6) {
        g.moved = true;
      }

      if (g.mode === "pan") {
        const bounded = clampOffset(g.startOffset.x + dx, g.startOffset.y + dy, scaleRef.current);
        setOffset(bounded);
        offsetRef.current = bounded;
      } else if (g.mode === "swipe") {
        setSwipeDrag({ x: dx, y: dy });
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const g = gestureRef.current;

    // Smooth handoff when lifting 1 finger from a 2-finger pinch
    if (e.touches.length === 1) {
      const remaining = e.touches[0];
      gestureRef.current = {
        mode: scaleRef.current > 1.05 ? "pan" : "none",
        startScale: scaleRef.current,
        startDistance: 0,
        startMidpoint: { x: remaining.clientX, y: remaining.clientY },
        startOffset: { ...offsetRef.current },
        startPointer: { x: remaining.clientX, y: remaining.clientY },
        moved: true,
      };
      return;
    }

    setIsDragging(false);

    if (g.mode === "pinch" && scaleRef.current < 1.06) {
      resetZoom();
    } else if (g.mode === "swipe" && g.moved) {
      const absX = Math.abs(swipeDrag.x);
      const absY = Math.abs(swipeDrag.y);

      if (absY > 95 && absY > absX * 1.25 && swipeDrag.y > 0) {
        // Pull down to close like native phone gallery
        setSwipeDrag({ x: 0, y: 0 });
        onClose();
      } else if (images.length > 1 && absX > 55 && absX > absY) {
        setSwipeDrag({ x: 0, y: 0 });
        if (swipeDrag.x < 0) goNext();
        else goPrev();
      } else {
        setSwipeDrag({ x: 0, y: 0 });
      }
    } else {
      setSwipeDrag({ x: 0, y: 0 });
    }

    gestureRef.current.mode = "none";
  };

  // ── Desktop Mouse Drag (when zoomed) & Double-Click ──
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || scaleRef.current <= 1.05) return;
    e.preventDefault();
    setIsDragging(true);
    gestureRef.current = {
      mode: "pan",
      startScale: scaleRef.current,
      startDistance: 0,
      startMidpoint: { x: e.clientX, y: e.clientY },
      startOffset: { ...offsetRef.current },
      startPointer: { x: e.clientX, y: e.clientY },
      moved: false,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (g.mode !== "pan") return;
    const dx = e.clientX - g.startPointer.x;
    const dy = e.clientY - g.startPointer.y;
    if (Math.hypot(dx, dy) > 4) g.moved = true;
    const bounded = clampOffset(g.startOffset.x + dx, g.startOffset.y + dy, scaleRef.current);
    setOffset(bounded);
    offsetRef.current = bounded;
  };

  const handleMouseUp = () => {
    if (gestureRef.current.mode === "pan") {
      gestureRef.current.mode = "none";
      setIsDragging(false);
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (scaleRef.current > 1.1) {
      resetZoom();
    } else {
      zoomToScale(2.5, e.clientX, e.clientY);
    }
  };

  if (!mounted || images.length === 0) return null;

  const safeIndex = clamp(currentIndex, 0, images.length - 1);
  const currentImg = images[safeIndex];
  const zoomPercent = Math.round(scale * 100);
  const pullCloseOpacity =
    swipeDrag.y > 0 ? clamp(1 - swipeDrag.y / 320, 0.45, 1) : 1;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[999] flex flex-col select-none"
          style={{
            backgroundColor: `rgba(8, 9, 12, ${0.96 * pullCloseOpacity})`,
            backdropFilter: "blur(12px)",
          }}
          role="dialog"
          aria-modal="true"
          aria-label={`${productName} image gallery`}
        >
          {/* ── Top Gallery Toolbar ── */}
          <div className="relative z-20 flex items-center justify-between gap-2 px-3 sm:px-6 py-3 sm:py-4 border-b border-white/10 bg-black/40">
            <div className="min-w-0 flex items-center gap-2.5">
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-white/12 text-white text-xs font-bold tabular-nums shrink-0">
                {safeIndex + 1} / {images.length}
              </span>
              <p className="text-white/80 text-xs sm:text-sm font-medium truncate hidden xs:block">
                {productName}
              </p>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Zoom Out */}
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={scale <= MIN_SCALE}
                aria-label="Zoom out"
                title="Zoom out (-)"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 text-white flex items-center justify-center transition-all disabled:opacity-35 cursor-pointer"
              >
                <ZoomOut size={18} />
              </button>

              {/* Zoom % / Reset */}
              <button
                type="button"
                onClick={resetZoom}
                disabled={scale <= MIN_SCALE}
                aria-label="Reset zoom"
                title="Reset zoom (0)"
                className="h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 text-white text-xs font-bold tabular-nums flex items-center gap-1 transition-all disabled:opacity-60 cursor-pointer"
              >
                <span>{zoomPercent}%</span>
                {scale > MIN_SCALE && <RotateCcw size={12} className="opacity-80" />}
              </button>

              {/* Zoom In */}
              <button
                type="button"
                onClick={handleZoomIn}
                disabled={scale >= MAX_SCALE}
                aria-label="Zoom in"
                title="Zoom in (+)"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 text-white flex items-center justify-center transition-all disabled:opacity-35 cursor-pointer"
              >
                <ZoomIn size={18} />
              </button>

              <div className="w-px h-5 bg-white/15 mx-0.5" />

              {/* Close */}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close gallery"
                title="Close (Esc)"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white text-black hover:bg-gray-200 active:scale-95 flex items-center justify-center transition-all cursor-pointer shadow-sm"
              >
                <X size={19} strokeWidth={2.5} />
              </button>
            </div>
          </div>

          {/* ── Main Interactive Zoom Stage ── */}
          <div
            ref={stageRef}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={handleTouchEnd}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onDoubleClick={handleDoubleClick}
            className={cn(
              "relative flex-1 w-full overflow-hidden flex items-center justify-center touch-none",
              scale > 1.05
                ? isDragging
                  ? "cursor-grabbing"
                  : "cursor-grab"
                : "cursor-zoom-in"
            )}
          >
            {/* Prev / Next Gallery Arrows (when > 1 image) */}
            {images.length > 1 && scale <= 1.05 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    goPrev();
                  }}
                  aria-label="Previous image"
                  className="absolute left-2.5 sm:left-5 top-1/2 -translate-y-1/2 z-20 w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-white/12 hover:bg-white/25 backdrop-blur-md border border-white/15 text-white flex items-center justify-center transition-all active:scale-90 cursor-pointer"
                >
                  <ChevronLeft size={22} />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    goNext();
                  }}
                  aria-label="Next image"
                  className="absolute right-2.5 sm:right-5 top-1/2 -translate-y-1/2 z-20 w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-white/12 hover:bg-white/25 backdrop-blur-md border border-white/15 text-white flex items-center justify-center transition-all active:scale-90 cursor-pointer"
                >
                  <ChevronRight size={22} />
                </button>
              </>
            )}

            {/* Image with crisp white canvas & hardware-accelerated zoom/pan */}
            <div
              onClick={(e) => {
                if (
                  e.target === e.currentTarget &&
                  scaleRef.current <= 1.05 &&
                  !gestureRef.current.moved
                ) {
                  onClose();
                }
              }}
              className="flex items-center justify-center w-full h-full p-4 sm:p-8"
              style={{
                transform: `translate3d(${offset.x + swipeDrag.x}px, ${
                  offset.y + swipeDrag.y
                }px, 0) scale(${scale})`,
                transition: isDragging ? "none" : "transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)",
                willChange: "transform",
              }}
            >
              <img
                ref={imgRef}
                key={currentImg}
                src={currentImg}
                alt={`${productName} — Photo ${safeIndex + 1}`}
                draggable={false}
                onClick={(e) => e.stopPropagation()}
                className="max-w-full max-h-[72dvh] sm:max-h-[78dvh] w-auto h-auto object-contain rounded-2xl bg-white p-2 sm:p-4 shadow-2xl select-none"
              />
            </div>

            {/* Subtle Gesture Helper Caption */}
            {scale <= 1.02 && (
              <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/55 border border-white/10 text-[11px] text-white/75 font-medium whitespace-nowrap">
                Pinch, double-tap, or use + / − to zoom
              </div>
            )}
          </div>

          {/* ── Bottom Thumbnail Filmstrip (when > 1 image) ── */}
          {images.length > 1 && (
            <div className="relative z-20 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-white/10 bg-black/50">
              <div
                ref={thumbsRef}
                className="flex items-center justify-center gap-2 overflow-x-auto no-scrollbar max-w-2xl mx-auto py-0.5"
              >
                {images.map((imgUrl, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onIndexChange(idx)}
                    aria-label={`View photo ${idx + 1}`}
                    className={cn(
                      "flex-shrink-0 w-13 h-13 sm:w-14 sm:h-14 rounded-xl bg-white p-1.5 overflow-hidden border-2 transition-all cursor-pointer",
                      idx === safeIndex
                        ? "border-white scale-105 opacity-100 shadow-lg"
                        : "border-transparent opacity-45 hover:opacity-85"
                    )}
                  >
                    <img
                      src={imgUrl}
                      alt={`Thumbnail ${idx + 1}`}
                      className="w-full h-full object-contain"
                    />
                  </button>
                ))}
              </div>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
