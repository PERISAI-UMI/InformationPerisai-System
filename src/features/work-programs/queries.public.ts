import { cache } from "react";
import prisma from "@/lib/db";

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

export const getPublicWorkPrograms = cache(async function getPublicWorkPrograms({
  departmentSlug,
}: { departmentSlug?: string } = {}): Promise<PublicWorkProgramItem[]> {
  // Tampilkan semua program kerja aktif (planned, ongoing, completed, published, rencana, berjalan, selesai) kecuali yang dibatalkan/cancelled
  const whereClause: {
    status: { notIn: string[] };
    departemen?: { slug: string };
  } = {
    status: {
      notIn: ["cancelled", "CANCELLED", "dibatalkan", "draft", "DRAFT"],
    },
  };

  if (departmentSlug) {
    whereClause.departemen = { slug: departmentSlug };
  }

  try {
    const programs = await prisma.tProker.findMany({
      where: whereClause,
      select: {
        idProker: true,
        namaProker: true,
        slug: true,
        deskripsi: true,
        indikatorKeberhasilan: true,
        targetPelaksanaan: true,
        status: true,
        fotoCover: true,
        fotoDokumentasi: true,
        departemen: {
          select: {
            idDepartemen: true,
            namaDepartemen: true,
            slug: true,
            singkatan: true,
          },
        },
        periode: {
          select: {
            namaPeriode: true,
          },
        },
      },
      orderBy: [{ urutan: "asc" }, { idProker: "desc" }],
    });

    const result = programs.map((p) => ({
      id: String(p.idProker),
      name: p.namaProker,
      title: p.namaProker,
      slug: p.slug,
      summary: p.indikatorKeberhasilan || p.deskripsi,
      description: p.deskripsi || "",
      objectives: p.indikatorKeberhasilan || null,
      targetDate: p.targetPelaksanaan || null,
      status: p.status,
      coverImageUrl: p.fotoCover || null,
      documentationUrl: p.fotoDokumentasi || null,
      department: p.departemen
        ? {
            id: String(p.departemen.idDepartemen),
            name: p.departemen.namaDepartemen,
            slug: p.departemen.slug,
            code: p.departemen.singkatan,
          }
        : {
            id: "0",
            name: "Umum",
            slug: "umum",
            code: null,
          },
      period: {
        name: p.periode?.namaPeriode || "Periode Berjalan",
      },
    }));

    return result;
  } catch (err) {
    console.warn("Notice: failed to load T_Proker:", err);
    if (cachedWorkPrograms) {
      return cachedWorkPrograms.data;
    }
    return [];
  }
});

export const getPublicWorkProgramBySlug = cache(async function getPublicWorkProgramBySlug(slug: string) {
  try {
    const p = await prisma.tProker.findFirst({
      where: {
        slug,
        status: {
          notIn: ["cancelled", "CANCELLED", "dibatalkan"],
        },
      },
      select: {
        idProker: true,
        namaProker: true,
        slug: true,
        deskripsi: true,
        indikatorKeberhasilan: true,
        targetPelaksanaan: true,
        status: true,
        fotoCover: true,
        fotoDokumentasi: true,
        departemen: {
          select: {
            idDepartemen: true,
            namaDepartemen: true,
            slug: true,
            singkatan: true,
          },
        },
        periode: {
          select: {
            namaPeriode: true,
          },
        },
      },
    });

    if (!p) return null;

    return {
      id: String(p.idProker),
      name: p.namaProker,
      title: p.namaProker,
      slug: p.slug,
      summary: p.indikatorKeberhasilan || p.deskripsi,
      description: p.deskripsi || "",
      objectives: p.indikatorKeberhasilan || null,
      targetDate: p.targetPelaksanaan || null,
      status: p.status,
      coverImageUrl: p.fotoCover || null,
      department: p.departemen
        ? {
            id: String(p.departemen.idDepartemen),
            name: p.departemen.namaDepartemen,
            slug: p.departemen.slug,
            code: p.departemen.singkatan,
          }
        : {
            id: "0",
            name: "Umum",
            slug: "umum",
            code: null,
          },
      period: {
        name: p.periode?.namaPeriode || "Periode Berjalan",
      },
      images: p.fotoDokumentasi
        ? [{ mediaId: "dok-proker-1", url: p.fotoDokumentasi, caption: p.namaProker }]
        : [],
    };
  } catch (err) {
    console.error("Gagal mengambil program kerja:", err);
    return null;
  }
});
