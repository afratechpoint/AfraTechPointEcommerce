"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { signInWithToken } from "@/lib/firebase/auth";
import PremiumSpinner from "@/components/PremiumSpinner";
import OtpInput from "@/components/auth/OtpInput";

export interface GoogleOnboardingSession {
  email: string;
  name: string;
  resendToken: string;
  reusedExistingOtp?: boolean;
  cooldownRemainingSeconds?: number;
  message?: string;
}

interface GoogleOnboardingFlowProps {
  session: GoogleOnboardingSession;
  backLabel: string;
  onCancel: () => void;
  onCompleted: () => void;
}

export default function GoogleOnboardingFlow({
  session,
  backLabel,
  onCancel,
  onCompleted,
}: GoogleOnboardingFlowProps) {
  const [stage, setStage] = useState<"otp" | "password">("otp");
  const [otp, setOtp] = useState<string[]>(["", "", "", "", "", ""]);
  const [resendCountdown, setResendCountdown] = useState<number>(
    Math.max(0, session.cooldownRemainingSeconds ?? 60)
  );
  const [isResending, setIsResending] = useState(false);

  const [setupToken, setSetupToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState(
    session.message ||
      `A 6-digit verification code has been sent to ${session.email}.`
  );

  const passwordInputRef = useRef<HTMLInputElement | null>(null);
  const verifyingOtpRef = useRef(false);

  useEffect(() => {
    if (stage === "password") {
      setTimeout(() => passwordInputRef.current?.focus(), 100);
    }
  }, [stage]);

  useEffect(() => {
    if (stage !== "otp" || resendCountdown <= 0) return;
    const timer = setInterval(() => {
      setResendCountdown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [stage, resendCountdown]);

  const submitVerifyOtp = async (overrideCode?: string) => {
    if (verifyingOtpRef.current) return;
    const otpCode = (overrideCode ?? otp.join("")).replace(/\D/g, "");
    if (otpCode.length !== 6) {
      setError("Please enter the complete 6-digit verification code.");
      return;
    }

    verifyingOtpRef.current = true;
    setError("");
    setSuccessMsg("");
    setIsSubmitting(true);

    try {
      const res = await fetch("/api/auth/google/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: session.email,
          otp: otpCode,
          resendToken: session.resendToken,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Verification failed. Please check the code and try again.");
        return;
      }

      setSetupToken(data.setupToken || "");
      setSuccessMsg("Gmail verified! Now set your account password to finish opening your account.");
      setStage("password");
    } catch {
      setError("Network error. Please check your internet connection.");
    } finally {
      verifyingOtpRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitVerifyOtp();
  };

  const handleResendOtp = async () => {
    if (resendCountdown > 0 || isResending) return;
    setError("");
    setSuccessMsg("");
    setIsResending(true);

    try {
      const res = await fetch("/api/auth/google/resend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: session.email,
          resendToken: session.resendToken,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Failed to resend verification code.");
        return;
      }

      setOtp(["", "", "", "", "", ""]);
      setResendCountdown(60);
      setSuccessMsg(data.message || `A new verification code has been sent to ${session.email}.`);
    } catch {
      setError("Failed to resend verification code. Please try again.");
    } finally {
      setIsResending(false);
    }
  };

  const handleCompleteSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/auth/google/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: session.email,
          setupToken,
          password,
          confirmPassword,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not complete account setup. Please try again.");
        return;
      }

      if (data.customToken) {
        await signInWithToken(data.customToken);
      }
      onCompleted();
    } catch {
      setError("Network error while creating your account. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <motion.div
      key={stage}
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.28 }}
    >
      <button
        type="button"
        onClick={onCancel}
        disabled={isSubmitting}
        className="inline-flex items-center gap-2 text-xs font-semibold text-gray-500 hover:text-black mb-5 transition-colors disabled:opacity-50"
      >
        <ArrowLeft size={14} />
        {backLabel}
      </button>

      {/* 2-Step Progress Indicator */}
      <div className="flex items-center gap-2 mb-6">
        <div
          className={`flex-1 flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-all ${
            stage === "otp"
              ? "bg-black text-white border-black"
              : "bg-emerald-50 text-emerald-700 border-emerald-200"
          }`}
        >
          {stage === "password" ? (
            <CheckCircle2 size={14} className="shrink-0" />
          ) : (
            <span className="w-4 h-4 rounded-full bg-white/20 text-[10px] font-bold flex items-center justify-center shrink-0">
              1
            </span>
          )}
          <span className="truncate">Verify Gmail OTP</span>
        </div>

        <div className="w-4 h-px bg-gray-200 shrink-0" />

        <div
          className={`flex-1 flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-all ${
            stage === "password"
              ? "bg-black text-white border-black"
              : "bg-gray-50 text-gray-400 border-gray-200"
          }`}
        >
          <span
            className={`w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${
              stage === "password" ? "bg-white/20 text-white" : "bg-gray-200 text-gray-500"
            }`}
          >
            2
          </span>
          <span className="truncate">Set Password</span>
        </div>
      </div>

      {/* Header */}
      <div className="text-center mb-7">
        <div className="w-16 h-16 bg-black text-white rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-gray-200">
          {stage === "otp" ? (
            <ShieldCheck className="w-8 h-8 text-white" />
          ) : (
            <KeyRound className="w-8 h-8 text-white" />
          )}
        </div>
        <h1 className="text-3xl font-black text-gray-900 tracking-tight mb-2">
          {stage === "otp" ? "Verify Your Gmail" : "Set Your Password"}
        </h1>
        {stage === "otp" ? (
          <p className="text-gray-500 text-sm leading-relaxed max-w-sm mx-auto">
            We&apos;ve sent a 6-digit verification code to{" "}
            <span className="font-bold text-gray-900">{session.email}</span>. Verify your Gmail and
            set a password to open your account.
          </p>
        ) : (
          <p className="text-gray-500 text-sm leading-relaxed max-w-sm mx-auto">
            Create a password for <span className="font-bold text-gray-900">{session.email}</span>.
            Your account will open once your password is set so you can log in with Email &amp;
            Password or Google anytime.
          </p>
        )}
      </div>

      {/* Error / Success Notifications */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="flex items-center gap-2.5 p-3.5 mb-5 bg-red-50 border border-red-100 rounded-xl text-red-600 text-sm font-medium overflow-hidden"
          >
            <AlertCircle size={16} className="shrink-0" />
            <span>{error}</span>
          </motion.div>
        )}
        {successMsg && !error && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="flex items-center gap-2.5 p-3.5 mb-5 bg-green-50 border border-green-100 rounded-xl text-green-700 text-sm font-medium overflow-hidden"
          >
            <CheckCircle2 size={16} className="shrink-0" />
            <span>{successMsg}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {stage === "otp" ? (
        <form onSubmit={handleVerifyOtp} className="space-y-6">
          <OtpInput
            value={otp}
            onChange={setOtp}
            onComplete={(code) => {
              void submitVerifyOtp(code);
            }}
            disabled={isSubmitting}
          />

          <button
            type="submit"
            disabled={isSubmitting || otp.join("").length !== 6}
            className="w-full h-12 bg-black text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 hover:bg-gray-900 active:scale-[0.98] transition-all disabled:opacity-50 shadow-md shadow-gray-200"
          >
            {isSubmitting ? (
              <PremiumSpinner size="sm" light />
            ) : (
              <>
                <span>Verify Code &amp; Continue</span>
                <ArrowRight size={16} />
              </>
            )}
          </button>

          <div className="text-center pt-1">
            {resendCountdown > 0 ? (
              <p className="text-xs text-gray-400 font-medium">
                Resend code in <span className="font-bold text-gray-700">{resendCountdown}s</span>
              </p>
            ) : (
              <button
                type="button"
                onClick={handleResendOtp}
                disabled={isResending}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-black hover:underline disabled:opacity-50"
              >
                <RefreshCw size={13} className={isResending ? "animate-spin" : ""} />
                {isResending ? "Sending..." : "Didn't receive the code? Resend"}
              </button>
            )}
          </div>
        </form>
      ) : (
        <form onSubmit={handleCompleteSetup} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1.5">
              New Password
            </label>
            <div className="relative">
              <Lock
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
              />
              <input
                ref={passwordInputRef}
                required
                minLength={6}
                maxLength={128}
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min. 6 characters"
                className="w-full h-11 pl-10 pr-11 rounded-xl bg-gray-50 border border-gray-200 focus:border-black focus:bg-white outline-none transition-all text-sm text-gray-900 placeholder:text-gray-400"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-black transition-colors"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1.5">
              Confirm Password
            </label>
            <div className="relative">
              <Lock
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
              />
              <input
                required
                minLength={6}
                maxLength={128}
                type={showPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
                className="w-full h-11 pl-10 pr-4 rounded-xl bg-gray-50 border border-gray-200 focus:border-black focus:bg-white outline-none transition-all text-sm text-gray-900 placeholder:text-gray-400"
              />
            </div>
          </div>

          <p className="text-xs text-gray-400 leading-relaxed">
            Your account will only be activated once you save your password.
          </p>

          <button
            type="submit"
            disabled={isSubmitting || password.length < 6 || confirmPassword.length < 6}
            className="w-full h-12 bg-black text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 hover:bg-gray-900 active:scale-[0.98] transition-all disabled:opacity-50 shadow-md shadow-gray-200"
          >
            {isSubmitting ? (
              <PremiumSpinner size="sm" light />
            ) : (
              <>
                <span>Set Password &amp; Open Account</span>
                <ArrowRight size={16} />
              </>
            )}
          </button>
        </form>
      )}
    </motion.div>
  );
}
