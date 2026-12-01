import prisma, { batchRead, type SqlArg } from "@/lib/db";

export async function getAdminInbox({
  page = 1,
  pageSize = 8,
  search = "",
}: {
  page?: number;
  pageSize?: number;
  search?: string;
} = {}) {
  const safePage = Math.max(1, Number.isFinite(page) ? page : 1);
  const skip = (safePage - 1) * pageSize;
  const q = search.trim();

  const whereArgs: SqlArg[] = [];
  const whereSql = q
    ? (() => {
        const like = `%${q}%`;
        whereArgs.push(like, like, like, like);
        return `WHERE (nama_pengirim LIKE ? OR email LIKE ? OR subjek LIKE ? OR isi_pesan LIKE ?)`;
      })()
    : "";

  // 1 single HTTP pipeline roundtrip (menggantikan 3 query Prisma sekuensial)
  const [itemsRaw, countsRows] = await batchRead([
    {
      sql: `SELECT id_pesan, nama_pengirim, email, no_wa, tujuan, subjek, isi_pesan, is_read, created_at
            FROM T_Pesan_Masuk
            ${whereSql}
            ORDER BY created_at DESC
            LIMIT ? OFFSET ?`,
      args: [...whereArgs, pageSize, skip],
    },
    {
      sql: `SELECT
              COUNT(*) AS total,
              SUM(CASE WHEN is_read = 0 THEN 1 ELSE 0 END) AS unread
            FROM T_Pesan_Masuk
            ${whereSql}`,
      args: whereArgs,
    },
  ]);

  const total = Number(countsRows[0]?.total ?? 0);
  const unreadCount = Number(countsRows[0]?.unread ?? 0);

  const items = itemsRaw.map((p) => ({
    id: String(p.id_pesan),
    name: String(p.nama_pengirim || ""),
    email: String(p.email || ""),
    phone: p.no_wa ? String(p.no_wa) : null,
    purpose: String(p.tujuan || "pertanyaan"),
    subject: String(p.subjek || ""),
    message: String(p.isi_pesan || ""),
    isRead: Number(p.is_read ?? 0),
    createdAt: Number(p.created_at ?? 0),
  }));

  return {
    items,
    total,
    unreadCount,
    page: safePage,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}

export async function getAdminInboxMessageById(id: string) {
  const numId = parseInt(id, 10);
  if (isNaN(numId)) return null;

  const p = await prisma.tPesanMasuk.findUnique({
    where: { idPesan: numId },
  });

  if (!p) return null;

  return {
    id: String(p.idPesan),
    name: p.namaPengirim,
    email: p.email,
    phone: p.noWa,
    purpose: p.tujuan,
    subject: p.subjek,
    message: p.isiPesan,
    isRead: p.isRead,
    createdAt: p.createdAt,
  };
}
