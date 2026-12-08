"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, RefreshCw, ShieldCheck } from "lucide-react";
import type { LogsResponse } from "@/lib/types";
import { getApiBaseUrl } from "@/lib/validation";

function formatBytes(bytes?: number) {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function LogsPanel() {
  const [data, setData] = useState<LogsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [adminKey, setAdminKey] = useState("");
  const [filterIp, setFilterIp] = useState("");

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const apiBase = getApiBaseUrl();
      const params = new URLSearchParams({ limit: "100" });
      if (filterIp.trim()) {
        params.set("ip", filterIp.trim());
      }

      const headers: HeadersInit = {};
      if (adminKey.trim()) {
        headers["x-admin-key"] = adminKey.trim();
      }

      const res = await fetch(`${apiBase}/api/logs?${params.toString()}`, {
        headers,
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || `Failed to load logs (HTTP ${res.status})`);
      }
      setData(json as LogsResponse);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not reach Express server."
      );
    } finally {
      setLoading(false);
    }
  }, [adminKey, filterIp]);

  useEffect(() => {
    void fetchLogs();
  }, [fetchLogs]);

  return (
    <section className="space-y-5">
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
              className="w-36 rounded-lg border border-[#e5e5e5] bg-white px-2.5 py-1.5 font-mono text-xs text-[#1a1c1c] placeholder-[#5f5e5e] focus:border-[#8f0020] focus:outline-none"
            />
            <input
              type="password"
              value={adminKey}
              onChange={(e) => setAdminKey(e.target.value)}
              placeholder="Admin key (if set)"
              className="w-36 rounded-lg border border-[#e5e5e5] bg-white px-2.5 py-1.5 text-xs text-[#1a1c1c] placeholder-[#5f5e5e] focus:border-[#8f0020] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void fetchLogs()}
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
                      ? "Loading audit logs..."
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
