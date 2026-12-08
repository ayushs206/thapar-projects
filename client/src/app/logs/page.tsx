"use client";

import { useEffect, useState } from "react";
import { Footer } from "@/components/Footer";
import { LogsPanel } from "@/components/LogsPanel";
import { Navbar } from "@/components/Navbar";
import type { HealthResponse } from "@/lib/types";
import { getApiBaseUrl } from "@/lib/validation";

export default function LogsPage() {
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

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar health={health} healthError={healthError} />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <LogsPanel />
      </main>

      <Footer />
    </div>
  );
}
