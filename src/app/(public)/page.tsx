import { batchRead } from "@/lib/db";
import { getPublicSettings } from "@/features/settings/queries.public";
import type { PublicWorkProgramItem } from "@/features/work-programs/queries.public";
import { toYouTubeEmbedUrl, toYouTubeWatchUrl } from "@/lib/youtube";
import { formatDateIndonesian, parseDate } from "@/lib/dates";

import { BG, GOLD, Connector, Sparkle } from "./_components/visuals";
import { HeroSection } from "./_components/HeroSection";
import { VideoSection } from "./_components/VideoSection";
import { FocusProgramSection } from "./_components/FocusProgramSection";
import { StatisticsSection } from "./_components/StatisticsSection";
import { NewsMarqueeSection, MarqueeItem } from "./_components/NewsMarqueeSection";
import { OpportunitiesMarqueeSection, OpportunityMarqueeItem } from "./_components/OpportunitiesMarqueeSection";
import { PerisaiStoreSection } from "./_components/PerisaiStoreSection";

// 5 menit ISR + on-demand revalidatePath("/") dari panel admin saat ada perubahan data
export const revalidate = 300;

export default async function HomePage() {
  // Seluruh data beranda dimuat dalam 1 single HTTP pipeline ke Turso paralel dengan settings
  // (memangkas 13 query Prisma sekuensial melalui Mutex -> 1 roundtrip ~95ms)
  const [batchResult, publicSettings] = await Promise.all([
    batchRead([
      {
        sql: `SELECT id_berita, judul, slug, kategori, ringkasan, tanggal_publish
              FROM T_Berita
              WHERE status IN ('published', 'PUBLISHED')
              ORDER BY is_featured DESC, tanggal_publish DESC
              LIMIT 12`,
      },
      {
        sql: `SELECT
                pr.id_proker, pr.nama_proker, pr.slug, pr.deskripsi, pr.indikator_keberhasilan,
                pr.target_pelaksanaan, pr.status, pr.foto_cover, pr.foto_dokumentasi,
                d.id_departemen AS dept_id, d.nama_departemen AS dept_name,
                d.slug AS dept_slug, d.singkatan AS dept_code,
                pe.nama_periode AS periode_name
              FROM T_Proker pr
              LEFT JOIN M_Departemen d ON d.id_departemen = pr.id_departemen
              LEFT JOIN M_Periode pe ON pe.id_periode = pr.id_periode
              WHERE pr.status NOT IN ('cancelled', 'CANCELLED', 'dibatalkan', 'draft', 'DRAFT')
              ORDER BY pr.urutan ASC, pr.id_proker DESC`,
      },
      {
        sql: `SELECT
                (SELECT COUNT(*) FROM M_Pembina WHERE is_active = 1) +
                (SELECT COUNT(*) FROM T_Kepengurusan k
                 JOIN M_Periode p ON k.id_periode = p.id_periode
                 WHERE p.is_active = 1) AS total_members`,
      },
      {
        sql: `SELECT id_kompetisi, nama_kompetisi, slug, kategori, penyelenggara,
                     deskripsi, deadline_pendaftaran
              FROM T_Kompetisi
              WHERE status IN ('published', 'PUBLISHED', 'open', 'OPEN', 'aktif')
              ORDER BY deadline_pendaftaran ASC
              LIMIT 12`,
      },
    ]).catch((err) => {
      console.warn("Notice: failed to load homepage batch:", err);
      return [[], [], [], []] as Array<Array<Record<string, unknown>>>;
    }),
    getPublicSettings(),
  ]);

  const [postRows, prokerRows, memberCountRows, oppRows] = batchResult;

  const workPrograms: PublicWorkProgramItem[] = prokerRows.map((p) => ({
    id: String(p.id_proker),
    name: String(p.nama_proker || ""),
    title: String(p.nama_proker || ""),
    slug: String(p.slug || ""),
    summary: p.indikator_keberhasilan
      ? String(p.indikator_keberhasilan)
      : p.deskripsi
      ? String(p.deskripsi)
      : null,
    description: String(p.deskripsi || ""),
    objectives: p.indikator_keberhasilan ? String(p.indikator_keberhasilan) : null,
    targetDate: p.target_pelaksanaan ? String(p.target_pelaksanaan) : null,
    status: String(p.status || "rencana"),
    coverImageUrl: p.foto_cover ? String(p.foto_cover) : null,
    documentationUrl: p.foto_dokumentasi ? String(p.foto_dokumentasi) : null,
    department: p.dept_id
      ? {
          id: String(p.dept_id),
          name: String(p.dept_name || "Umum"),
          slug: String(p.dept_slug || "umum"),
          code: p.dept_code ? String(p.dept_code) : null,
        }
      : { id: "0", name: "Umum", slug: "umum", code: null },
    period: { name: String(p.periode_name || "Periode Berjalan") },
  }));

  const activeMemberCount = Number(memberCountRows[0]?.total_members ?? 0);

  const videoProfileUrl = publicSettings.video_profile_url || "https://www.youtube.com/embed/JWg_p9PfnTg?si=87vTr-0un14kRxu6";
  const videoProfileEmbedUrl = toYouTubeEmbedUrl(videoProfileUrl);
  const videoProfileWatchUrl = toYouTubeWatchUrl(videoProfileUrl);

  const alumniStat = publicSettings.stat_alumni_count || "300+";
  const pengurusCount =
    publicSettings.stat_pengurus_count ||
    (activeMemberCount > 0 ? activeMemberCount : "42");
  const alumniEra = publicSettings.stat_alumni_era_label || "2014 – Sekarang";
  const activePeriodLabel = publicSettings.stat_active_period_label || "Periode 2026/2027";

  // Berita 100% dari database (tanpa data dummy jika kosong)
  const dbNewsItems: MarqueeItem[] = postRows.map((p) => {
    const publishedIso = parseDate(p.tanggal_publish as number | null)?.toISOString() || null;
    const excerpt = p.ringkasan ? String(p.ringkasan) : null;
    return {
      href: `/activity/${String(p.slug || "")}`,
      title: String(p.judul || ""),
      caption: (excerpt || (publishedIso ? formatDateIndonesian(publishedIso) : "Berita Terbaru")).slice(0, 140),
      tag: String(p.kategori || "Berita"),
      date: publishedIso ? formatDateIndonesian(publishedIso) : "Terbaru",
    };
  });

  const newsMarqueeItems: MarqueeItem[] =
    dbNewsItems.length === 0
      ? []
      : (() => {
          const repeatHalf = Math.max(1, Math.ceil(6 / dbNewsItems.length));
          const halfTrack = Array.from({ length: repeatHalf }, () => dbNewsItems).flat();
          return [...halfTrack, ...halfTrack];
        })();

  // Peluang & Lomba 100% dari database (tanpa data dummy jika kosong)
  const dbOpportunityItems: OpportunityMarqueeItem[] = oppRows.map((op) => {
    const deadlineIso = parseDate(op.deadline_pendaftaran as number | null)?.toISOString() || null;
    const organizer = String(op.penyelenggara || "PERISAI UMI");
    const desc = String(op.deskripsi || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    return {
      href: `/competition/${String(op.slug || "")}`,
      title: String(op.nama_kompetisi || ""),
      caption: (desc || organizer || "Kompetisi Mahasiswa").slice(0, 140),
      tag: String(op.kategori || "LOMBA"),
      date: deadlineIso ? `Tenggat: ${formatDateIndonesian(deadlineIso)}` : "Terbuka",
      organizer,
    };
  });

  const opportunityMarqueeItems: OpportunityMarqueeItem[] =
    dbOpportunityItems.length === 0
      ? []
      : (() => {
          const repeatHalf = Math.max(1, Math.ceil(6 / dbOpportunityItems.length));
          const halfTrack = Array.from({ length: repeatHalf }, () => dbOpportunityItems).flat();
          return [...halfTrack, ...halfTrack];
        })();

  return (
    <div
      className="relative overflow-hidden text-white selection:bg-[#FFB22C] selection:text-[#1b1b1f]"
      style={{ background: BG }}
    >
      {/* Keyframes animasi */}
      <style>{`
        @keyframes pr-twinkle {
          0%, 100% { opacity: .45; transform: scale(.75) rotate(0deg); }
          50%      { opacity: 1;   transform: scale(1.25) rotate(25deg); }
        }
        @keyframes pr-float {
          0%, 100% { transform: translateY(0) rotate(0deg) scale(1); opacity: .9; }
          50%      { transform: translateY(-14px) rotate(20deg) scale(1.15); opacity: 1; }
        }
        @keyframes pr-flow {
          from { stroke-dashoffset: 0.1; }
          to   { stroke-dashoffset: -0.9; }
        }
        @keyframes pr-glow {
          0%, 100% { opacity: .55; }
          50%      { opacity: .9; }
        }
        @keyframes pr-marquee {
          0% { transform: translateX(0%); }
          100% { transform: translateX(-50%); }
        }
        @keyframes pr-shimmer {
          0% { transform: translateX(-120%); }
          100% { transform: translateX(250%); }
        }
        .pr-marquee-track {
          display: flex;
          width: max-content;
          animation: pr-marquee 70s linear infinite;
          will-change: transform;
        }
        .pr-marquee-track:hover {
          animation-play-state: paused;
        }
        .pr-marquee-track-alt {
          display: flex;
          width: max-content;
          animation: pr-marquee 80s linear infinite;
          will-change: transform;
        }
        .pr-marquee-track-alt:hover {
          animation-play-state: paused;
        }
        /* Sembunyikan scrollbar di browser */
        html, body {
          scrollbar-width: none !important;
          -ms-overflow-style: none !important;
        }
        html::-webkit-scrollbar, body::-webkit-scrollbar {
          display: none !important;
          width: 0 !important;
          height: 0 !important;
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="pr-"], path[style*="pr-"], .pr-marquee-track, .pr-marquee-track-alt {
            animation: none !important;
          }
        }
      `}</style>

      {/* Ambient glow oranye */}
      <div
        className="pointer-events-none absolute -left-24 top-24 h-72 w-48 rounded-full blur-3xl"
        style={{ background: `${GOLD}55`, animation: "pr-glow 6s ease-in-out infinite" }}
      />
      <div
        className="pointer-events-none absolute -right-24 top-[58rem] hidden h-72 w-48 rounded-full blur-3xl md:block"
        style={{ background: `${GOLD}44`, animation: "pr-glow 7s ease-in-out 1s infinite" }}
      />
      <div
        className="pointer-events-none absolute -left-24 top-[130rem] hidden h-72 w-48 rounded-full blur-3xl md:block"
        style={{ background: `${GOLD}44`, animation: "pr-glow 7s ease-in-out 2s infinite" }}
      />

      {/* 1. HERO SECTION */}
      <HeroSection />

      {/* Garis: Hero -> Video */}
      <Connector
        paths={["M140 0 C 140 150, 260 190, 420 150 C 560 115, 640 120, 700 200"]}
      >
        <Sparkle className="left-[40%] top-[62%]" size={34} delay={0.3} float />
        <Sparkle className="left-[57%] top-[40%]" size={42} delay={1} />
      </Connector>

      {/* 2. VIDEO PROFILE */}
      <VideoSection
        videoProfileEmbedUrl={videoProfileEmbedUrl}
        videoProfileWatchUrl={videoProfileWatchUrl}
      />

      {/* Garis: Video -> Program Kerja */}
      <Connector paths={["M640 0 C 640 120, 500 80, 500 200"]} />

      {/* 3. PROGRAM KERJA UNGGULAN (100% dari database) */}
      <FocusProgramSection programs={workPrograms} />

      {/* Garis: Program -> Statistik */}
      <Connector paths={["M200 0 C 200 130, 500 70, 500 200"]} />

      {/* 4. STATISTIK INOVATOR */}
      <StatisticsSection
        alumniStat={alumniStat}
        pengurusCount={pengurusCount}
        alumniEra={alumniEra}
        activePeriodLabel={activePeriodLabel}
      />

      {/* Garis: Statistik -> News */}
      <Connector
        paths={[
          "M200 0 C 200 120, 500 70, 500 200",
          "M800 0 C 800 120, 500 70, 500 200",
        ]}
      >
        <Sparkle className="left-[50%] top-[45%] -translate-x-1/2" size={30} delay={0.4} />
      </Connector>

      {/* 5. PERISAI NEWS (100% dari database) */}
      <NewsMarqueeSection newsMarqueeItems={newsMarqueeItems} />

      {/* Garis: News -> Info Lomba */}
      <Connector
        paths={[
          "M300 0 C 300 100, 500 100, 500 200",
          "M700 0 C 700 100, 500 100, 500 200",
        ]}
      >
        <Sparkle className="left-[50%] top-[45%] -translate-x-1/2" size={30} delay={0.5} />
      </Connector>

      {/* 6. INFO LOMBA & KOMPETISI (100% dari database) */}
      <OpportunitiesMarqueeSection opportunityMarqueeItems={opportunityMarqueeItems} />

      {/* Garis: Info Lomba -> Perisai Store */}
      <Connector
        paths={[
          "M300 0 C 300 100, 500 100, 500 200",
          "M700 0 C 700 100, 500 100, 500 200",
        ]}
      >
        <Sparkle className="left-[50%] top-[45%] -translate-x-1/2" size={30} delay={0.6} />
      </Connector>

      {/* 7. PERISAI STORE */}
      <PerisaiStoreSection
        whatsappPhone={publicSettings.contact_phone}
        storeUrl={publicSettings.store_url}
      />
    </div>
  );
}
