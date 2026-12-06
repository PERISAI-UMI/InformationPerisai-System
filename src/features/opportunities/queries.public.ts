import { cache } from "react";
import { batchRead, type SqlArg } from "@/lib/db";
import { parseDate } from "@/lib/dates";
import { normalizeMediaUrl } from "@/lib/media-url";

export interface GetPublicOpportunitiesParams {
  type?: string;
  category?: string;
  search?: string;
  onlyOpen?: boolean;
}

export interface PublicOpportunityResult {
  items: Array<{
    id: string;
    type: string;
    title: string;
    slug: string;
    category: string;
    organizer: string;
    description: string;
    deadlineAt: string | null;
    registrationUrl: string | null;
    coverImageUrl: string;
    status: string;
    isOpen: boolean;
    daysLeft: number | null;
    isUrgent: boolean;
  }>;
  typeCounts: Record<string, number>;
  total: number;
}

const PUBLIC_STATUS_SQL = `status IN ('published', 'PUBLISHED', 'open', 'OPEN', 'aktif')`;

export const getPublicOpportunities = cache(async function getPublicOpportunities({
  type,
  category,
  search,
  onlyOpen = false,
}: GetPublicOpportunitiesParams = {}): Promise<PublicOpportunityResult> {
  const now = Math.floor(Date.now() / 1000);

  const conditions: string[] = [PUBLIC_STATUS_SQL];
  const args: SqlArg[] = [];

  if (type && type !== "Semua") {
    conditions.push(`LOWER(tipe) = ?`);
    args.push(type.toLowerCase());
  }

  if (category && category !== "Semua") {
    conditions.push(`kategori = ?`);
    args.push(category);
  }

  if (search && search.trim() !== "") {
    const like = `%${search.trim()}%`;
    conditions.push(`(nama_kompetisi LIKE ? OR deskripsi LIKE ? OR penyelenggara LIKE ?)`);
    args.push(like, like, like);
  }

  if (onlyOpen) {
    conditions.push(`(deadline_pendaftaran IS NULL OR deadline_pendaftaran >= ?)`);
    args.push(now);
  }

  const whereSql = `WHERE ${conditions.join(" AND ")}`;

  try {
    // 1 single HTTP pipeline roundtrip (menggantikan 2 query Prisma sekuensial)
    const [items, groupedTypes] = await batchRead([
      {
        sql: `SELECT
                id_kompetisi, tipe, nama_kompetisi, slug, kategori, penyelenggara,
                deskripsi, deadline_pendaftaran, link_pendaftaran, link_poster, status
              FROM T_Kompetisi
              ${whereSql}
              ORDER BY deadline_pendaftaran ASC
              LIMIT 100`,
        args,
      },
      {
        sql: `SELECT tipe, COUNT(*) AS cnt
              FROM T_Kompetisi
              WHERE ${PUBLIC_STATUS_SQL}
              GROUP BY tipe`,
      },
    ]);

    const typeCounts: Record<string, number> = {
      Semua: 0,
      lomba: 0,
      beasiswa: 0,
      hibah: 0,
      seminar: 0,
    };

    for (const group of groupedTypes) {
      const cnt = Number(group.cnt ?? 0);
      typeCounts.Semua += cnt;
      const t = String(group.tipe || "lomba").toLowerCase();
      typeCounts[t] = (typeCounts[t] || 0) + cnt;
    }

    return {
      items: items.map((op) => {
        const deadlineSec = op.deadline_pendaftaran !== null && op.deadline_pendaftaran !== undefined
          ? Number(op.deadline_pendaftaran)
          : null;
        const isOpen = deadlineSec === null || deadlineSec >= now;
        const secondsLeft = deadlineSec !== null ? deadlineSec - now : null;
        const daysLeft = secondsLeft !== null ? Math.ceil(secondsLeft / 86400) : null;
        const isUrgent = daysLeft !== null && daysLeft <= 7 && daysLeft >= 0;
        const plainDesc = String(op.deskripsi || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 350);

        return {
          id: String(op.id_kompetisi),
          type: String(op.tipe || "lomba"),
          title: String(op.nama_kompetisi || ""),
          slug: String(op.slug || ""),
          category: String(op.kategori || "KOMPETISI"),
          organizer: String(op.penyelenggara || "PERISAI UMI"),
          description: plainDesc,
          deadlineAt: parseDate(deadlineSec)?.toISOString() || null,
          registrationUrl: op.link_pendaftaran ? String(op.link_pendaftaran) : null,
          coverImageUrl: normalizeMediaUrl(op.link_poster ? String(op.link_poster) : null) || "/og-default.webp",
          status: String(op.status || "published"),
          isOpen,
          daysLeft,
          isUrgent,
        };
      }),
      typeCounts,
      total: items.length,
    };
  } catch (err) {
    console.warn("Notice: failed to load T_Kompetisi:", err);
    return {
      items: [],
      typeCounts: { Semua: 0, lomba: 0, beasiswa: 0, hibah: 0, seminar: 0 },
      total: 0,
    };
  }
});

export const getPublicOpportunityBySlug = cache(async function getPublicOpportunityBySlug(slug: string) {
  const now = Math.floor(Date.now() / 1000);
  try {
    // 1 single HTTP pipeline roundtrip untuk detail kompetisi + peluang serupa
    const [opRows, relatedRows] = await batchRead([
      {
        sql: `SELECT
                id_kompetisi, tipe, nama_kompetisi, slug, kategori, penyelenggara,
                deskripsi, deadline_pendaftaran, link_pendaftaran, link_panduan, link_poster, status
              FROM T_Kompetisi
              WHERE slug = ? AND ${PUBLIC_STATUS_SQL}
              LIMIT 1`,
        args: [slug],
      },
      {
        sql: `SELECT
                id_kompetisi, tipe, nama_kompetisi, slug, kategori, penyelenggara,
                deadline_pendaftaran, link_poster
              FROM T_Kompetisi
              WHERE ${PUBLIC_STATUS_SQL}
                AND slug != ?
                AND (
                  tipe = (SELECT tipe FROM T_Kompetisi WHERE slug = ? LIMIT 1)
                  OR (SELECT tipe FROM T_Kompetisi WHERE slug = ? LIMIT 1) IS NULL
                )
              ORDER BY deadline_pendaftaran ASC
              LIMIT 3`,
        args: [slug, slug, slug],
      },
    ]);

    const op = opRows[0];
    if (!op) return null;

    const deadlineSec = op.deadline_pendaftaran !== null && op.deadline_pendaftaran !== undefined
      ? Number(op.deadline_pendaftaran)
      : null;
    const isOpen = deadlineSec === null || deadlineSec >= now;
    const secondsLeft = deadlineSec !== null ? deadlineSec - now : null;
    const daysLeft = secondsLeft !== null ? Math.ceil(secondsLeft / 86400) : null;
    const isUrgent = daysLeft !== null && daysLeft <= 7 && daysLeft >= 0;

    const relatedOpportunities = relatedRows.map((ro) => {
      const rDeadline = ro.deadline_pendaftaran !== null && ro.deadline_pendaftaran !== undefined
        ? Number(ro.deadline_pendaftaran)
        : null;
      const rIsOpen = rDeadline === null || rDeadline >= now;
      const rSecLeft = rDeadline !== null ? rDeadline - now : null;
      const rDaysLeft = rSecLeft !== null ? Math.ceil(rSecLeft / 86400) : null;

      return {
        id: String(ro.id_kompetisi),
        type: String(ro.tipe || "lomba"),
        title: String(ro.nama_kompetisi || ""),
        slug: String(ro.slug || ""),
        category: String(ro.kategori || "KOMPETISI"),
        organizer: String(ro.penyelenggara || "PERISAI UMI"),
        deadlineAt: parseDate(rDeadline)?.toISOString() || null,
        coverImageUrl: normalizeMediaUrl(ro.link_poster ? String(ro.link_poster) : null) || "/og-default.webp",
        isOpen: rIsOpen,
        daysLeft: rDaysLeft,
      };
    });

    return {
      id: String(op.id_kompetisi),
      type: String(op.tipe || "lomba"),
      title: String(op.nama_kompetisi || ""),
      slug: String(op.slug || ""),
      category: String(op.kategori || "KOMPETISI"),
      organizer: String(op.penyelenggara || "PERISAI UMI"),
      description: String(op.deskripsi || ""),
      deadlineAt: parseDate(deadlineSec)?.toISOString() || null,
      registrationUrl: op.link_pendaftaran ? String(op.link_pendaftaran) : null,
      guideUrl: op.link_panduan ? String(op.link_panduan) : null,
      coverImageUrl: normalizeMediaUrl(op.link_poster ? String(op.link_poster) : null) || "/og-default.webp",
      status: String(op.status || "published"),
      isOpen,
      daysLeft,
      isUrgent,
      relatedOpportunities,
    };
  } catch (err) {
    console.error("Gagal mengambil peluang:", err);
    return null;
  }
});
