"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Smartphone,
  Tablet,
  Laptop,
  MapPin,
  LocateFixed,
  Globe,
  Clock,
  ShieldCheck,
  LogOut,
  RefreshCw,
  Trash2,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useRealtime } from "@/lib/realtime-client";
import { cn } from "@/lib/utils";
import type { UserSessionRecord } from "@/lib/security/sessions";

function formatRelativeTime(iso?: string | null): string {
  if (!iso) return "";
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return "Active now";
  if (diffSec < 60) return `${diffSec}s ago`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 86400 * 7) return `${Math.floor(diffSec / 86400)}d ago`;
  return new Date(ts).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatFullDateTime(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function DeviceIcon({
  type,
  active,
}: {
  type: UserSessionRecord["deviceType"];
  active?: boolean;
}) {
  const Icon = type === "mobile" ? Smartphone : type === "tablet" ? Tablet : Laptop;
  return (
    <div
      className={cn(
        "w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border",
        active
          ? "bg-gray-900 text-white border-gray-900"
          : "bg-gray-50 text-gray-600 border-gray-200"
      )}
    >
      <Icon size={20} />
    </div>
  );
}

export default function LoginActivityPanel({
  onActiveCountChange,
}: {
  onActiveCountChange?: (count: number) => void;
}) {
  const { user, currentSessionId, verifyExactDeviceLocation } = useAuth();
  const [sessions, setSessions] = useState<UserSessionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [locatingExact, setLocatingExact] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [confirmAllOpen, setConfirmAllOpen] = useState(false);
  const [revokingAll, setRevokingAll] = useState(false);
  const [clearingHistory, setClearingHistory] = useState(false);

  const countCallbackRef = useRef(onActiveCountChange);
  countCallbackRef.current = onActiveCountChange;

  const fetchSessions = useCallback(
    async (silent = false) => {
      if (!user) return;
      if (silent) setRefreshing(true);
      else setLoading(true);

      try {
        const token = await user.getIdToken();
        const res = await fetch("/api/account/sessions", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        if (res.ok) {
          const data = await res.json();
          const list: UserSessionRecord[] = Array.isArray(data.sessions) ? data.sessions : [];
          setSessions(list);
          countCallbackRef.current?.(list.filter((s) => s.status === "active").length);
        }
      } catch (err) {
        console.error("Failed to fetch login sessions:", err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user]
  );

  useEffect(() => {
    if (user) {
      fetchSessions(false);
    }
  }, [user, fetchSessions]);

  useRealtime("sessions", () => {
    fetchSessions(true);
  });

  const handleVerifyExactLocation = async () => {
    if (locatingExact) return;
    setLocatingExact(true);
    try {
      const result = await verifyExactDeviceLocation();
      if (result.ok) {
        toast.success(
          result.location
            ? `Exact location updated: ${result.location}`
            : "Exact location updated"
        );
        await fetchSessions(true);
      } else {
        toast.error(result.error || "Could not verify exact location.");
      }
    } finally {
      setLocatingExact(false);
    }
  };

  const handleRevokeSession = async (session: UserSessionRecord) => {
    if (!user || revokingId) return;
    setRevokingId(session.sessionId);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/account/sessions", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ sessionId: session.sessionId }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Failed to log out device.");
        return;
      }

      toast.success(`Logged out ${session.deviceName}`);
      await fetchSessions(true);
    } catch {
      toast.error("Network error while logging out device.");
    } finally {
      setRevokingId(null);
    }
  };

  const handleRevokeAllOthers = async () => {
    if (!user || !currentSessionId || revokingAll) return;
    setRevokingAll(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/account/sessions", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          revokeAllOthers: true,
          currentSessionId,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Could not log out other devices.");
        return;
      }

      setConfirmAllOpen(false);
      toast.success(
        data.revokedCount > 0
          ? `Logged out ${data.revokedCount} other device${data.revokedCount > 1 ? "s" : ""}`
          : "No other active devices found"
      );
      await fetchSessions(true);
    } catch {
      toast.error("Network error while logging out other devices.");
    } finally {
      setRevokingAll(false);
    }
  };

  const handleClearHistory = async () => {
    if (!user || clearingHistory) return;
    setClearingHistory(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/account/sessions", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ clearHistory: true }),
      });
      if (res.ok) {
        toast.success("Past login history cleared");
        await fetchSessions(true);
      }
    } catch {
      toast.error("Failed to clear login history.");
    } finally {
      setClearingHistory(false);
    }
  };

  const activeSessions = sessions
    .filter((s) => s.status === "active")
    .sort((a, b) => {
      if (a.sessionId === currentSessionId) return -1;
      if (b.sessionId === currentSessionId) return 1;
      return (
        new Date(b.lastActiveAt || b.createdAt).getTime() -
        new Date(a.lastActiveAt || a.createdAt).getTime()
      );
    });

  const otherActiveSessions = activeSessions.filter(
    (s) => s.sessionId !== currentSessionId
  );

  const pastSessions = sessions.filter((s) => s.status !== "active");

  if (loading && sessions.length === 0) {
    return (
      <div className="border border-gray-200 rounded-2xl py-20 flex items-center justify-center bg-white">
        <div className="w-6 h-6 border-2 border-gray-200 border-t-black rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* ── Security Header Card ── */}
      <div className="border border-gray-200 rounded-2xl p-5 sm:p-6 bg-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-gray-900 text-white flex items-center justify-center shrink-0 mt-0.5">
              <ShieldCheck size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-gray-900">
                Where you&apos;re logged in
              </h2>
              <p className="text-xs text-gray-500 mt-0.5 leading-relaxed max-w-xl">
                Review every device and location connected to your account. If you see an unfamiliar
                device, log it out immediately.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => fetchSessions(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-gray-200 text-xs font-semibold text-gray-700 hover:border-black hover:text-black transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={13} className={refreshing ? "animate-spin" : ""} />
              Refresh
            </button>

            {otherActiveSessions.length > 0 && !confirmAllOpen && (
              <button
                type="button"
                onClick={() => setConfirmAllOpen(true)}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-red-200 bg-red-50/70 text-xs font-semibold text-red-600 hover:bg-red-100 transition-colors cursor-pointer"
              >
                <LogOut size={13} />
                Log out other devices ({otherActiveSessions.length})
              </button>
            )}
          </div>
        </div>

        {/* Inline confirmation for logging out all other devices */}
        {confirmAllOpen && (
          <div className="mt-4 pt-4 border-t border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-red-50/60 border border-red-100 rounded-xl p-3.5">
            <div className="flex items-center gap-2.5 text-xs text-red-700 font-medium">
              <AlertTriangle size={15} className="shrink-0" />
              <span>
                This will immediately sign out{" "}
                <strong>
                  {otherActiveSessions.length} other device
                  {otherActiveSessions.length > 1 ? "s" : ""}
                </strong>
                . Your current device will stay logged in.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmAllOpen(false)}
                disabled={revokingAll}
                className="h-8 px-3 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRevokeAllOthers}
                disabled={revokingAll}
                className="h-8 px-3.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer disabled:opacity-50"
              >
                {revokingAll ? "Logging out..." : "Yes, log out all"}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Active Devices List ── */}
      <div className="border border-gray-200 rounded-2xl overflow-hidden bg-white">
        <div className="px-5 py-3.5 border-b border-gray-100 bg-gray-50/60 flex items-center justify-between">
          <p className="text-xs font-bold uppercase tracking-wider text-gray-500">
            Active Sessions ({activeSessions.length})
          </p>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            Live protected
          </span>
        </div>

        {activeSessions.length === 0 ? (
          <div className="py-12 px-4 text-center">
            <p className="text-sm font-semibold text-gray-900">Syncing current device…</p>
            <p className="text-xs text-gray-500 mt-1">
              Click Refresh in a moment to view your active devices.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {activeSessions.map((session) => {
              const isCurrent = session.sessionId === currentSessionId;
              const isRevoking = revokingId === session.sessionId;

              return (
                <div
                  key={session.id}
                  className="p-4 sm:px-6 sm:py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-gray-50/50 transition-colors"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <DeviceIcon type={session.deviceType} active={isCurrent} />

                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-bold text-gray-900 truncate">
                          {session.deviceName}
                        </p>
                        {isCurrent && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
                            <CheckCircle2 size={11} />
                            This device
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-gray-600 font-medium">
                        {session.os} · {session.browser}
                        {session.loginMethod ? ` · ${session.loginMethod}` : ""}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-gray-500 pt-0.5">
                        <span className="inline-flex items-center gap-1">
                          <MapPin size={12} className="text-gray-400 shrink-0" />
                          <span className="font-medium text-gray-700">
                            {session.location || "Unknown Location"}
                          </span>
                          {session.locationSource === "gps" ? (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold">
                              Exact
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-500 text-[10px] font-medium">
                              Approx. IP
                            </span>
                          )}
                        </span>

                        {(session.ipAddress || session.ipMasked) && (
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-gray-700 bg-gray-100 px-2 py-0.5 rounded-md">
                            <Globe size={11} className="text-gray-400 shrink-0" />
                            <span>IP: {session.ipAddress || session.ipMasked}</span>
                          </span>
                        )}

                        {session.isp && (
                          <span className="text-[11px] text-gray-500">{session.isp}</span>
                        )}

                        <span className="inline-flex items-center gap-1">
                          <Clock size={12} className="text-gray-400 shrink-0" />
                          <span
                            className={
                              isCurrent ? "text-emerald-700 font-semibold" : "text-gray-500"
                            }
                          >
                            {isCurrent ? "Active now" : formatRelativeTime(session.lastActiveAt)}
                          </span>
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-1">
                        <p className="text-[11px] text-gray-400">
                          Signed in {formatFullDateTime(session.createdAt)}
                        </p>
                        {isCurrent && (
                          <button
                            type="button"
                            onClick={handleVerifyExactLocation}
                            disabled={locatingExact}
                            className={cn(
                              "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer disabled:opacity-50",
                              session.locationSource === "gps"
                                ? "border-gray-200 bg-white text-gray-600 hover:border-black hover:text-black"
                                : "border-black bg-black text-white hover:bg-gray-800"
                            )}
                          >
                            <LocateFixed
                              size={12}
                              className={locatingExact ? "animate-spin" : ""}
                            />
                            {locatingExact
                              ? "Detecting exact location..."
                              : session.locationSource === "gps"
                              ? "Update exact location"
                              : "Allow exact location"}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right Action */}
                  <div className="flex items-center justify-end shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-gray-100">
                    {isCurrent ? (
                      <span className="text-xs font-semibold text-emerald-700 px-3 py-1.5 rounded-xl bg-emerald-50/70 border border-emerald-100">
                        Current Session
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleRevokeSession(session)}
                        disabled={isRevoking || revokingAll}
                        className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-gray-200 text-xs font-semibold text-gray-700 hover:border-red-200 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <LogOut size={13} />
                        {isRevoking ? "Logging out..." : "Log Out"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Past Login History ── */}
      {pastSessions.length > 0 && (
        <div className="border border-gray-200 rounded-2xl overflow-hidden bg-white">
          <div className="px-5 py-3.5 border-b border-gray-100 bg-gray-50/60 flex items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-500">
              Recent Login History ({pastSessions.length})
            </p>
            <button
              type="button"
              onClick={handleClearHistory}
              disabled={clearingHistory}
              className="inline-flex items-center gap-1 text-xs font-semibold text-gray-500 hover:text-red-600 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Trash2 size={12} />
              {clearingHistory ? "Clearing..." : "Clear history"}
            </button>
          </div>

          <div className="divide-y divide-gray-100">
            {pastSessions.map((session) => {
              const wasRemote = session.status === "revoked";
              const endedAt = session.revokedAt || session.loggedOutAt || session.lastActiveAt;

              return (
                <div
                  key={session.id}
                  className="p-4 sm:px-6 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 opacity-85"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <DeviceIcon type={session.deviceType} />

                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-semibold text-gray-900 truncate">
                        {session.deviceName}
                      </p>
                      <p className="text-xs text-gray-500">
                        {session.os} · {session.browser}
                        {session.loginMethod ? ` · ${session.loginMethod}` : ""}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500 pt-0.5">
                        <span className="inline-flex items-center gap-1">
                          <MapPin size={12} className="text-gray-400 shrink-0" />
                          <span>{session.location || "Unknown Location"}</span>
                        </span>
                        {(session.ipAddress || session.ipMasked) && (
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-gray-600 bg-gray-100 px-2 py-0.5 rounded-md">
                            <Globe size={11} className="text-gray-400 shrink-0" />
                            <span>IP: {session.ipAddress || session.ipMasked}</span>
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Clock size={12} className="text-gray-400 shrink-0" />
                          <span>Signed in {formatFullDateTime(session.createdAt)}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end shrink-0">
                    <span
                      className={cn(
                        "px-2.5 py-1 rounded-lg text-[11px] font-semibold border",
                        wasRemote
                          ? "bg-amber-50 text-amber-700 border-amber-200"
                          : "bg-gray-50 text-gray-600 border-gray-200"
                      )}
                    >
                      {wasRemote ? "Logged out remotely" : "Logged out"}
                      {endedAt ? ` · ${formatRelativeTime(endedAt)}` : ""}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
