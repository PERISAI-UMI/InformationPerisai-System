import React from "react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";

// Halaman ber-database masing-masing mengatur `revalidate` sendiri;
// layout dibiarkan statis agar halaman statis (/tentang/sejarah, visi-misi, struktur, kontak)
// tidak terkena ISR STALE revalidation setiap 5 menit.

export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-[#17171a] overflow-x-hidden w-full max-w-[100vw]">
      <SiteHeader />
      <main className="flex-1 overflow-x-hidden w-full max-w-[100vw]">{children}</main>
      <SiteFooter />
    </div>
  );
}
