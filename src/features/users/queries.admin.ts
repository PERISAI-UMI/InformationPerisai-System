import prisma, { batchRead, type SqlArg } from "@/lib/db";
import { parseDate } from "@/lib/dates";

export async function getAdminUsers({
  search = "",
  page = 1,
  pageSize = 8,
}: {
  search?: string;
  page?: number;
  pageSize?: number;
} = {}) {
  const safePage = Math.max(1, Number.isFinite(page) ? page : 1);
  const skip = (safePage - 1) * pageSize;
  const q = search.trim();

  const whereArgs: SqlArg[] = [];
  const whereSql = q
    ? (() => {
        const like = `%${q}%`;
        whereArgs.push(like, like, like, like, like);
        return `WHERE (ak.id_perisai LIKE ? OR a.nama_lengkap LIKE ? OR a.email LIKE ? OR r.nama_role LIKE ? OR r.label LIKE ?)`;
      })()
    : "";

  const baseFrom = `
    FROM M_Akun ak
    LEFT JOIN M_Anggota a ON a.id_perisai = ak.id_perisai
    LEFT JOIN M_Role r ON r.id_role = ak.id_role
  `;

  // 1 single HTTP pipeline roundtrip (menggantikan 4 query nested Prisma sekuensial)
  const [akuns, countRows] = await batchRead([
    {
      sql: `SELECT
              ak.id_akun, ak.id_perisai, ak.id_role, ak.is_active, ak.created_at,
              a.nama_lengkap, a.email,
              r.nama_role, r.label AS role_label
            ${baseFrom}
            ${whereSql}
            ORDER BY ak.id_role ASC, ak.id_akun ASC
            LIMIT ? OFFSET ?`,
      args: [...whereArgs, pageSize, skip],
    },
    {
      sql: `SELECT COUNT(*) AS cnt ${baseFrom} ${whereSql}`,
      args: whereArgs,
    },
  ]);

  const total = Number(countRows[0]?.cnt ?? 0);

  const items = akuns.map((u) => ({
    id: String(u.id_perisai || ""),
    name: String(u.nama_lengkap || "Tanpa Nama"),
    email: String(u.email || "-"),
    role: String(u.nama_role || "GUEST"),
    roleLabel: String(u.role_label || u.nama_role || "Guest"),
    isActive: Boolean(u.is_active),
    createdAt: parseDate(u.created_at as number | null)?.toISOString() || new Date().toISOString(),
    _count: { posts: 0, uploadedMedia: 0 },
  }));

  return {
    items,
    total,
    page: safePage,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}

export async function getAdminUserById(id: string) {
  const u = await prisma.mAkun.findUnique({
    where: { idPerisai: id },
    include: {
      anggota: true,
      role: true,
    },
  });

  if (!u) return null;

  return {
    id: u.idPerisai,
    name: u.anggota?.namaLengkap || "Tanpa Nama",
    email: u.anggota?.email || "-",
    role: u.role?.namaRole || "GUEST",
    isActive: Boolean(u.isActive),
    createdAt: parseDate(u.createdAt)?.toISOString() || new Date().toISOString(),
    _count: { posts: 0, uploadedMedia: 0 },
  };
}
