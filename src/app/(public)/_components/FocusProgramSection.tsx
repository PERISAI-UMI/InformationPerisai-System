"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { GOLD, Sparkle } from "./visuals";

export interface FocusProgramItem {
  id: string;
  name: string;
  slug: string;
  summary?: string | null;
  description?: string;
  objectives?: string | null;
  targetDate?: string | null;
  status: string;
  coverImageUrl?: string | null;
  department?: {
    id: string;
    name: string;
    slug?: string;
    code?: string | null;
  } | null;
  period?: {
    name: string;
  } | null;
}

interface FocusProgramSectionProps {
  programs?: FocusProgramItem[];
  featuredProker?: FocusProgramItem | null;
  prokerDescription?: string;
}

export function FocusProgramSection({
  programs = [],
  featuredProker,
  prokerDescription = "",
}: FocusProgramSectionProps) {
  const list = programs.length > 0 ? programs : featuredProker ? [featuredProker] : [];
  const [activeIndex, setActiveIndex] = useState(0);

  if (list.length === 0) {
    return (
      <section className="relative pb-10 pt-4 sm:pb-14">
        <Sparkle className="left-[6%] top-24 hidden md:block" size={22} delay={0.9} />
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12 xl:px-16">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-14">
            {/* Sebelah Kiri: Kotak Kartu Kosong */}
            <div className="flex flex-col items-center justify-center lg:col-span-5">
              <div className="relative pl-10 sm:pl-14">
                <div className="relative w-64 sm:w-76 lg:w-80 xl:w-88">
                  {/* Kartu-kartu belakang agar konsisten dengan desain utama */}
                  {[36, 24, 12].map((offset, i) => (
                    <div
                      key={offset}
                      aria-hidden
                      className="absolute inset-y-0 w-full rounded-2xl border-2"
                      style={{
                        left: `-${offset}px`,
                        borderColor: `${GOLD}55`,
                        background: "#202026",
                        opacity: 0.4 + i * 0.2,
                      }}
                    />
                  ))}

                  {/* Kartu utama (Empty State) */}
                  <div
                    className="relative aspect-[4/5] w-full overflow-hidden rounded-2xl border-[2px] border-dashed p-6 sm:p-7 shadow-2xl flex flex-col items-center justify-center text-center bg-gradient-to-br from-[#292931] via-[#202026] to-[#161619]"
                    style={{ borderColor: `${GOLD}88` }}
                  >
                    <div className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-[#FFB22C]/10 blur-2xl" />
                    <div className="pointer-events-none absolute -left-12 -bottom-12 h-36 w-36 rounded-full bg-[#FFA000]/5 blur-2xl" />

                    <div className="relative z-10 flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-2xl border border-[#FFB22C]/35 bg-[#FFB22C]/10 text-[#FFB22C] mb-4 shadow-inner">
                      <svg className="h-8 w-8 sm:h-9 sm:w-9" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                      </svg>
                    </div>
                    <h4 className="relative z-10 text-base sm:text-lg font-extrabold text-white">
                      Belum Ada Program Kerja
                    </h4>
                    <p className="relative z-10 mt-2 text-xs text-zinc-400 leading-relaxed max-w-[220px]">
                      Agenda program kerja periode berjalan akan segera ditampilkan di sini.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Sebelah Kanan: Tulisan Program Kerja Kami & Keterangan */}
            <div className="lg:col-span-7 space-y-5 text-center lg:text-left">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#FFB22C]/40 bg-[#FFB22C]/10 px-4 py-1 text-xs font-bold uppercase tracking-widest text-[#FFB22C]">
                <span>✦</span>
                <span>PROGRAM &amp; AGENDA</span>
                <span>✦</span>
              </div>

              <h2 className="text-4xl font-black sm:text-5xl lg:text-6xl tracking-tight leading-tight" style={{ color: GOLD }}>
                Program Kerja Kami
              </h2>

              <p className="text-sm sm:text-base lg:text-lg leading-relaxed text-zinc-200 max-w-2xl mx-auto lg:mx-0">
                UKM Perisai (Pusat Pengembangan Riset Mahasiswa) memiliki berbagai program kerja
                sebagai penunjang mahasiswa inovatif dalam riset, kepenulisan karya ilmiah, dan pengembangan teknologi.
              </p>

              <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed max-w-xl mx-auto lg:mx-0">
                Saat ini daftar program kerja periode berjalan belum terdaftar atau sedang dalam tahap pembaruan oleh pengurus UKM PERISAI UMI.
              </p>

              <div className="pt-2">
                <Link
                  href="/tentang/sumber-daya#proker"
                  className="inline-flex items-center gap-2 rounded-full border px-7 py-3 text-xs sm:text-sm font-bold shadow-lg transition hover:scale-105 hover:brightness-110"
                  style={{
                    borderColor: GOLD,
                    color: GOLD,
                    background: "rgba(27, 27, 31, 0.85)",
                  }}
                >
                  <span>Lihat Departemen &amp; Struktur</span>
                  <span>→</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const safeIndex = activeIndex >= list.length ? 0 : activeIndex;
  const currentProker = list[safeIndex];
  const currentDescription =
    currentProker.description ||
    currentProker.summary ||
    prokerDescription;

  const handlePrev = () => {
    setActiveIndex((prev) => (prev <= 0 ? list.length - 1 : prev - 1));
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev >= list.length - 1 ? 0 : prev + 1));
  };

  return (
    <section className="relative pb-10 pt-4 sm:pb-14">
      <Sparkle className="left-[6%] top-24 hidden md:block" size={22} delay={0.9} />
      <div className="mx-auto max-w-[1440px] space-y-12 px-4 sm:px-8 lg:px-12 xl:px-16">
        {/* Header seksi: judul di mobile & desktop; subjudul header di desktop */}
        <div className="mx-auto max-w-4xl space-y-3 text-center">
          <h2 className="text-4xl font-bold sm:text-5xl lg:text-6xl" style={{ color: GOLD }}>
            Program Kerja Kami
          </h2>
          <p className="hidden text-base leading-relaxed text-zinc-100 sm:text-lg lg:text-xl lg:block">
            UKM Perisai (Pusat Pengembangan Riset Mahasiswa) memiliki beberapa program kerja
            sebagai penunjang mahasiswa inovatif
          </p>
        </div>

        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-14">
          {/* Kiri: poster bertumpuk, Pelajari Selengkapnya, dan caption header pada mobile */}
          <div className="flex flex-col items-center justify-center lg:col-span-5">
            <div className="relative pl-12 sm:pl-16">
              {/* Kontainer stack kartu: tinggi terkunci sama persis dengan poster */}
              <div className="relative w-64 sm:w-76 lg:w-80 xl:w-88">
                {/* Kartu-kartu belakang */}
                {[40, 26, 13].map((offset, i) => (
                  <div
                    key={offset}
                    aria-hidden
                    onClick={handleNext}
                    className="absolute inset-y-0 w-full rounded-2xl border-2 cursor-pointer transition-transform hover:-translate-x-1"
                    style={{
                      left: `-${offset}px`,
                      borderColor: `${GOLD}77`,
                      background: "#202026",
                      opacity: 0.5 + i * 0.2,
                    }}
                  />
                ))}

                {/* Poster utama: Default Obsidian Gold Card jika tidak ada cover khusus */}
                {currentProker.coverImageUrl && !currentProker.coverImageUrl.includes("og-default") ? (
                  <div
                    className="relative aspect-[4/5] w-full overflow-hidden rounded-2xl border-[3px] shadow-2xl"
                    style={{ borderColor: GOLD }}
                  >
                    <Image
                      src={currentProker.coverImageUrl}
                      alt={currentProker.name}
                      fill
                      sizes="(max-width: 640px) 256px, (max-width: 1024px) 304px, 352px"
                      className="object-cover"
                    />
                  </div>
                ) : (
                  <div
                    className="relative aspect-[4/5] w-full overflow-hidden rounded-2xl border-[3px] p-6 sm:p-7 shadow-2xl flex flex-col justify-between text-center bg-gradient-to-br from-[#292931] via-[#202026] to-[#161619]"
                    style={{ borderColor: GOLD }}
                  >
                    {/* Ambient Glows */}
                    <div className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-[#FFB22C]/15 blur-2xl" />
                    <div className="pointer-events-none absolute -left-12 -bottom-12 h-36 w-36 rounded-full bg-[#FFA000]/10 blur-2xl" />

                    {/* Header Tag */}
                    <div className="relative z-10 flex items-center justify-between gap-2">
                      <span
                        className="rounded-full px-3 py-1 text-[10px] sm:text-xs font-extrabold uppercase tracking-widest backdrop-blur-md truncate"
                        style={{
                          background: "rgba(27, 27, 31, 0.85)",
                          color: GOLD,
                          border: `1px solid ${GOLD}66`,
                        }}
                      >
                        ✦ {currentProker.department?.code || currentProker.department?.name || "PROGRAM UNGGULAN"} ✦
                      </span>
                      <span className="text-xs text-[#FFB22C] font-bold shrink-0">
                        {list.length > 1 ? `${safeIndex + 1}/${list.length}` : "2026"}
                      </span>
                    </div>

                    {/* Center Emblem: Futuristic Gold Shield Box & Title */}
                    <div className="relative z-10 my-auto flex flex-col items-center justify-center py-2">
                      <div className="relative mb-3 flex h-20 w-20 sm:h-24 sm:w-24 items-center justify-center rounded-3xl border border-[#FFB22C]/40 bg-[#FFB22C]/10 shadow-[0_0_25px_rgba(255,178,44,0.25)] backdrop-blur-md transition-transform duration-300 hover:scale-105">
                        <Image
                          src="/logoperisaii.webp"
                          alt="Logo PERISAI UMI"
                          width={64}
                          height={64}
                          className="h-14 w-14 sm:h-16 sm:w-16 object-contain drop-shadow"
                        />
                      </div>
                      <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-[#FFB22C]">
                        {currentProker.department?.name || "UKM PERISAI UMI"}
                      </span>
                      <h4 className="mt-1 text-lg sm:text-xl font-black text-white line-clamp-2 leading-tight">
                        {currentProker.name}
                      </h4>
                    </div>

                    {/* Bottom Footer Info */}
                    <div className="relative z-10 border-t border-white/10 pt-3">
                      <p className="text-[10px] sm:text-xs text-zinc-300 font-medium truncate">
                        {currentProker.targetDate || "Pusat Pengembangan Riset Mahasiswa"}
                      </p>
                      <div className="mt-1 flex items-center justify-center gap-2 text-[10px] font-bold text-[#FFB22C]">
                        <span>Inovasi</span>
                        <span>•</span>
                        <span>Penelitian</span>
                        <span>•</span>
                        <span>Prestasi</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Tombol panah di sisi kiri poster utama */}
                <button
                  type="button"
                  onClick={handlePrev}
                  aria-label="Program sebelumnya"
                  className="absolute -left-4 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-[#1b1b1f] text-xl font-bold shadow-lg ring-2 ring-white transition hover:scale-110 active:scale-95 cursor-pointer"
                  style={{ color: GOLD }}
                >
                  ←
                </button>

                {list.length > 1 && (
                  <button
                    type="button"
                    onClick={handleNext}
                    aria-label="Program selanjutnya"
                    className="absolute -right-4 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-[#1b1b1f] text-xl font-bold shadow-lg ring-2 ring-white transition hover:scale-110 active:scale-95 cursor-pointer"
                    style={{ color: GOLD }}
                  >
                    →
                  </button>
                )}
              </div>

              {/* Indikator dot jika lebih dari 1 proker */}
              {list.length > 1 && (
                <div className="mt-4 flex w-64 sm:w-76 lg:w-80 xl:w-88 items-center justify-center gap-1.5">
                  {list.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      aria-label={`Pilih program kerja ${item.name}`}
                      className={`h-2 rounded-full transition-all cursor-pointer ${
                        idx === safeIndex
                          ? "w-6 bg-[#FFB22C]"
                          : "w-2 bg-white/25 hover:bg-white/50"
                      }`}
                    />
                  ))}
                </div>
              )}

              {/* Tautan Pelajari Selengkapnya PAS persis di bawah gambar poster */}
              <div className="mt-4 w-64 text-center sm:w-76 lg:w-80 xl:w-88">
                <Link
                  href="/tentang/sumber-daya#proker"
                  className="inline-flex items-center gap-2 text-base font-bold underline underline-offset-4 transition hover:brightness-125"
                  style={{ color: GOLD }}
                >
                  Pelajari Selengkapnya <span>→</span>
                </Link>
              </div>
            </div>

            {/* Caption header pada tampilan mobile: tampil tepat setelah gambar */}
            <p className="mx-auto max-w-sm pt-6 text-center text-sm leading-relaxed text-zinc-100 lg:hidden">
              {currentDescription}
            </p>
          </div>

          {/* Kanan: kotak penjelasan program (dihilangkan di mobile, tetap ada di desktop) */}
          <div
            className="relative hidden rounded-3xl border-[3px] p-8 sm:p-10 lg:col-span-7 lg:block lg:p-12 shadow-2xl"
            style={{ borderColor: GOLD }}
          >
            {currentProker.department?.name && (
              <span className="inline-block mb-3 rounded-full border border-[#FFB22C]/40 bg-[#FFB22C]/10 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#FFB22C]">
                {currentProker.department.name}
              </span>
            )}
            <h3 className="text-3xl font-bold sm:text-4xl lg:text-5xl" style={{ color: GOLD }}>
              {currentProker.name}
            </h3>
            <p className="mt-3 text-xl sm:text-2xl font-semibold">
              {currentProker.targetDate ? `Target Pelaksanaan: ${currentProker.targetDate}` : "Salam Inovator"}
            </p>
            <p className="mt-6 whitespace-pre-line text-base sm:text-lg leading-relaxed text-zinc-100">
              {currentDescription}
            </p>
            {currentProker.objectives && currentProker.objectives !== currentDescription && (
              <div className="mt-6 pt-5 border-t border-white/10">
                <p className="text-xs font-bold uppercase tracking-wider text-[#FFB22C] mb-1.5">
                  Tujuan &amp; Indikator Keberhasilan
                </p>
                <p className="text-sm sm:text-base text-zinc-300 leading-relaxed whitespace-pre-line">
                  {currentProker.objectives}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
