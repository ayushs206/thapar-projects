"use client";

import { FormEvent, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Search,
  Sparkles,
} from "lucide-react";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { PapersTable } from "@/components/PapersTable";
import type {
  HealthResponse,
  PaperEntry,
  PapersResponse,
} from "@/lib/types";
import { getApiBaseUrl, validateSubjectCodeClient } from "@/lib/validation";

const QUICK_CODES = ["UCS303", "UTA018", "UES102", "UMA010", "UEC401"];

/**
 * Extracts filename from a Content-Disposition response header if present.
 */
function extractFilename(header: string | null, fallback: string): string {
  if (!header) return fallback;
  const match = header.match(/filename="?([^";\r\n]+)"?/i);
  return match?.[1]?.trim() || fallback;
}

export default function HomePage() {
  const [subjectInput, setSubjectInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [result, setResult] = useState<PapersResponse | null>(null);

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState(false);

  useEffect(() => {
    let active = true;
    const checkHealth = async () => {
      try {
        const res = await fetch(`${getApiBaseUrl()}/api/health`);
        if (!res.ok) throw new Error("Health check failed");
        const json = (await res.json()) as HealthResponse;
        if (active) {
          setHealth(json);
          setHealthError(false);
        }
      } catch {
        if (active) {
          setHealth(null);
          setHealthError(true);
        }
      }
    };

    void checkHealth();
    return () => {
      active = false;
    };
  }, []);

  const executeSearch = async (rawCode: string) => {
    setError(null);
    setNotice(null);

    const validation = validateSubjectCodeClient(rawCode);
    if (!validation.valid) {
      setError(validation.error);
      return;
    }

    const code = validation.value;
    setSubjectInput(code);
    setLoading(true);

    try {
      const response = await fetch(`${getApiBaseUrl()}/api/papers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subjectCode: code }),
      });

      const payload = await response.json();
      if (!response.ok) {
        throw new Error(
          payload.error || "Unable to retrieve question papers right now."
        );
      }

      setResult(payload as PapersResponse);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Service is currently unavailable. Please try again shortly."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void executeSearch(subjectInput);
  };

  const handleDownload = async (paper: PaperEntry) => {
    setError(null);
    setNotice(null);
    setDownloadingId(paper.id);

    try {
      const params = new URLSearchParams({
        id: paper.id,
        code: paper.subjectCode || result?.subjectCode || "PYQ",
        title: paper.title.slice(0, 100),
      });

      const response = await fetch(
        `${getApiBaseUrl()}/api/download?${params.toString()}`
      );

      if (!response.ok) {
        let message = "Unable to download this paper right now.";
        try {
          const errJson = await response.json();
          if (errJson?.error) message = errJson.error;
        } catch {
          // Non-JSON error body
        }
        throw new Error(message);
      }

      const blob = await response.blob();
      const fallbackName = `${paper.subjectCode || "PYQ"}_${paper.examType || "paper"}_${paper.year || "paper"}.pdf`;
      const filename = extractFilename(
        response.headers.get("Content-Disposition"),
        fallbackName
      );

      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(blobUrl);

      setNotice(`Downloaded "${filename}".`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to download question paper."
      );
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar health={health} healthError={healthError} />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <div className="space-y-8">
          <section className="rounded-3xl border border-[#e4bdbc]/70 bg-white/95 p-6 shadow-sm backdrop-blur-xs sm:p-10">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#e4bdbc] bg-[#BC002D10] px-3 py-1 text-xs font-semibold text-[#8f0020]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Thapar Institute of Engineering &amp; Technology</span>
              </div>

              <h1 className="mt-4 font-[family-name:var(--font-hanken)] text-3xl font-extrabold tracking-tight text-[#1a1c1c] sm:text-4xl">
                Find &amp; Download{" "}
                <span className="text-[#8f0020]">Previous Year Papers</span>
              </h1>

              <p className="mt-2.5 text-sm leading-relaxed text-[#5c403f] sm:text-base">
                Enter your course subject code below to browse and download
                available previous year question papers.
              </p>
            </div>

            <form
              onSubmit={handleSubmit}
              className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-stretch"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-[#5c403f]" />
                <input
                  type="text"
                  value={subjectInput}
                  onChange={(e) => {
                    setSubjectInput(e.target.value);
                    if (error) setError(null);
                  }}
                  maxLength={24}
                  placeholder="Enter subject code (e.g. UCS303, UTA018)"
                  aria-label="Subject code"
                  className="h-12 w-full rounded-xl border border-[#e4bdbc] bg-[#f9f9f9] pr-4 pl-12 font-mono text-sm font-medium tracking-wide text-[#1a1c1c] uppercase placeholder:font-sans placeholder:tracking-normal placeholder:text-[#5f5e5e] placeholder:normal-case focus:border-[#8f0020] focus:bg-white focus:ring-4 focus:ring-[#8f0020]/10 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#8f0020] px-7 font-[family-name:var(--font-hanken)] text-sm font-bold text-white shadow-sm transition-all hover:bg-[#bc002d] focus:ring-4 focus:ring-[#8f0020]/20 focus:outline-none disabled:cursor-not-allowed disabled:opacity-65"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Searching…</span>
                  </>
                ) : (
                  <>
                    <Search className="h-4 w-4" />
                    <span>Search Papers</span>
                  </>
                )}
              </button>
            </form>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-[#5f5e5e]">
                Popular codes:
              </span>
              {QUICK_CODES.map((code) => (
                <button
                  key={code}
                  type="button"
                  disabled={loading}
                  onClick={() => void executeSearch(code)}
                  className="rounded-lg border border-[#e5e5e5] bg-[#f4f3f3] px-2.5 py-1 font-mono text-xs font-semibold text-[#5c403f] transition-colors hover:border-[#e4bdbc] hover:bg-[#BC002D12] hover:text-[#8f0020] disabled:opacity-50"
                >
                  {code}
                </button>
              ))}
            </div>

            {error && (
              <div
                role="alert"
                className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#ba1a1a]/25 bg-[#ffdad6] px-4 py-3 text-sm font-medium text-[#93000a]"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {notice && (
              <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#a4f4cf] bg-[#d5f0df] px-4 py-3 text-sm font-medium text-[#1f6b3e]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{notice}</span>
              </div>
            )}
          </section>

          {result && (
            <PapersTable
              subjectCode={result.subjectCode}
              papers={result.papers}
              downloadingId={downloadingId}
              onDownload={handleDownload}
            />
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
