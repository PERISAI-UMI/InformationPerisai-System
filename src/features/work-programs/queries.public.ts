import { cache } from "react";
import { queryRead, type SqlArg } from "@/lib/db";

export interface PublicWorkProgramItem {
  id: string;
  name: string;
  title: string;
  slug: string;
  summary: string | null;
  description: string;
  objectives: string | null;
  targetDate: string | null;
  status: string;
  coverImageUrl: string | null;
  documentationUrl: string | null;
  department: {
    id: string;
    name: string;
    slug: string;
    code: string | null;
  };
  period: {
    name: string;
  };
}

let cachedWorkPrograms: { data: PublicWorkProgramItem[]; expiry: number; key: string } | null = null;

export function invalidateWorkProgramsCache(): void {
  cachedWorkPrograms = null;
}

interface RawProkerRow {
  id_proker: number;
  nama_proker: string;
  slug: string;
  deskripsi: string | null;
  indikator_keberhasilan: string | null;
  target_pelaksanaan: string | null;
  status: string;
  foto_cover: string | null;
  foto_dokumentasi: string | null;
  dept_id: number | null;
  dept_name: string | null;
  dept_slug: string | null;
  dept_code: string | null;
  periode_name: string | null;
}

function mapProkerRow(p: RawProkerRow): PublicWorkProgramItem {
  return {
    id: String(p.id_proker),
    name: p.nama_proker,
    title: p.nama_proker,
    slug: p.slug,
    summary: p.indikator_keberhasilan || p.deskripsi || null,
    description: p.deskripsi || "",
    objectives: p.indikator_keberhasilan || null,
    targetDate: p.target_pelaksanaan || null,
    status: p.status,
    coverImageUrl: p.foto_cover || null,
    documentationUrl: p.foto_dokumentasi || null,
    department: p.dept_id
      ? {
          id: String(p.dept_id),
          name: p.dept_name || "Umum",
          slug: p.dept_slug || "umum",
          code: p.dept_code || null,
        }
      : {
          id: "0",
          name: "Umum",
          slug: "umum",
          code: null,
        },
    period: {
      name: p.periode_name || "Periode Berjalan",
    },
  };
}

export const getPublicWorkPrograms = cache(async function getPublicWorkPrograms({
  departmentSlug,
}: { departmentSlug?: string } = {}): Promise<PublicWorkProgramItem[]> {
  try {
    // 1 single SQL JOIN (menggantikan 3 query Prisma sekuensial: T_Proker + M_Departemen + M_Periode)
    const args: SqlArg[] = [];
    const deptFilter = departmentSlug ? (args.push(departmentSlug), "AND d.slug = ?") : "";

    const rows = await queryRead<RawProkerRow>(
      `SELECT
        pr.id_proker, pr.nama_proker, pr.slug, pr.deskripsi, pr.indikator_keberhasilan,
        pr.target_pelaksanaan, pr.status, pr.foto_cover, pr.foto_dokumentasi,
        d.id_departemen AS dept_id, d.nama_departemen AS dept_name,
        d.slug AS dept_slug, d.singkatan AS dept_code,
        pe.nama_periode AS periode_name
      FROM T_Proker pr
      LEFT JOIN M_Departemen d ON d.id_departemen = pr.id_departemen
      LEFT JOIN M_Periode pe ON pe.id_periode = pr.id_periode
      WHERE pr.status NOT IN ('cancelled', 'CANCELLED', 'dibatalkan', 'draft', 'DRAFT')
      ${deptFilter}
      ORDER BY pr.urutan ASC, pr.id_proker DESC`,
      args
    );

    const result = rows.map(mapProkerRow);
    if (!departmentSlug) {
      cachedWorkPrograms = { data: result, expiry: 0, key: "all" };
    }
    return result;
  } catch (err) {
    console.warn("Notice: failed to load T_Proker:", err);
    if (!departmentSlug && cachedWorkPrograms) {
      return cachedWorkPrograms.data;
    }
    return [];
  }
});

export const getPublicWorkProgramBySlug = cache(async function getPublicWorkProgramBySlug(slug: string) {
  try {
    const rows = await queryRead<RawProkerRow>(
      `SELECT
        pr.id_proker, pr.nama_proker, pr.slug, pr.deskripsi, pr.indikator_keberhasilan,
        pr.target_pelaksanaan, pr.status, pr.foto_cover, pr.foto_dokumentasi,
        d.id_departemen AS dept_id, d.nama_departemen AS dept_name,
        d.slug AS dept_slug, d.singkatan AS dept_code,
        pe.nama_periode AS periode_name
      FROM T_Proker pr
      LEFT JOIN M_Departemen d ON d.id_departemen = pr.id_departemen
      LEFT JOIN M_Periode pe ON pe.id_periode = pr.id_periode
      WHERE pr.slug = ?
        AND pr.status NOT IN ('cancelled', 'CANCELLED', 'dibatalkan')
      LIMIT 1`,
      [slug]
    );

    const p = rows[0];
    if (!p) return null;

    const mapped = mapProkerRow(p);
    return {
      ...mapped,
      images: p.foto_dokumentasi
        ? [{ mediaId: "dok-proker-1", url: p.foto_dokumentasi, caption: p.nama_proker }]
        : [],
    };
  } catch (err) {
    console.error("Gagal mengambil program kerja:", err);
    return null;
  }
});
