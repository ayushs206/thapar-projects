"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import type { AdminLoginResponse, LogsResponse } from "@/lib/types";
import { getApiBaseUrl } from "@/lib/validation";

const TOKEN_STORAGE_KEY = "pyq_admin_jwt";
const EXPIRY_STORAGE_KEY = "pyq_admin_jwt_exp";

function formatBytes(bytes?: number) {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function LogsPanel() {
  const [token, setToken] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [authInitialized, setAuthInitialized] = useState(false);

  const [keyInput, setKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [data, setData] = useState<LogsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterIp, setFilterIp] = useState("");

  const clearSession = useCallback((message?: string) => {
    try {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      sessionStorage.removeItem(EXPIRY_STORAGE_KEY);
    } catch {
      // Ignore storage restrictions
    }
    setToken(null);
    setExpiresAt(null);
    setData(null);
    setError(null);
    if (message) {
      setLoginError(message);
    }
  }, []);

  useEffect(() => {
    try {
      const savedToken = sessionStorage.getItem(TOKEN_STORAGE_KEY);
      const savedExpiry = sessionStorage.getItem(EXPIRY_STORAGE_KEY);
      if (savedToken) {
        const expMs = savedExpiry ? Date.parse(savedExpiry) : 0;
        if (expMs && expMs <= Date.now()) {
          sessionStorage.removeItem(TOKEN_STORAGE_KEY);
          sessionStorage.removeItem(EXPIRY_STORAGE_KEY);
        } else {
          setToken(savedToken);
          setExpiresAt(savedExpiry);
        }
      }
    } catch {
      // Ignore storage access errors
    } finally {
      setAuthInitialized(true);
    }
  }, []);

  const fetchLogs = useCallback(
    async (activeToken: string) => {
      setLoading(true);
      setError(null);
      try {
        const apiBase = getApiBaseUrl();
        const params = new URLSearchParams({ limit: "100" });
        if (filterIp.trim()) {
          params.set("ip", filterIp.trim());
        }

        const res = await fetch(`${apiBase}/api/logs?${params.toString()}`, {
          headers: {
            Authorization: `Bearer ${activeToken}`,
          },
        });

        const json = await res.json();
        if (res.status === 401) {
          clearSession(
            json.error || "Session expired. Please sign in again."
          );
          return;
        }
        if (!res.ok) {
          throw new Error(
            json.error || `Failed to load logs (HTTP ${res.status})`
          );
        }
        setData(json as LogsResponse);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Could not reach backend server."
        );
      } finally {
        setLoading(false);
      }
    },
    [clearSession, filterIp]
  );

  useEffect(() => {
    if (token) {
      void fetchLogs(token);
    }
  }, [token, fetchLogs]);

  const handleLogin = async (event: FormEvent) => {
    event.preventDefault();
    setLoginError(null);

    const trimmed = keyInput.trim();
    if (!trimmed) {
      setLoginError("Please enter your admin key.");
      return;
    }

    setLoggingIn(true);
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/admin/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: trimmed }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Invalid admin key.");
      }

      const auth = json as AdminLoginResponse;
      try {
        sessionStorage.setItem(TOKEN_STORAGE_KEY, auth.token);
        sessionStorage.setItem(EXPIRY_STORAGE_KEY, auth.expiresAt);
      } catch {
        // Ignore storage write failure; state still holds active token
      }

      setToken(auth.token);
      setExpiresAt(auth.expiresAt);
      setKeyInput("");
    } catch (err) {
      setLoginError(
        err instanceof Error ? err.message : "Unable to authenticate right now."
      );
    } finally {
      setLoggingIn(false);
    }
  };

  if (!authInitialized) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-[#8f0020]" />
      </div>
    );
  }

  if (!token) {
    return (
      <section className="mx-auto max-w-md py-8">
        <div className="rounded-3xl border border-[#e4bdbc]/70 bg-white p-7 shadow-sm sm:p-9">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#BC002D14] text-[#8f0020]">
            <Lock className="h-6 w-6" />
          </div>

          <div className="mt-4 text-center">
            <h1 className="font-[family-name:var(--font-hanken)] text-2xl font-extrabold tracking-tight text-[#1a1c1c]">
              Admin Logs Login
            </h1>
            <p className="mt-1.5 text-sm text-[#5c403f]">
              Enter your administrator access key to view download activity
              records.
            </p>
          </div>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="admin-key-input"
                className="mb-1.5 block text-xs font-semibold tracking-wide text-[#5c403f] uppercase"
              >
                Admin Key
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5f5e5e]" />
                <input
                  id="admin-key-input"
                  type={showKey ? "text" : "password"}
                  value={keyInput}
                  onChange={(e) => {
                    setKeyInput(e.target.value);
                    if (loginError) setLoginError(null);
                  }}
                  autoComplete="current-password"
                  placeholder="Enter admin key"
                  className="h-11 w-full rounded-xl border border-[#e4bdbc] bg-[#f9f9f9] pr-10 pl-10 text-sm text-[#1a1c1c] placeholder-[#5f5e5e] focus:border-[#8f0020] focus:bg-white focus:ring-4 focus:ring-[#8f0020]/10 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((prev) => !prev)}
                  aria-label={showKey ? "Hide admin key" : "Show admin key"}
                  className="absolute top-1/2 right-3 -translate-y-1/2 text-[#5f5e5e] hover:text-[#1a1c1c]"
                >
                  {showKey ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {loginError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[#ba1a1a]/20 bg-[#ffdad6] px-3.5 py-2.5 text-xs font-medium text-[#93000a]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loggingIn}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#8f0020] px-5 font-[family-name:var(--font-hanken)] text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#bc002d] focus:ring-4 focus:ring-[#8f0020]/20 focus:outline-none disabled:cursor-not-allowed disabled:opacity-65"
            >
              {loggingIn ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Verifying Key…</span>
                </>
              ) : (
                <span>Sign In</span>
              )}
            </button>
          </form>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e4bdbc]/60 bg-white px-5 py-3 shadow-xs">
        <div className="flex items-center gap-2 text-xs text-[#5c403f]">
          <span className="h-2 w-2 rounded-full bg-[#1f6b3e]" />
          <span className="font-semibold text-[#1a1c1c]">
            Admin Session Active
          </span>
          {expiresAt && (
            <span className="hidden text-[#5f5e5e] sm:inline">
              · Expires {new Date(expiresAt).toLocaleTimeString()}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => clearSession()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#e5e5e5] bg-[#f9f9f9] px-3 py-1.5 text-xs font-semibold text-[#5c403f] transition-colors hover:border-[#e4bdbc] hover:bg-[#BC002D10] hover:text-[#8f0020]"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign Out</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#e4bdbc]/60 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium tracking-wide text-[#5c403f] uppercase">
            Total Downloads
          </p>
          <p className="mt-1 font-[family-name:var(--font-hanken)] text-2xl font-extrabold text-[#8f0020]">
            {data?.totalAll ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-[#e4bdbc]/60 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium tracking-wide text-[#5c403f] uppercase">
            Unique Client IPs
          </p>
          <p className="mt-1 font-[family-name:var(--font-hanken)] text-2xl font-extrabold text-[#1a1c1c]">
            {data?.uniqueIps ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-[#e4bdbc]/60 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium tracking-wide text-[#5c403f] uppercase">
            Unique Resources
          </p>
          <p className="mt-1 font-[family-name:var(--font-hanken)] text-2xl font-extrabold text-[#1a1c1c]">
            {data?.uniqueResources ?? 0}
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#e4bdbc]/60 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-[#e5e5e5] bg-[#f9f9f9] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#BC002D18] text-[#8f0020]">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-[family-name:var(--font-hanken)] text-base font-bold text-[#1a1c1c]">
                Download Activity Logs
              </h2>
              <p className="text-xs text-[#5f5e5e]">
                Recent download records by client IP and resource
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={filterIp}
              onChange={(e) => setFilterIp(e.target.value)}
              placeholder="Filter IP..."
              className="w-40 rounded-lg border border-[#e5e5e5] bg-white px-2.5 py-1.5 font-mono text-xs text-[#1a1c1c] placeholder-[#5f5e5e] focus:border-[#8f0020] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void fetchLogs(token)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#e4bdbc] bg-white px-3 py-1.5 text-xs font-semibold text-[#8f0020] transition-colors hover:bg-[#BC002D10] disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="m-4 flex items-center gap-2 rounded-xl border border-[#ba1a1a]/20 bg-[#ffdad6] px-4 py-3 text-xs font-medium text-[#93000a]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-[#e5e5e5] bg-[#f4f3f3]/70 text-[11px] font-semibold tracking-wider text-[#5c403f] uppercase">
                <th className="px-5 py-3">Timestamp</th>
                <th className="px-5 py-3">Client IP</th>
                <th className="px-5 py-3">Subject</th>
                <th className="px-5 py-3">Resource Downloaded</th>
                <th className="px-5 py-3">Size</th>
                <th className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eeeeee]">
              {!data || data.logs.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-8 text-center text-sm text-[#5f5e5e]"
                  >
                    {loading
                      ? "Loading activity logs..."
                      : "No downloads logged yet."}
                  </td>
                </tr>
              ) : (
                data.logs.map((entry) => (
                  <tr
                    key={entry.logId}
                    className="transition-colors hover:bg-[#BC002D08]"
                  >
                    <td className="px-5 py-3.5 font-mono text-xs whitespace-nowrap text-[#5f5e5e]">
                      {new Date(entry.timestamp).toLocaleString()}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs font-semibold whitespace-nowrap text-[#1a1c1c]">
                      {entry.ip}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className="rounded bg-[#BC002D12] px-2 py-0.5 font-mono text-xs font-semibold text-[#8f0020]">
                        {entry.subjectCode}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-[#1a1c1c]">
                        {entry.resourceTitle || entry.filename || "Paper"}
                      </div>
                      <div className="font-mono text-[11px] text-[#5f5e5e]">
                        id: {entry.resourceId.slice(0, 22)}
                        {entry.resourceId.length > 22 ? "…" : ""}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs whitespace-nowrap text-[#5f5e5e]">
                      {formatBytes(entry.bytes)}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          entry.status === "success"
                            ? "bg-[#d5f0df] text-[#1f6b3e]"
                            : "bg-[#ffdad6] text-[#93000a]"
                        }`}
                      >
                        {entry.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
