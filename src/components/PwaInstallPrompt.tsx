"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Download,
  Smartphone,
  X,
  Share,
  PlusSquare,
  MoreVertical,
  Monitor,
  CheckCircle2,
} from "lucide-react";
import { usePwaInstall, type PwaAppKind } from "@/hooks/usePwaInstall";
import { cn } from "@/lib/utils";

interface PwaInstallModalProps {
  open: boolean;
  onClose: () => void;
  onAlreadyInstalled: () => void;
  app: PwaAppKind;
  platform: { isIOS: boolean; isAndroid: boolean; isDesktop: boolean };
}

function PwaManualGuideModal({
  open,
  onClose,
  onAlreadyInstalled,
  app,
  platform,
}: PwaInstallModalProps) {
  const isAdmin = app === "admin";
  const appName = isAdmin ? "Afra Tech Admin" : "Afra Tech Point";
  const iconSrc = isAdmin ? "/icons/admin-icon-192.png?v=2" : "/icons/shop-icon-192.png";

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[600] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/55 backdrop-blur-xs"
          />

          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ duration: 0.2 }}
            className={cn(
              "relative w-full max-w-md max-h-[85dvh] overflow-y-auto rounded-3xl shadow-2xl border",
              isAdmin
                ? "bg-[#111318] border-white/10 text-white"
                : "bg-white border-gray-200 text-gray-900"
            )}
          >
            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <img
                    src={iconSrc}
                    alt={appName}
                    className={cn(
                      "w-12 h-12 rounded-2xl shrink-0 shadow-sm border",
                      isAdmin ? "border-white/15" : "border-gray-200"
                    )}
                  />
                  <div>
                    <h3 className="text-base font-bold leading-tight">Install {appName}</h3>
                    <p
                      className={cn(
                        "text-xs mt-0.5",
                        isAdmin ? "text-gray-400" : "text-gray-500"
                      )}
                    >
                      Run as a standalone app on your device
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close install instructions"
                  className={cn(
                    "w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer transition-colors shrink-0",
                    isAdmin
                      ? "bg-white/10 hover:bg-white/15 text-gray-300"
                      : "bg-gray-100 hover:bg-gray-200 text-gray-500"
                  )}
                >
                  <X size={16} />
                </button>
              </div>

              {platform.isIOS ? (
                <div
                  className={cn(
                    "rounded-2xl p-4 space-y-3 text-xs leading-relaxed border",
                    isAdmin
                      ? "bg-white/5 border-white/10 text-gray-200"
                      : "bg-gray-50 border-gray-100 text-gray-700"
                  )}
                >
                  <p className="font-bold text-[11px] uppercase tracking-wider opacity-70">
                    iPhone & iPad (Safari)
                  </p>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-blue-600 text-white font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </span>
                    <p>
                      Tap the{" "}
                      <span className="inline-flex items-center gap-1 font-bold px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-500">
                        <Share size={12} /> Share
                      </span>{" "}
                      button at the bottom of Safari.
                    </p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-blue-600 text-white font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </span>
                    <p>
                      Scroll down and tap{" "}
                      <span className="inline-flex items-center gap-1 font-bold">
                        <PlusSquare size={12} /> Add to Home Screen
                      </span>
                      .
                    </p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-blue-600 text-white font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                      3
                    </span>
                    <p>
                      Tap <strong>Add</strong> at the top right — <strong>{appName}</strong> will
                      appear on your home screen!
                    </p>
                  </div>
                </div>
              ) : platform.isAndroid ? (
                <div
                  className={cn(
                    "rounded-2xl p-4 space-y-3 text-xs leading-relaxed border",
                    isAdmin
                      ? "bg-white/5 border-white/10 text-gray-200"
                      : "bg-gray-50 border-gray-100 text-gray-700"
                  )}
                >
                  <p className="font-bold text-[11px] uppercase tracking-wider opacity-70">
                    Android (Chrome / Edge / Samsung Internet)
                  </p>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-emerald-600 text-white font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </span>
                    <p>
                      Tap the browser menu{" "}
                      <span className="inline-flex items-center font-bold">
                        <MoreVertical size={13} />
                      </span>{" "}
                      at the top right corner.
                    </p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-emerald-600 text-white font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </span>
                    <p>
                      Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                    </p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-emerald-600 text-white font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                      3
                    </span>
                    <p>
                      Tap <strong>Install</strong> to add <strong>{appName}</strong> to your phone
                      like a native app.
                    </p>
                  </div>
                </div>
              ) : (
                <div
                  className={cn(
                    "rounded-2xl p-4 space-y-3 text-xs leading-relaxed border",
                    isAdmin
                      ? "bg-white/5 border-white/10 text-gray-200"
                      : "bg-gray-50 border-gray-100 text-gray-700"
                  )}
                >
                  <p className="font-bold text-[11px] uppercase tracking-wider opacity-70 flex items-center gap-1.5">
                    <Monitor size={13} /> Desktop / PC / Tablet (Chrome or Edge)
                  </p>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-black text-white font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5 border border-white/20">
                      1
                    </span>
                    <p>
                      Look at the right side of your browser address bar and click the{" "}
                      <strong>Install icon</strong> (monitor with download arrow).
                    </p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-black text-white font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5 border border-white/20">
                      2
                    </span>
                    <p>
                      Or open browser menu (<strong>⋮</strong>) →{" "}
                      <strong>Cast, save, and share</strong> → <strong>Install {appName}</strong>.
                    </p>
                  </div>
                </div>
              )}

              {isAdmin && (
                <p className="text-[11px] text-gray-400 flex items-center gap-1.5">
                  <CheckCircle2 size={13} className="text-[#ccff00] shrink-0" />
                  Installs as a separate <strong>Afra Tech Admin</strong> app with its own icon.
                </p>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={onAlreadyInstalled}
                  className={cn(
                    "flex-1 h-10 rounded-xl text-xs font-semibold border transition-colors cursor-pointer",
                    isAdmin
                      ? "border-white/15 text-gray-300 hover:bg-white/10"
                      : "border-gray-200 text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                  )}
                >
                  Already Installed
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className={cn(
                    "flex-1 h-10 rounded-xl text-xs font-bold transition-colors cursor-pointer",
                    isAdmin
                      ? "bg-[#ccff00] text-black hover:bg-[#d9ff33]"
                      : "bg-black text-white hover:bg-gray-800"
                  )}
                >
                  Got it
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/**
 * Floating "Install on your device" prompt shown ONLY when the app is actually installable
 * and NOT already installed on the user's device.
 */
export function PwaInstallPrompt({ app }: { app: PwaAppKind }) {
  const {
    isInstallableNow,
    bannerVisible,
    showManualGuide,
    setShowManualGuide,
    installing,
    platform,
    dismissBanner,
    markAsInstalled,
    triggerInstall,
  } = usePwaInstall(app);

  if (!isInstallableNow) return null;

  const isAdmin = app === "admin";
  const iconSrc = isAdmin ? "/icons/admin-icon-192.png?v=2" : "/icons/shop-icon-192.png";

  return (
    <>
      <AnimatePresence>
        {bannerVisible && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ duration: 0.22 }}
            className={cn(
              "fixed z-[450] left-3 right-3 sm:left-auto sm:right-5 sm:w-[360px]",
              isAdmin ? "bottom-4" : "bottom-[82px] md:bottom-5"
            )}
          >
            <div
              className={cn(
                "rounded-2xl p-3.5 shadow-[0_14px_40px_-10px_rgba(0,0,0,0.28)] border backdrop-blur-md flex items-center gap-3",
                isAdmin
                  ? "bg-[#111318]/95 border-white/15 text-white"
                  : "bg-white/95 border-gray-200 text-gray-900"
              )}
            >
              <img
                src={iconSrc}
                alt={isAdmin ? "Afra Tech Admin" : "Afra Tech Point"}
                className={cn(
                  "w-11 h-11 rounded-xl shrink-0 border shadow-xs",
                  isAdmin ? "border-white/15" : "border-gray-200"
                )}
              />

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-bold leading-tight truncate">
                    {isAdmin ? "Install Admin App" : "Install on your device"}
                  </p>
                  {isAdmin && (
                    <span className="px-1.5 py-0.5 rounded bg-[#ccff00]/20 text-[#ccff00] text-[9px] font-black uppercase tracking-wider shrink-0">
                      App
                    </span>
                  )}
                </div>
                <p
                  className={cn(
                    "text-[11px] leading-snug mt-0.5 line-clamp-2",
                    isAdmin ? "text-gray-400" : "text-gray-500"
                  )}
                >
                  {isAdmin
                    ? "Install Afra Tech Admin as a standalone app on your phone or PC."
                    : "Install Afra Tech Point for a faster, native app experience."}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={installing}
                  onClick={triggerInstall}
                  className={cn(
                    "h-8.5 px-3 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer disabled:opacity-60",
                    isAdmin
                      ? "bg-[#ccff00] text-black hover:bg-[#d9ff33]"
                      : "bg-black text-white hover:bg-gray-800"
                  )}
                >
                  <Download size={13} />
                  <span>{installing ? "…" : "Install"}</span>
                </button>
                <button
                  type="button"
                  onClick={dismissBanner}
                  aria-label="Dismiss install prompt"
                  className={cn(
                    "w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer",
                    isAdmin
                      ? "text-gray-400 hover:text-white hover:bg-white/10"
                      : "text-gray-400 hover:text-gray-800 hover:bg-gray-100"
                  )}
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <PwaManualGuideModal
        open={showManualGuide}
        onClose={() => setShowManualGuide(false)}
        onAlreadyInstalled={markAsInstalled}
        app={app}
        platform={platform}
      />
    </>
  );
}

/**
 * Compact header/sidebar button shown ONLY when this PWA is installable and not already installed.
 */
export function PwaInstallButton({
  app,
  variant = "pill",
  className,
}: {
  app: PwaAppKind;
  variant?: "pill" | "icon" | "sidebar";
  className?: string;
}) {
  const {
    isInstallableNow,
    installing,
    showManualGuide,
    setShowManualGuide,
    platform,
    markAsInstalled,
    triggerInstall,
  } = usePwaInstall(app);

  if (!isInstallableNow) return null;

  const isAdmin = app === "admin";

  return (
    <>
      {variant === "sidebar" ? (
        <button
          type="button"
          disabled={installing}
          onClick={triggerInstall}
          className={cn(
            "w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-gray-950 hover:bg-black text-white text-xs font-bold transition-all cursor-pointer shadow-sm",
            className
          )}
        >
          <span className="w-6 h-6 rounded-lg bg-[#ccff00] text-black flex items-center justify-center shrink-0">
            <Smartphone size={13} />
          </span>
          <span className="flex-1 text-left truncate">Install Admin App</span>
          <Download size={13} className="text-[#ccff00] shrink-0" />
        </button>
      ) : variant === "icon" ? (
        <button
          type="button"
          disabled={installing}
          onClick={triggerInstall}
          title={isAdmin ? "Install Afra Tech Admin App" : "Install App on your device"}
          aria-label={isAdmin ? "Install Afra Tech Admin App" : "Install App on your device"}
          className={cn(
            "p-2.5 rounded-full bg-gray-100/80 hover:bg-gray-200 text-gray-900 transition-all active:scale-95 cursor-pointer",
            className
          )}
        >
          <Download size={17} strokeWidth={2.3} />
        </button>
      ) : (
        <button
          type="button"
          disabled={installing}
          onClick={triggerInstall}
          title={isAdmin ? "Install Afra Tech Admin App" : "Install Afra Tech Point App"}
          className={cn(
            "h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer active:scale-95",
            isAdmin
              ? "bg-gray-950 border-gray-950 text-white hover:bg-black"
              : "bg-gray-100/80 border-transparent hover:bg-gray-200 text-gray-900 rounded-full",
            className
          )}
        >
          <Download size={14} className={isAdmin ? "text-[#ccff00]" : undefined} />
          <span className="hidden sm:inline">
            {isAdmin ? "Install Admin App" : "Install App"}
          </span>
        </button>
      )}

      <PwaManualGuideModal
        open={showManualGuide}
        onClose={() => setShowManualGuide(false)}
        onAlreadyInstalled={markAsInstalled}
        app={app}
        platform={platform}
      />
    </>
  );
}
