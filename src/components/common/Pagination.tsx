import React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export interface PaginationProps {
  currentPage: number;
  totalPages: number;
  createPageUrl: (page: number) => string;
}

function getPageNumbers(currentPage: number, totalPages: number): Array<number | "ellipsis"> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const pages: Array<number | "ellipsis"> = [1];

  if (currentPage > 3) {
    pages.push("ellipsis");
  }

  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  for (let i = start; i <= end; i++) {
    pages.push(i);
  }

  if (currentPage < totalPages - 2) {
    pages.push("ellipsis");
  }

  pages.push(totalPages);
  return pages;
}

export function Pagination({ currentPage, totalPages, createPageUrl }: PaginationProps) {
  if (totalPages <= 1) return null;

  const pageItems = getPageNumbers(currentPage, totalPages);

  return (
    <nav className="flex flex-wrap items-center justify-between gap-4 py-5 border-t border-white/10">
      <span className="text-xs text-zinc-400">
        Halaman <strong className="text-[#FFB22C] font-bold">{currentPage}</strong> dari{" "}
        <strong className="text-white font-bold">{totalPages}</strong>
      </span>

      <div className="flex flex-wrap items-center gap-1.5">
        <Link
          href={createPageUrl(Math.max(1, currentPage - 1))}
          aria-disabled={currentPage <= 1}
          className={cn(
            "inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#202026] px-3 py-1.5 text-xs font-bold text-zinc-300 hover:border-[#FFB22C]/40 hover:text-white hover:bg-[#FFB22C]/10 transition-all",
            currentPage <= 1 && "pointer-events-none opacity-35"
          )}
        >
          <span>←</span>
          <span className="hidden sm:inline">Sebelumnya</span>
        </Link>

        {pageItems.map((item, idx) =>
          item === "ellipsis" ? (
            <span
              key={`ellipsis-${idx}`}
              className="px-2 py-1 text-xs font-bold text-zinc-500 select-none"
            >
              ...
            </span>
          ) : (
            <Link
              key={item}
              href={createPageUrl(item)}
              aria-current={item === currentPage ? "page" : undefined}
              className={cn(
                "inline-flex h-8 min-w-[32px] items-center justify-center rounded-xl px-2.5 text-xs font-bold transition-all",
                item === currentPage
                  ? "bg-gradient-to-r from-[#FFB22C] to-[#FFA000] text-[#1b1b1f] shadow-md shadow-[#FFB22C]/25"
                  : "border border-white/10 bg-[#202026] text-zinc-300 hover:border-[#FFB22C]/40 hover:text-white hover:bg-white/5"
              )}
            >
              {item}
            </Link>
          )
        )}

        <Link
          href={createPageUrl(Math.min(totalPages, currentPage + 1))}
          aria-disabled={currentPage >= totalPages}
          className={cn(
            "inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#202026] px-3 py-1.5 text-xs font-bold text-zinc-300 hover:border-[#FFB22C]/40 hover:text-white hover:bg-[#FFB22C]/10 transition-all",
            currentPage >= totalPages && "pointer-events-none opacity-35"
          )}
        >
          <span className="hidden sm:inline">Selanjutnya</span>
          <span>→</span>
        </Link>
      </div>
    </nav>
  );
}
