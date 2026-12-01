"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";

export interface AdminNotificationBellProps {
  initialUnreadCount?: number;
}

export function AdminNotificationBell({
  initialUnreadCount = 0,
}: AdminNotificationBellProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const hasUnread = initialUnreadCount > 0;

  useEffect(() => {
    if (!isOpen) return;
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={
          hasUnread
            ? `Pusat Pemberitahuan (${initialUnreadCount} pesan belum dibaca)`
            : "Pusat Pemberitahuan"
        }
        className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-zinc-300 hover:border-[#FFB22C]/40 hover:text-[#FFB22C] hover:bg-[#FFB22C]/10 transition-all cursor-pointer"
      >
        <svg className="h-4.5 w-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.8}
            d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
          />
        </svg>

        {hasUnread && (
          <span className="absolute -top-1.5 -right-1.5 flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-[#FFB22C] px-1 text-[10px] font-black text-[#16161a] shadow-md">
            {initialUnreadCount > 99 ? "99+" : initialUnreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-3 w-72 sm:w-80 rounded-2xl border border-white/10 bg-[#202026]/98 backdrop-blur-2xl shadow-2xl z-50 p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
            <h4 className="text-xs font-black uppercase tracking-wider text-white">
              Pemberitahuan
            </h4>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                hasUnread
                  ? "bg-[#FFB22C]/15 text-[#FFB22C] border border-[#FFB22C]/30"
                  : "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
              }`}
            >
              {hasUnread ? `${initialUnreadCount} belum dibaca` : "Semua terbaca"}
            </span>
          </div>

          <div className="space-y-1.5">
            <Link
              href="/admin/inbox"
              onClick={() => setIsOpen(false)}
              className="flex items-center justify-between p-2.5 rounded-xl border border-white/5 bg-white/[0.02] hover:bg-white/5 hover:border-white/10 transition group"
            >
              <div className="flex items-center gap-2.5">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FFB22C]/10 text-[#FFB22C]">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2 2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
                  </svg>
                </div>
                <div>
                  <p className="text-xs font-bold text-white group-hover:text-[#FFB22C] transition-colors">
                    Pesan Masuk Pengunjung
                  </p>
                  <p className="text-[10px] text-zinc-400">
                    {hasUnread
                      ? `${initialUnreadCount} pesan menunggu dibaca`
                      : "Tidak ada pesan baru yang belum dibaca"}
                  </p>
                </div>
              </div>
              <span className="text-xs text-zinc-500 group-hover:text-white transition-colors">→</span>
            </Link>

            <Link
              href="/admin/audit-log"
              onClick={() => setIsOpen(false)}
              className="flex items-center justify-between p-2.5 rounded-xl border border-white/5 bg-white/[0.02] hover:bg-white/5 hover:border-white/10 transition group"
            >
              <div className="flex items-center gap-2.5">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/10 text-sky-400">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                </div>
                <div>
                  <p className="text-xs font-bold text-white group-hover:text-sky-400 transition-colors">
                    Log Audit &amp; Keamanan
                  </p>
                  <p className="text-[10px] text-zinc-400">
                    Pantau riwayat perubahan data pengurus
                  </p>
                </div>
              </div>
              <span className="text-xs text-zinc-500 group-hover:text-white transition-colors">→</span>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
