import { cache } from "react";
import { batchRead } from "@/lib/db";

export interface PublicDepartmentItem {
  id: string;
  name: string;
  code: string;
  slug: string;
  shortDescription: string;
  description: string;
  vision: string;
  mission: string;
  groupPhotoUrl: string | null;
  programNames: string[];
  isActive: boolean;
  orderIndex: number;
  _count: {
    members: number;
    workPrograms: number;
  };
}

let cachedDepartments: { data: PublicDepartmentItem[]; expiry: number } | null = null;

export function invalidateDepartmentsCache(): void {
  cachedDepartments = null;
}

export const getPublicDepartments = cache(async function getPublicDepartments(): Promise<PublicDepartmentItem[]> {
  try {
    // 1 single HTTP pipeline untuk departemen + proker + agregasi jumlah pengurus aktif
    const [depts, prokerRows, memberCounts] = await batchRead([
      {
        sql: `SELECT id_departemen, nama_departemen, singkatan, slug, deskripsi_singkat,
                     tupoksi_utama, visi, misi, foto_grup, is_active, urutan
              FROM M_Departemen
              WHERE is_active = 1
              ORDER BY urutan ASC`,
      },
      {
        sql: `SELECT id_departemen, nama_proker
              FROM T_Proker
              WHERE status NOT IN ('cancelled', 'CANCELLED', 'dibatalkan', 'draft', 'DRAFT')
              ORDER BY urutan ASC, id_proker DESC`,
      },
      {
        sql: `SELECT id_departemen, COUNT(*) AS cnt
              FROM T_Kepengurusan
              WHERE status = 'aktif' AND id_departemen IS NOT NULL
              GROUP BY id_departemen`,
      },
    ]);

    const prokerByDept = new Map<number, string[]>();
    for (const p of prokerRows) {
      const deptId = Number(p.id_departemen);
      const arr = prokerByDept.get(deptId) || [];
      arr.push(String(p.nama_proker || ""));
      prokerByDept.set(deptId, arr);
    }

    const memberCountByDept = new Map<number, number>();
    for (const c of memberCounts) {
      memberCountByDept.set(Number(c.id_departemen), Number(c.cnt ?? 0));
    }

    const result = depts.map((d) => {
      const deptId = Number(d.id_departemen);
      const programNames = prokerByDept.get(deptId) || [];
      return {
        id: String(deptId),
        name: String(d.nama_departemen || ""),
        code: String(d.singkatan || String(d.slug || "").toUpperCase()),
        slug: String(d.slug || ""),
        shortDescription: String(d.deskripsi_singkat || ""),
        description: String(d.tupoksi_utama || ""),
        vision: String(d.visi || ""),
        mission: String(d.misi || ""),
        groupPhotoUrl: d.foto_grup ? String(d.foto_grup) : null,
        programNames,
        isActive: Boolean(d.is_active),
        orderIndex: Number(d.urutan ?? 0),
        _count: {
          members: memberCountByDept.get(deptId) || 0,
          workPrograms: programNames.length,
        },
      };
    });

    cachedDepartments = { data: result, expiry: 0 };
    return result;
  } catch (err) {
    console.warn("Notice: failed to load departments:", err);
    return cachedDepartments ? cachedDepartments.data : [];
  }
});

export const getPublicDepartmentBySlug = cache(async function getPublicDepartmentBySlug(slug: string) {
  try {
    // 1 single HTTP pipeline (menggantikan 5 query nested Prisma sekuensial)
    const [deptRows, memberRows, prokerRows] = await batchRead([
      {
        sql: `SELECT id_departemen, nama_departemen, slug, deskripsi_singkat, tupoksi_utama, visi, misi
              FROM M_Departemen
              WHERE slug = ? AND is_active = 1
              LIMIT 1`,
        args: [slug],
      },
      {
        sql: `SELECT a.id_perisai, a.nama_lengkap, a.linkedin, a.instagram, a.foto_url, j.nama_jabatan
              FROM T_Kepengurusan k
              JOIN M_Departemen d ON d.id_departemen = k.id_departemen
              JOIN M_Anggota a ON a.id_perisai = k.id_perisai
              LEFT JOIN M_Jabatan j ON j.id_jabatan = k.id_jabatan
              WHERE d.slug = ? AND d.is_active = 1 AND k.status = 'aktif'
              ORDER BY k.urutan ASC`,
        args: [slug],
      },
      {
        sql: `SELECT pr.id_proker, pr.nama_proker, pr.slug, pr.deskripsi
              FROM T_Proker pr
              JOIN M_Departemen d ON d.id_departemen = pr.id_departemen
              WHERE d.slug = ? AND d.is_active = 1
                AND pr.status NOT IN ('cancelled', 'CANCELLED', 'dibatalkan', 'draft', 'DRAFT')
              ORDER BY pr.urutan ASC`,
        args: [slug],
      },
    ]);

    const dept = deptRows[0];
    if (!dept) return null;

    return {
      id: String(dept.id_departemen),
      name: String(dept.nama_departemen || ""),
      slug: String(dept.slug || ""),
      shortDescription: dept.deskripsi_singkat ? String(dept.deskripsi_singkat) : null,
      description: dept.tupoksi_utama ? String(dept.tupoksi_utama) : null,
      vision: dept.visi ? String(dept.visi) : null,
      mission: dept.misi ? String(dept.misi) : null,
      members: memberRows.map((m) => ({
        id: String(m.id_perisai || ""),
        name: String(m.nama_lengkap || "Anggota"),
        position: String(m.nama_jabatan || "Pengurus"),
        linkedinUrl: m.linkedin ? String(m.linkedin) : null,
        instagramUsername: m.instagram ? String(m.instagram) : null,
        photoUrl: m.foto_url ? String(m.foto_url) : null,
      })),
      workPrograms: prokerRows.map((p) => ({
        id: String(p.id_proker),
        title: String(p.nama_proker || ""),
        slug: String(p.slug || ""),
        summary: p.deskripsi ? String(p.deskripsi) : null,
        content: p.deskripsi ? String(p.deskripsi) : null,
      })),
    };
  } catch (err) {
    console.error("Gagal mengambil departemen:", err);
    return null;
  }
});
