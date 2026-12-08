"use client";

import Link from "next/link";
import { BookOpen } from "lucide-react";
import type { HealthResponse } from "@/lib/types";

interface NavbarProps {
  health: HealthResponse | null;
  healthError: boolean;
}

export function Navbar({ health, healthError }: NavbarProps) {
  const statusLabel = healthError
    ? "Connection Offline"
    : health
      ? "Connected"
      : "Checking Connection...";

  const statusStyles = healthError
    ? "border-[#e4bdbc] bg-[#ffdad6] text-[#93000a]"
    : health
      ? "border-[#a4f4cf] bg-[#d5f0df] text-[#1f6b3e]"
      : "border-[#e5e5e5] bg-[#f4f3f3] text-[#5f5e5e]";

  return (
    <header className="sticky top-0 z-40 w-full border-b border-[#e4bdbc]/50 bg-[#f9f9f9]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex items-center gap-3 text-left transition-opacity hover:opacity-90"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#8f0020] text-white shadow-sm">
            <BookOpen className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <span className="block font-[family-name:var(--font-hanken)] text-base font-extrabold tracking-tight text-[#8f0020] sm:text-lg">
              Thapar PYQ Archive
            </span>
            <span className="hidden text-[11px] font-medium tracking-wide text-[#5c403f] sm:block">
              PREVIOUS YEAR QUESTION PAPERS
            </span>
          </div>
        </Link>

        <div
          className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${statusStyles}`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              healthError
                ? "bg-[#ba1a1a]"
                : health
                  ? "bg-[#1f6b3e]"
                  : "bg-[#5f5e5e]"
            }`}
          />
          <span>{statusLabel}</span>
        </div>
      </div>
    </header>
  );
}
