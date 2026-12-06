import prisma, { batchRead, type SqlArg } from "@/lib/db";
import { normalizeMediaUrl } from "@/lib/media-url";

export async function getAdminGallery({
  page = 1,
  pageSize = 24,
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
        whereArgs.push(like, like);
        return `WHERE (nama_berkas LIKE ? OR alt_text LIKE ?)`;
      })()
    : "";

  const [itemsRaw, countRows] = await batchRead([
    {
      sql: `SELECT id_media, kunci_penyimpanan, nama_berkas, tipe_mime, ukuran_byte, alt_text, created_at, url
            FROM T_Media
            ${whereSql}
            ORDER BY created_at DESC
            LIMIT ? OFFSET ?`,
      args: [...whereArgs, pageSize, skip],
    },
    {
      sql: `SELECT COUNT(*) AS cnt FROM T_Media ${whereSql}`,
      args: whereArgs,
    },
  ]);

  const total = Number(countRows[0]?.cnt ?? 0);

  const items = itemsRaw.map((m) => {
    const key = String(m.kunci_penyimpanan || "");
    const sizeBytes = Number(m.ukuran_byte ?? 0);
    return {
      id: String(m.id_media),
      storageKey: key,
      originalName: String(m.nama_berkas || ""),
      mimeType: String(m.tipe_mime || ""),
      sizeBytes,
      altText: m.alt_text ? String(m.alt_text) : null,
      createdAt: Number(m.created_at ?? 0),
      url: normalizeMediaUrl(m.url ? String(m.url) : null) || `/api/media/file/uploads/${key}`,
      filename: key,
      size: sizeBytes,
      uploader: { name: "Pengurus" },
    };
  });

  return {
    items,
    total,
    page: safePage,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}

export async function getAdminMediaById(id: string) {
  const m = await prisma.tMedia.findUnique({
    where: { idMedia: id },
  });

  if (!m) return null;

  return {
    id: m.idMedia,
    storageKey: m.kunciPenyimpanan,
    originalName: m.namaBerkas,
    mimeType: m.tipeMime,
    sizeBytes: m.ukuranByte,
    altText: m.altText,
    createdAt: m.createdAt,
    url: normalizeMediaUrl(m.url) || `/api/media/file/uploads/${m.kunciPenyimpanan}`,
    filename: m.kunciPenyimpanan,
    size: m.ukuranByte,
    uploader: { name: "Pengurus" },
  };
}
