"use client";

import React, { useState, useEffect } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";

export interface AdminSearchBarProps {
  placeholder?: string;
  paramName?: string;
  totalCount?: number;
  countLabel?: string;
}

export function AdminSearchBar({
  placeholder = "Cari data...",
  paramName = "q",
  totalCount,
  countLabel = "data",
}: AdminSearchBarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get(paramName) || "";
  const [query, setQuery] = useState(initialQuery);

  useEffect(() => {
    setQuery(searchParams.get(paramName) || "");
  }, [searchParams, paramName]);

  const applySearch = (val: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (val.trim()) {
      params.set(paramName, val.trim());
    } else {
      params.delete(paramName);
    }
    params.set("page", "1");
    router.push(`${pathname}?${params.toString()}`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    applySearch(query);
  };

  const handleClear = () => {
    setQuery("");
    applySearch("");
  };

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <form onSubmit={handleSubmit} className="relative w-full sm:max-w-md flex items-center gap-2">
        <div className="relative flex-1">
          <svg
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={placeholder}
            className="w-full rounded-xl border border-white/10 bg-[#202026] pl-10 pr-9 py-2 text-xs sm:text-sm text-white placeholder-zinc-500 transition focus:border-[#FFB22C] focus:outline-none focus:ring-1 focus:ring-[#FFB22C]"
          />
          {query && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Bersihkan pencarian"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white p-1 text-xs"
            >
              ✕
            </button>
          )}
        </div>
        <button
          type="submit"
          className="rounded-xl border border-[#FFB22C]/30 bg-[#FFB22C]/10 px-4 py-2 text-xs sm:text-sm font-bold text-[#FFB22C] hover:bg-[#FFB22C] hover:text-[#1b1b1f] transition-all shrink-0"
        >
          Cari
        </button>
      </form>

      {typeof totalCount === "number" && (
        <span className="text-xs text-zinc-400">
          Total: <strong className="text-white font-bold">{totalCount}</strong> {countLabel}
        </span>
      )}
    </div>
  );
}
