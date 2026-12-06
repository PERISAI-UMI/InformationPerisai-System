import prisma, { batchRead, type SqlArg } from "@/lib/db";
import { normalizeMediaUrl } from "@/lib/media-url";

export async function getAdminOpportunities({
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
        whereArgs.push(like, like, like);
        return `WHERE (nama_kompetisi LIKE ? OR penyelenggara LIKE ? OR kategori LIKE ?)`;
      })()
    : "";

  const [items, countRows] = await batchRead([
    {
      sql: `SELECT id_kompetisi, nama_kompetisi, slug, penyelenggara,
                   SUBSTR(COALESCE(deskripsi, ''), 1, 300) AS deskripsi,
                   kategori, deadline_pendaftaran, link_pendaftaran, link_poster, status, created_at
            FROM T_Kompetisi
            ${whereSql}
            ORDER BY id_kompetisi DESC
            LIMIT ? OFFSET ?`,
      args: [...whereArgs, pageSize, skip],
    },
    {
      sql: `SELECT COUNT(*) AS cnt FROM T_Kompetisi ${whereSql}`,
      args: whereArgs,
    },
  ]);

  const total = Number(countRows[0]?.cnt ?? 0);

  return {
    items: items.map((op) => ({
      id: String(op.id_kompetisi),
      title: String(op.nama_kompetisi || ""),
      slug: String(op.slug || ""),
      organizer: String(op.penyelenggara || ""),
      description: String(op.deskripsi || ""),
      category: String(op.kategori || "KTI"),
      deadlineAt: op.deadline_pendaftaran !== null && op.deadline_pendaftaran !== undefined
        ? Number(op.deadline_pendaftaran)
        : null,
      registrationUrl: op.link_pendaftaran ? String(op.link_pendaftaran) : null,
      posterMediaId: normalizeMediaUrl(op.link_poster ? String(op.link_poster) : null),
      coverImageUrl: normalizeMediaUrl(op.link_poster ? String(op.link_poster) : null),
      status: String(op.status || "published"),
      createdAt: Number(op.created_at ?? 0),
    })),
    total,
    page: safePage,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}

export async function getAdminOpportunityById(id: string) {
  const idNum = parseInt(id, 10);
  if (isNaN(idNum)) return null;

  const op = await prisma.tKompetisi.findUnique({
    where: { idKompetisi: idNum },
  });

  if (!op) return null;

  return {
    id: String(op.idKompetisi),
    title: op.namaKompetisi,
    slug: op.slug,
    organizer: op.penyelenggara,
    description: op.deskripsi || "",
    category: op.kategori,
    deadlineAt: op.deadlinePendaftaran,
    registrationUrl: op.linkPendaftaran,
    guideUrl: op.linkPanduan,
    posterMediaId: normalizeMediaUrl(op.linkPoster),
    coverImageUrl: normalizeMediaUrl(op.linkPoster),
    status: op.status,
    createdAt: op.createdAt,
  };
}
