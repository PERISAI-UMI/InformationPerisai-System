import Image from "next/image";
import Link from "next/link";
import { GOLD, GOLD_SOFT, BG, Sparkle } from "./visuals";

export interface OpportunityMarqueeItem {
  href: string;
  title: string;
  caption: string;
  tag: string;
  date?: string;
  organizer?: string;
  coverImageUrl?: string | null;
  isOpen?: boolean;
}

interface OpportunitiesMarqueeSectionProps {
  opportunityMarqueeItems: OpportunityMarqueeItem[];
}

function hasCustomImage(url?: string | null): url is string {
  return Boolean(
    url &&
      !url.includes("og-default") &&
      !url.endsWith("default.jpg") &&
      (url.startsWith("http") || url.startsWith("/uploads") || url.startsWith("/images"))
  );
}

function OpportunityMarqueeCard({ card }: { card: OpportunityMarqueeItem }) {
  const showImage = hasCustomImage(card.coverImageUrl);
  const isOpen = card.isOpen ?? true;

  return (
    <Link
      href={card.href}
      prefetch={false}
      className="group relative flex w-60 sm:w-68 md:w-72 lg:w-80 aspect-[4/5] flex-col justify-between overflow-hidden rounded-2xl sm:rounded-3xl border border-[#FFB22C]/40 bg-gradient-to-br from-[#292931] via-[#202026] to-[#161619] p-5 sm:p-6 shadow-xl transition-all duration-300 hover:-translate-y-2 hover:border-[#FFB22C] hover:shadow-[0_0_35px_rgba(255,178,44,0.22)]"
    >
      {showImage ? (
        <>
          <Image
            src={card.coverImageUrl!}
            alt={card.title}
            fill
            sizes="(max-width: 640px) 240px, (max-width: 1024px) 288px, 320px"
            className="object-cover transition-transform duration-500 ease-out group-hover:scale-105"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#141418] via-[#141418]/75 to-black/35" />
        </>
      ) : (
        <>
          <div className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-[#FFB22C]/10 blur-2xl group-hover:bg-[#FFB22C]/20 transition-all duration-500" />
          <div className="pointer-events-none absolute -left-12 -bottom-12 h-36 w-36 rounded-full bg-[#FFA000]/5 blur-2xl" />
          <div className="pointer-events-none absolute right-3 bottom-10 opacity-[0.03] group-hover:opacity-[0.06] transition-opacity select-none text-zinc-100">
            <svg className="h-32 w-32" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1}
                d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22M18 2H6v7a6 6 0 0 0 12 0V2Z"
              />
            </svg>
          </div>
        </>
      )}

      {/* Top Row: Category Tag & Status Tag */}
      <div className="relative z-10 flex items-center justify-between gap-2">
        <span
          className="inline-block truncate max-w-[115px] rounded-full px-3 py-1 text-[10px] sm:text-xs font-bold uppercase tracking-wider backdrop-blur-md"
          style={{
            background: "rgba(27, 27, 31, 0.85)",
            color: GOLD_SOFT,
            border: `1px solid ${GOLD}55`,
          }}
        >
          {card.tag}
        </span>
        <span
          className={
            isOpen
              ? "truncate max-w-[140px] text-[10px] sm:text-[11px] font-bold text-emerald-300 bg-emerald-950/80 border border-emerald-500/35 px-2.5 py-0.5 rounded-full backdrop-blur-md"
              : "truncate max-w-[140px] text-[10px] sm:text-[11px] font-bold text-zinc-300 bg-zinc-900/90 border border-white/15 px-2.5 py-0.5 rounded-full backdrop-blur-md"
          }
        >
          {card.date || (isOpen ? "Terbuka" : "Ditutup")}
        </span>
      </div>

      {/* Center Emblem hanya saat tidak ada poster */}
      {!showImage && (
        <div className="relative z-10 my-auto flex flex-col items-center justify-center py-2">
          <div className="flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-2xl sm:rounded-3xl border border-[#FFB22C]/30 bg-[#FFB22C]/10 text-[#FFB22C] shadow-lg backdrop-blur-md transition-all duration-300 group-hover:scale-110 group-hover:border-[#FFB22C]/60 group-hover:bg-[#FFB22C]/20 group-hover:shadow-[0_0_20px_rgba(255,178,44,0.25)]">
            <svg className="h-7 w-7 sm:h-9 sm:w-9" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22M18 2H6v7a6 6 0 0 0 12 0V2Z"
              />
            </svg>
          </div>
          {card.organizer && (
            <span className="mt-2.5 text-[10px] sm:text-[11px] font-semibold text-zinc-400 truncate max-w-[170px]">
              {card.organizer}
            </span>
          )}
        </div>
      )}

      {/* Bottom Info: Title, Caption & Action Link */}
      <div className="relative z-10 mt-auto border-t border-white/15 pt-3">
        {showImage && card.organizer && (
          <p className="mb-1 truncate text-[10px] sm:text-[11px] font-semibold text-zinc-300">
            {card.organizer}
          </p>
        )}
        <h3 className="line-clamp-2 text-sm sm:text-base font-bold text-white transition-colors duration-200 group-hover:text-[#FFB22C] leading-snug">
          {card.title}
        </h3>
        <p className="mt-1 line-clamp-2 text-[11px] sm:text-xs text-zinc-300 leading-relaxed font-normal">
          {card.caption}
        </p>

        <div className="mt-3 flex items-center justify-between text-[11px] sm:text-xs font-bold text-[#FFB22C]">
          <span>Detail Kompetisi</span>
          <span className="inline-block transition-transform duration-200 group-hover:translate-x-1">↗</span>
        </div>
      </div>
    </Link>
  );
}

export function OpportunitiesMarqueeSection({
  opportunityMarqueeItems,
}: OpportunitiesMarqueeSectionProps) {
  const useMarquee = opportunityMarqueeItems.length >= 3;
  const trackItems = useMarquee
    ? (() => {
        const repeatHalf = Math.max(1, Math.ceil(6 / opportunityMarqueeItems.length));
        const halfTrack = Array.from({ length: repeatHalf }, () => opportunityMarqueeItems).flat();
        return [...halfTrack, ...halfTrack];
      })()
    : opportunityMarqueeItems;

  return (
    <section className="relative pb-16 pt-4">
      <Sparkle className="left-[8%] top-8 hidden md:block" size={24} delay={0.8} float />
      <Sparkle className="right-[6%] top-12 hidden md:block" size={22} delay={1.1} />

      <div className="space-y-8">
        <h2
          className="text-center text-4xl font-bold uppercase sm:text-5xl lg:text-6xl"
          style={{ color: GOLD }}
        >
          Info Lomba
        </h2>

        {opportunityMarqueeItems.length === 0 ? (
          <div className="mx-auto max-w-2xl px-4">
            <div className="rounded-3xl border border-dashed border-[#FFB22C]/30 bg-[#202026]/70 p-10 sm:p-12 text-center shadow-xl">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#FFB22C]/30 bg-[#FFB22C]/10 text-[#FFB22C]">
                <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.5}
                    d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22M18 2H6v7a6 6 0 0 0 12 0V2Z"
                  />
                </svg>
              </div>
              <h3 className="text-lg sm:text-xl font-bold text-white">
                Belum Ada Info Lomba &amp; Peluang
              </h3>
              <p className="mt-2 text-xs sm:text-sm text-zinc-400 leading-relaxed">
                Belum ada informasi kompetisi, hibah riset, atau beasiswa yang tersedia saat ini.
              </p>
            </div>
          </div>
        ) : !useMarquee ? (
          <div className="mx-auto flex max-w-5xl flex-wrap items-stretch justify-center gap-6 px-4 py-4 sm:gap-8">
            {opportunityMarqueeItems.map((card, idx) => (
              <OpportunityMarqueeCard key={`opp-static-${idx}`} card={card} />
            ))}
          </div>
        ) : (
          <div className="relative w-full overflow-hidden py-4">
            <div
              className="pointer-events-none absolute inset-y-0 left-0 z-20 w-8 sm:w-24 lg:w-32"
              style={{
                background: `linear-gradient(to right, ${BG} 0%, transparent 100%)`,
              }}
            />
            <div
              className="pointer-events-none absolute inset-y-0 right-0 z-20 w-8 sm:w-24 lg:w-32"
              style={{
                background: `linear-gradient(to left, ${BG} 0%, transparent 100%)`,
              }}
            />

            <div className="pr-marquee-track-alt">
              {trackItems.map((card, idx) => (
                <div key={`opp-${idx}`} className="shrink-0 pr-4 sm:pr-6 lg:pr-8">
                  <OpportunityMarqueeCard card={card} />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Caption & Tombol di Bawah Info Lomba */}
        <div className="mx-auto max-w-4xl space-y-4 px-4 text-center sm:px-8">
          <p className="text-sm text-zinc-300 sm:text-base lg:text-lg">
            Raih prestasi dan pendanaan riset! Temukan berbagai peluang kompetisi ilmiah, olimpiade, dan inkubasi inovasi mahasiswa.
          </p>
          <div className="flex justify-center pt-1">
            <Link
              href="/competition"
              className="group inline-flex items-center gap-2 rounded-full border px-7 py-3 text-xs font-bold shadow-lg transition-all duration-300 hover:scale-105 hover:brightness-110 sm:text-base"
              style={{
                borderColor: GOLD,
                color: GOLD,
                background: "rgba(27, 27, 31, 0.85)",
              }}
            >
              <span>Lihat Semua Lomba</span>
              <span className="transition-transform duration-300 group-hover:translate-x-1">→</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
