"use client";

import React, { useEffect, useRef, useState } from "react";
import { ClipboardPaste } from "lucide-react";

interface OtpInputProps {
  value: string[];
  onChange: (next: string[]) => void;
  onComplete?: (code: string) => void;
  disabled?: boolean;
  autoFocus?: boolean;
}

export default function OtpInput({
  value,
  onChange,
  onComplete,
  disabled = false,
  autoFocus = true,
}: OtpInputProps) {
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const lastAutoSubmittedRef = useRef<string>("");
  const submitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pasteHint, setPasteHint] = useState<string>("");

  useEffect(() => {
    if (autoFocus) {
      const t = setTimeout(() => inputRefs.current[0]?.focus(), 80);
      return () => clearTimeout(t);
    }
  }, [autoFocus]);

  // Reset auto-submit guard whenever the user edits back below 6 digits
  useEffect(() => {
    const joined = value.join("");
    if (joined.length < 6) {
      lastAutoSubmittedRef.current = "";
    }
  }, [value]);

  useEffect(() => {
    return () => {
      if (submitTimerRef.current) clearTimeout(submitTimerRef.current);
    };
  }, []);

  const commitDigits = (next: string[], focusTarget?: number) => {
    onChange(next);
    setPasteHint("");

    const fullCode = next.join("");
    if (fullCode.length === 6) {
      // Blur active field on mobile so keyboard collapses cleanly while verifying
      inputRefs.current[5]?.blur();
      if (!disabled && onComplete && lastAutoSubmittedRef.current !== fullCode) {
        lastAutoSubmittedRef.current = fullCode;
        if (submitTimerRef.current) clearTimeout(submitTimerRef.current);
        submitTimerRef.current = setTimeout(() => {
          onComplete(fullCode);
        }, 70);
      }
      return;
    }

    if (typeof focusTarget === "number") {
      inputRefs.current[Math.max(0, Math.min(5, focusTarget))]?.focus();
    }
  };

  const extractOtpDigits = (rawText: string): string => {
    // 1. Prefer an exact standalone 6-digit OTP if pasted inside a sentence
    const exactSix = rawText.match(/(?:^|\D)(\d{6})(?:\D|$)/);
    if (exactSix?.[1]) return exactSix[1];

    // 2. Next prefer 6 digits separated by spaces or dashes (e.g. "3 8 6 2 4 9" or "386-249")
    const spacedSix = rawText.match(/(?:\d[\s-]*){6}/);
    if (spacedSix?.[0]) {
      const cleaned = spacedSix[0].replace(/\D/g, "");
      if (cleaned.length === 6) return cleaned;
    }

    // 3. Fallback for partial pastes
    return rawText.replace(/\D/g, "").slice(0, 6);
  };

  const applyPastedText = (rawText: string, startIndex: number): boolean => {
    const digits = extractOtpDigits(rawText);
    if (!digits) return false;

    const next = [...value];
    // If pasting a full or near-full code (4–6 digits), always populate from box 0
    // so users never fail even if their cursor was in a middle box.
    const origin = digits.length >= 4 || startIndex === 0 ? 0 : startIndex;
    if (origin === 0 && digits.length === 6) {
      for (let i = 0; i < 6; i++) {
        next[i] = digits[i] || "";
      }
    } else {
      for (let i = 0; i < digits.length && origin + i < 6; i++) {
        next[origin + i] = digits[i];
      }
    }

    commitDigits(next, Math.min(origin + digits.length, 5));
    return true;
  };

  const handleChange = (index: number, rawValue: string) => {
    if (disabled) return;

    const digits = rawValue.replace(/\D/g, "");

    if (digits.length === 0) {
      const next = [...value];
      next[index] = "";
      commitDigits(next);
      return;
    }

    if (digits.length === 1) {
      const next = [...value];
      next[index] = digits;
      commitDigits(next, index < 5 ? index + 1 : 5);
      return;
    }

    // Check if the user simply typed 1 new digit into a box that already contained 1 digit
    const existing = value[index];
    if (digits.length === 2 && existing && existing.length === 1) {
      const newlyTyped =
        digits[0] === existing ? digits[1] : digits[1] === existing ? digits[0] : digits[1];
      const next = [...value];
      next[index] = newlyTyped;
      commitDigits(next, index < 5 ? index + 1 : 5);
      return;
    }

    // Multi-digit input from mobile clipboard chip, OS SMS/email autofill, or paste fallback
    applyPastedText(digits, index);
  };

  const handlePaste = (index: number, e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    if (disabled) return;
    const text = e.clipboardData?.getData("text") || "";
    applyPastedText(text, index);
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;

    if (e.key === "Backspace") {
      if (value[index]) {
        e.preventDefault();
        const next = [...value];
        next[index] = "";
        commitDigits(next, index);
      } else if (index > 0) {
        e.preventDefault();
        const next = [...value];
        next[index - 1] = "";
        commitDigits(next, index - 1);
      }
      return;
    }

    if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < 5) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleClipboardButton = async () => {
    if (disabled) return;
    setPasteHint("");
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.readText) {
        const text = await navigator.clipboard.readText();
        const ok = applyPastedText(text, 0);
        if (!ok) {
          setPasteHint("No 6-digit code found in clipboard.");
          inputRefs.current[0]?.focus();
        }
        return;
      }
      setPasteHint("Long-press the first box and tap Paste.");
      inputRefs.current[0]?.focus();
    } catch {
      setPasteHint("Long-press the first box and tap Paste.");
      inputRefs.current[0]?.focus();
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex justify-between gap-2 sm:gap-2.5">
        {value.map((digit, idx) => (
          <input
            key={idx}
            ref={(el) => {
              inputRefs.current[idx] = el;
            }}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete={idx === 0 ? "one-time-code" : "off"}
            enterKeyHint="done"
            disabled={disabled}
            aria-label={`Verification code digit ${idx + 1}`}
            value={digit}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => handleChange(idx, e.target.value)}
            onPaste={(e) => handlePaste(idx, e)}
            onKeyDown={(e) => handleKeyDown(idx, e)}
            className="w-11 h-14 sm:w-14 sm:h-16 text-center text-2xl font-bold font-mono rounded-xl bg-gray-50 border-2 border-gray-200 focus:border-black focus:bg-white focus:outline-none transition-all shadow-sm disabled:opacity-60"
          />
        ))}
      </div>

      <div className="flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={handleClipboardButton}
          disabled={disabled}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-600 hover:text-black hover:bg-gray-100 border border-gray-200/80 transition-colors disabled:opacity-50"
        >
          <ClipboardPaste size={13} />
          <span>Paste code</span>
        </button>
      </div>

      {pasteHint && (
        <p className="text-center text-xs text-gray-500 font-medium">{pasteHint}</p>
      )}
    </div>
  );
}
