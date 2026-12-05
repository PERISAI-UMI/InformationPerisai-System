import Image from "next/image";
import Link from "next/link";
import { GOLD, GOLD_SOFT, BG, Sparkle } from "./visuals";

export interface MarqueeItem {
  href: string;
  title: string;
  caption: string;
  tag: string;
  date?: string;
  coverImageUrl?: string | null;
}

interface NewsMarqueeSectionProps {
  newsMarqueeItems: MarqueeItem[];
}

function hasCustomImage(url?: string | null): url is string {
  return Boolean(
    url &&
      !url.includes("og-default") &&
      !url.endsWith("default.jpg") &&
      (url.startsWith("http") || url.startsWith("/uploads") || url.startsWith("/images"))
  );
}

function NewsMarqueeCard({ card }: { card: MarqueeItem }) {
  const showImage = hasCustomImage(card.coverImageUrl);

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
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#141418] via-[#141418]/75 to-black/30" />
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
                d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
              />
            </svg>
          </div>
        </>
      )}

      {/* Top Row: Category Tag & Sparkle */}
      <div className="relative z-10 flex items-center justify-between gap-2">
        <span
          className="inline-block truncate max-w-[170px] rounded-full px-3 py-1 text-[10px] sm:text-xs font-bold uppercase tracking-wider backdrop-blur-md"
          style={{
            background: "rgba(27, 27, 31, 0.85)",
            color: GOLD_SOFT,
            border: `1px solid ${GOLD}55`,
          }}
        >
          {card.tag}
        </span>
        <span className="text-xs text-[#FFB22C] opacity-80 group-hover:scale-125 transition-transform">
          ✦
        </span>
      </div>

      {/* Center Emblem hanya saat tidak ada foto cover */}
      {!showImage && (
        <div className="relative z-10 my-auto flex flex-col items-center justify-center py-2">
          <div className="flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-2xl sm:rounded-3xl border border-[#FFB22C]/30 bg-[#FFB22C]/10 text-[#FFB22C] shadow-lg backdrop-blur-md transition-all duration-300 group-hover:scale-110 group-hover:border-[#FFB22C]/60 group-hover:bg-[#FFB22C]/20 group-hover:shadow-[0_0_20px_rgba(255,178,44,0.25)]">
            <svg className="h-7 w-7 sm:h-9 sm:w-9" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
              />
            </svg>
          </div>
          {card.date && (
            <span className="mt-2.5 text-[10px] sm:text-[11px] font-semibold text-zinc-400">
              {card.date}
            </span>
          )}
        </div>
      )}

      {/* Bottom Info: Title, Caption & Action Link */}
      <div className="relative z-10 mt-auto border-t border-white/15 pt-3">
        {showImage && card.date && (
          <p className="mb-1 text-[10px] sm:text-[11px] font-semibold text-zinc-300">
            {card.date}
          </p>
        )}
        <h3 className="line-clamp-2 text-sm sm:text-base font-bold text-white transition-colors duration-200 group-hover:text-[#FFB22C] leading-snug">
          {card.title}
        </h3>
        <p className="mt-1 line-clamp-2 text-[11px] sm:text-xs text-zinc-300 leading-relaxed font-normal">
          {card.caption}
        </p>

        <div className="mt-3 flex items-center justify-between text-[11px] sm:text-xs font-bold text-[#FFB22C]">
          <span>Eksplorasi Warta</span>
          <span className="inline-block transition-transform duration-200 group-hover:translate-x-1">→</span>
        </div>
      </div>
    </Link>
  );
}

export function NewsMarqueeSection({ newsMarqueeItems }: NewsMarqueeSectionProps) {
  const useMarquee = newsMarqueeItems.length >= 3;
  const trackItems = useMarquee
    ? (() => {
        const repeatHalf = Math.max(1, Math.ceil(6 / newsMarqueeItems.length));
        const halfTrack = Array.from({ length: repeatHalf }, () => newsMarqueeItems).flat();
        return [...halfTrack, ...halfTrack];
      })()
    : newsMarqueeItems;

  return (
    <section className="relative pb-16 pt-4">
      <Sparkle className="left-[8%] top-10 hidden md:block" size={22} delay={0.3} />
      <Sparkle className="right-[8%] top-24 hidden md:block" size={26} delay={1.4} float />

      <div className="space-y-8">
        <h2
          className="text-center text-4xl font-bold uppercase sm:text-5xl lg:text-6xl"
          style={{ color: GOLD }}
        >
          Perisai News
        </h2>

        {newsMarqueeItems.length === 0 ? (
          <div className="mx-auto max-w-2xl px-4">
            <div className="rounded-3xl border border-dashed border-[#FFB22C]/30 bg-[#202026]/70 p-10 sm:p-12 text-center shadow-xl">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#FFB22C]/30 bg-[#FFB22C]/10 text-[#FFB22C]">
                <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.5}
                    d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
                  />
                </svg>
              </div>
              <h3 className="text-lg sm:text-xl font-bold text-white">
                Belum Ada Berita &amp; Kegiatan
              </h3>
              <p className="mt-2 text-xs sm:text-sm text-zinc-400 leading-relaxed">
                Belum ada artikel atau kabar kegiatan terbaru yang dipublikasikan saat ini.
              </p>
            </div>
          </div>
        ) : !useMarquee ? (
          <div className="mx-auto flex max-w-5xl flex-wrap items-stretch justify-center gap-6 px-4 py-4 sm:gap-8">
            {newsMarqueeItems.map((card, idx) => (
              <NewsMarqueeCard key={`news-static-${idx}`} card={card} />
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

            <div className="pr-marquee-track">
              {trackItems.map((card, idx) => (
                <div key={`news-${idx}`} className="shrink-0 pr-4 sm:pr-6 lg:pr-8">
                  <NewsMarqueeCard card={card} />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Caption & Tombol di Bawah Perisai News */}
        <div className="mx-auto max-w-4xl space-y-4 px-4 text-center sm:px-8">
          <p className="text-sm text-zinc-300 sm:text-base lg:text-lg">
            Ikuti berita terbaru, liputan kegiatan, artikel inovasi, dan kabar inspiratif dari civitas UKM PERISAI UMI.
          </p>
          <div className="flex justify-center pt-1">
            <Link
              href="/activity"
              className="group inline-flex items-center gap-2 rounded-full border px-7 py-3 text-xs font-bold shadow-lg transition-all duration-300 hover:scale-105 hover:brightness-110 sm:text-base"
              style={{
                borderColor: GOLD,
                color: GOLD,
                background: "rgba(27, 27, 31, 0.85)",
              }}
            >
              <span>Pelajari Selengkapnya</span>
              <span className="transition-transform duration-300 group-hover:translate-x-1">→</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
