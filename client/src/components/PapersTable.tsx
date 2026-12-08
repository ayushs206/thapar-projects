"use client";

import { useMemo, useState } from "react";
import { Download, FileDown, Filter, Loader2, SearchX } from "lucide-react";
import type { PaperEntry } from "@/lib/types";

interface PapersTableProps {
  subjectCode: string;
  papers: PaperEntry[];
  downloadingId: string | null;
  onDownload: (paper: PaperEntry) => void;
}

export function PapersTable({
  subjectCode,
  papers,
  downloadingId,
  onDownload,
}: PapersTableProps) {
  const [filterText, setFilterText] = useState("");

  const filteredPapers = useMemo(() => {
    const query = filterText.trim().toLowerCase();
    if (!query) return papers;
    return papers.filter((paper) => {
      const searchable = [
        paper.subjectCode,
        paper.title,
        paper.courseName,
        paper.examType,
        paper.year,
        paper.semester,
        ...paper.cells,
      ]
        .join(" ")
        .toLowerCase();
      return searchable.includes(query);
    });
  }, [papers, filterText]);

  if (papers.length === 0) {
    return (
      <div className="rounded-2xl border border-[#e4bdbc]/60 bg-white p-10 text-center shadow-xs">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#f4f3f3] text-[#8f0020]">
          <SearchX className="h-6 w-6" />
        </div>
        <h3 className="font-[family-name:var(--font-hanken)] text-lg font-bold text-[#1a1c1c]">
          No question papers found for{" "}
          <span className="font-mono text-[#8f0020]">{subjectCode}</span>
        </h3>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-[#5f5e5e]">
          Please double-check the subject code (for example{" "}
          <code className="rounded bg-[#f4f3f3] px-1.5 py-0.5 font-mono text-xs text-[#1a1c1c]">
            UCS303
          </code>{" "}
          or{" "}
          <code className="rounded bg-[#f4f3f3] px-1.5 py-0.5 font-mono text-xs text-[#1a1c1c]">
            UTA018
          </code>
          ) and try again.
        </p>
      </div>
    );
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-[#e4bdbc]/60 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-[#e5e5e5] bg-[#f9f9f9] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#BC002D18] text-[#8f0020]">
            <FileDown className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-[family-name:var(--font-hanken)] text-base font-bold text-[#1a1c1c]">
              Question Papers for{" "}
              <span className="font-mono text-[#8f0020]">{subjectCode}</span>
            </h2>
            <p className="text-xs text-[#5f5e5e]">
              Showing {filteredPapers.length} of {papers.length}{" "}
              {papers.length === 1 ? "paper" : "papers"}
            </p>
          </div>
        </div>

        {papers.length > 1 && (
          <div className="relative w-full sm:w-64">
            <Filter className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#5f5e5e]" />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter by exam, year..."
              aria-label="Filter results"
              className="w-full rounded-lg border border-[#e5e5e5] bg-white py-1.5 pr-3 pl-8 text-xs text-[#1a1c1c] placeholder-[#5f5e5e] transition-colors focus:border-[#8f0020] focus:outline-none"
            />
          </div>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#e5e5e5] bg-[#f4f3f3]/70 text-[11px] font-semibold tracking-wider text-[#5c403f] uppercase">
              <th className="px-5 py-3">Subject Code</th>
              <th className="px-5 py-3">Name</th>
              <th className="px-5 py-3 text-right">Download</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eeeeee]">
            {filteredPapers.map((paper) => {
              const isDownloading = downloadingId === paper.id;
              const tags = [paper.examType, paper.year, paper.semester].filter(
                Boolean
              );

              return (
                <tr
                  key={paper.id}
                  className="transition-colors hover:bg-[#BC002D08]"
                >
                  <td className="px-5 py-4 whitespace-nowrap">
                    <span className="inline-flex rounded-md border border-[#e4bdbc] bg-[#BC002D10] px-2.5 py-1 font-mono text-xs font-semibold text-[#8f0020]">
                      {paper.subjectCode || subjectCode}
                    </span>
                  </td>

                  <td className="px-5 py-4">
                    <div className="font-medium text-[#1a1c1c]">
                      {paper.title}
                    </div>
                    {tags.length > 0 && (
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {paper.examType && (
                          <span className="rounded-full bg-[#1a1c1c] px-2 py-0.5 text-[11px] font-semibold text-white">
                            {paper.examType}
                          </span>
                        )}
                        {paper.year && (
                          <span className="rounded-full border border-[#e5e5e5] bg-[#f9f9f9] px-2 py-0.5 font-mono text-[11px] font-medium text-[#5c403f]">
                            {paper.year}
                          </span>
                        )}
                        {paper.semester && (
                          <span className="rounded-full border border-[#e5e5e5] bg-[#f9f9f9] px-2 py-0.5 text-[11px] text-[#5f5e5e]">
                            {paper.semester}
                          </span>
                        )}
                      </div>
                    )}
                  </td>

                  <td className="px-5 py-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      disabled={isDownloading}
                      onClick={() => onDownload(paper)}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#8f0020] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-all hover:bg-[#bc002d] focus:ring-2 focus:ring-[#8f0020]/30 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isDownloading ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Downloading…</span>
                        </>
                      ) : (
                        <>
                          <Download className="h-3.5 w-3.5" />
                          <span>Download</span>
                        </>
                      )}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
