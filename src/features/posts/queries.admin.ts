import prisma, { batchRead, type SqlArg } from "@/lib/db";
import { normalizeMediaUrl } from "@/lib/media-url";

export async function getAdminPosts({ page = 1, pageSize = 8, search = "" } = {}) {
  const safePage = Math.max(1, Number.isFinite(page) ? page : 1);
  const skip = (safePage - 1) * pageSize;
  const q = search.trim();

  const whereArgs: SqlArg[] = [];
  const whereSql = q
    ? (() => {
        const like = `%${q}%`;
        whereArgs.push(like, like);
        return `WHERE (b.judul LIKE ? OR b.ringkasan LIKE ?)`;
      })()
    : "";

  // 1 single HTTP pipeline roundtrip tanpa mengambil kolom konten HTML penuh pada tabel listing
  const [rawItems, countRows] = await batchRead([
    {
      sql: `SELECT
              b.id_berita, b.judul, b.slug, b.kategori, b.ringkasan,
              b.foto_cover, b.status, b.tanggal_publish, b.created_at, b.updated_at,
              d.nama_departemen AS dept_name
            FROM T_Berita b
            LEFT JOIN M_Departemen d ON d.id_departemen = b.id_departemen
            ${whereSql}
            ORDER BY b.created_at DESC
            LIMIT ? OFFSET ?`,
      args: [...whereArgs, pageSize, skip],
    },
    {
      sql: `SELECT COUNT(*) AS cnt FROM T_Berita b ${whereSql}`,
      args: whereArgs,
    },
  ]);

  const total = Number(countRows[0]?.cnt ?? 0);

  const items = rawItems.map((p) => ({
    id: String(p.id_berita),
    title: String(p.judul || ""),
    slug: String(p.slug || ""),
    category: String(p.kategori || "berita"),
    excerpt: p.ringkasan ? String(p.ringkasan) : null,
    content: p.ringkasan ? String(p.ringkasan) : "",
    coverMediaId: normalizeMediaUrl(p.foto_cover ? String(p.foto_cover) : null),
    status: String(p.status || "draft"),
    publishedAt: p.tanggal_publish !== null && p.tanggal_publish !== undefined
      ? Number(p.tanggal_publish)
      : null,
    createdAt: Number(p.created_at ?? 0),
    updatedAt: Number(p.updated_at ?? 0),
    department: p.dept_name ? { nama: String(p.dept_name) } : null,
  }));

  return {
    items,
    total,
    page: safePage,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}

export async function getAdminPostById(id: string) {
  const numId = parseInt(id, 10);
  if (isNaN(numId)) return null;

  const p = await prisma.tBerita.findUnique({
    where: { idBerita: numId },
    include: {
      departemen: { select: { namaDepartemen: true } },
    },
  });

  if (!p) return null;

  return {
    id: String(p.idBerita),
    title: p.judul,
    slug: p.slug,
    category: p.kategori,
    excerpt: p.ringkasan,
    content: p.konten,
    coverMediaId: normalizeMediaUrl(p.fotoCover),
    documentation: p.fotoDokumentasi,
    status: p.status,
    isFeatured: Boolean(p.isFeatured),
    publishedAt: p.tanggalPublish,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    department: p.departemen ? { nama: p.departemen.namaDepartemen } : null,
  };
}
