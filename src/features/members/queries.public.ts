import { cache } from "react";
import { batchRead } from "@/lib/db";
import { normalizeMediaUrl } from "@/lib/media-url";

export interface PublicMemberItem {
  id: string;
  name: string;
  position: string;
  tier: string;
  photoUrl: string | null;
  linkedinUrl: string | null;
  instagramUsername?: string | null;
  department: { id: string; name: string } | null;
  orderIndex: number;
}

let cachedMembers: { data: PublicMemberItem[]; expiry: number } | null = null;

export const getPublicActiveMembers = cache(async function getPublicActiveMembers(): Promise<PublicMemberItem[]> {
  try {
    // Eksekusi Pembina & Fungsionaris dalam 1 single HTTP pipeline roundtrip ke Turso
    const [pembinaRows, kepengurusanRows] = await batchRead([
      {
        sql: `SELECT id_pembina, nama, gelar, jabatan, kategori, foto_url, linkedin, urutan
              FROM M_Pembina
              WHERE is_active = 1
              ORDER BY urutan ASC`,
      },
      {
        sql: `SELECT
                a.id_perisai, a.nama_lengkap, j.nama_jabatan, a.foto_url, a.linkedin, a.instagram,
                d.singkatan, d.nama_departemen AS nama_dept, d.slug AS slug_dept, j.level_hirarki, k.urutan
              FROM T_Kepengurusan k
              JOIN M_Anggota a ON k.id_perisai = a.id_perisai
              JOIN M_Jabatan j ON k.id_jabatan = j.id_jabatan
              LEFT JOIN M_Departemen d ON k.id_departemen = d.id_departemen
              JOIN M_Periode p ON k.id_periode = p.id_periode
              WHERE p.is_active = 1
              ORDER BY k.urutan ASC`,
      },
    ]);

    const pembinaMembers = pembinaRows.map((p, idx) => ({
      id: String(p.id_pembina),
      name: String(p.nama) + (p.gelar ? `, ${String(p.gelar)}` : ""),
      position: String(p.jabatan || ""),
      tier: String(p.kategori || "pembina").toLowerCase(),
      photoUrl: normalizeMediaUrl(p.foto_url ? String(p.foto_url) : null),
      linkedinUrl: p.linkedin ? String(p.linkedin) : null,
      department: null,
      orderIndex: Number(p.urutan ?? idx),
    }));

    if (kepengurusanRows && kepengurusanRows.length > 0) {
      const pengurusMembers = kepengurusanRows.map((k) => {
        const level = Number(k.level_hirarki ?? 5);
        let tier: "inti" | "kadep" | "staf" = "staf";
        if (level <= 2) {
          tier = "inti";
        } else if (level === 3) {
          tier = "kadep";
        }

        const singkatan = k.singkatan ? String(k.singkatan) : "";
        const deptName = (k.nama_dept ? String(k.nama_dept) : "") || singkatan;
        const posTitle =
          String(k.nama_jabatan || "") +
          (singkatan && level > 2 ? ` ${singkatan}` : "");

        return {
          id: String(k.id_perisai),
          name: String(k.nama_lengkap || ""),
          position: posTitle,
          tier,
          photoUrl: normalizeMediaUrl(k.foto_url ? String(k.foto_url) : null),
          linkedinUrl: k.linkedin ? String(k.linkedin) : null,
          instagramUsername: k.instagram ? String(k.instagram) : null,
          department: k.slug_dept ? { id: String(k.slug_dept), name: deptName } : null,
          orderIndex: Number(k.urutan ?? 0),
        };
      });

      const result = [...pembinaMembers, ...pengurusMembers];
      cachedMembers = { data: result, expiry: 0 };
      return result;
    }

    cachedMembers = { data: pembinaMembers, expiry: 0 };
    return pembinaMembers;
  } catch (err) {
    console.error("Gagal memuat anggota publik:", err);
    if (cachedMembers?.data) {
      return cachedMembers.data;
    }
    return [];
  }
});
