import prisma, { batchRead, type SqlArg } from "@/lib/db";
import { normalizeMediaUrl } from "@/lib/media-url";

export async function getAdminMembers({
  periodId,
  search = "",
  page = 1,
  pageSize = 8,
}: {
  periodId?: string;
  search?: string;
  page?: number;
  pageSize?: number;
} = {}) {
  const numPeriod = periodId ? parseInt(periodId, 10) : undefined;
  const q = search.trim();
  const safePage = Math.max(1, Number.isFinite(page) ? page : 1);
  const skip = (safePage - 1) * pageSize;

  const conditions: string[] = [];
  const args: SqlArg[] = [];

  if (numPeriod && !isNaN(numPeriod)) {
    conditions.push(`k.id_periode = ?`);
    args.push(numPeriod);
  }
  if (q) {
    const like = `%${q}%`;
    conditions.push(
      `(a.nama_lengkap LIKE ? OR a.nim LIKE ? OR a.id_perisai LIKE ? OR j.nama_jabatan LIKE ? OR d.nama_departemen LIKE ?)`
    );
    args.push(like, like, like, like, like);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const baseFrom = `
    FROM T_Kepengurusan k
    LEFT JOIN M_Anggota a ON a.id_perisai = k.id_perisai
    LEFT JOIN M_Jabatan j ON j.id_jabatan = k.id_jabatan
    LEFT JOIN M_Departemen d ON d.id_departemen = k.id_departemen
    LEFT JOIN M_Periode p ON p.id_periode = k.id_periode
  `;

  // 1 single HTTP pipeline roundtrip (menggantikan 6 query nested Prisma sekuensial)
  const [members, countRows] = await batchRead([
    {
      sql: `SELECT
              k.id_kepengurusan, k.id_perisai, k.urutan, k.status,
              a.nama_lengkap, a.nim, a.foto_url,
              j.nama_jabatan,
              d.id_departemen AS dept_id, d.nama_departemen AS dept_name,
              p.id_periode AS period_id, p.nama_periode AS period_name
            ${baseFrom}
            ${whereSql}
            ORDER BY p.tahun_mulai DESC, k.urutan ASC
            LIMIT ? OFFSET ?`,
      args: [...args, pageSize, skip],
    },
    {
      sql: `SELECT COUNT(*) AS cnt ${baseFrom} ${whereSql}`,
      args,
    },
  ]);

  const total = Number(countRows[0]?.cnt ?? 0);

  const items = members.map((m) => ({
    id: String(m.id_kepengurusan),
    prn: String(m.id_perisai || ""),
    name: String(m.nama_lengkap || "Tanpa Nama"),
    nim: String(m.nim || "-"),
    avatarUrl: normalizeMediaUrl(m.foto_url ? String(m.foto_url) : null),
    roleOrTitle: String(m.nama_jabatan || "Fungsionaris"),
    orderIndex: Number(m.urutan ?? 0),
    isActive: String(m.status || "") === "aktif",
    department: m.dept_id
      ? { id: String(m.dept_id), name: String(m.dept_name || ""), nama: String(m.dept_name || "") }
      : null,
    period: m.period_id
      ? { id: String(m.period_id), name: String(m.period_name || "-") }
      : { id: "-", name: "-" },
  }));

  return {
    items,
    total,
    page: safePage,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}

export async function getAdminMemberById(id: string) {
  const numId = parseInt(id, 10);
  if (isNaN(numId)) return null;

  const m = await prisma.tKepengurusan.findUnique({
    where: { idKepengurusan: numId },
    include: {
      anggota: {
        include: {
          jurusan: {
            include: {
              fakultas: true,
            },
          },
        },
      },
      jabatan: true,
      departemen: true,
      periode: true,
    },
  });

  if (!m) return null;

  return {
    id: String(m.idKepengurusan),
    name: m.anggota?.namaLengkap || "Tanpa Nama",
    nim: m.anggota?.nim || "-",
    faculty: m.anggota?.jurusan?.fakultas?.namaFakultas || "",
    major: m.anggota?.jurusan?.namaJurusan || "",
    avatarUrl: normalizeMediaUrl(m.anggota?.fotoUrl),
    roleOrTitle: m.jabatan?.namaJabatan || "Fungsionaris",
    orderIndex: m.urutan,
    isActive: m.status === "aktif",
    department: m.departemen ? { id: String(m.departemen.idDepartemen), name: m.departemen.namaDepartemen } : null,
    period: m.periode ? { id: String(m.periode.idPeriode), name: m.periode.namaPeriode } : { id: "-", name: "-" },
    departmentId: m.idDepartemen ? String(m.idDepartemen) : null,
    periodId: String(m.idPeriode),
    position: m.jabatan?.namaJabatan || "Fungsionaris",
    tier: m.tier,
    linkedinUrl: m.anggota?.linkedin || null,
  };
}
