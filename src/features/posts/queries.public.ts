import { cache } from "react";
import { batchRead, type SqlArg } from "@/lib/db";
import { parseDate } from "@/lib/dates";
import { normalizeMediaUrl } from "@/lib/media-url";

export interface GetPublishedPostsParams {
  page?: number;
  pageSize?: number;
  category?: string;
  search?: string;
  isFeatured?: boolean;
}

export interface PublishedPostsResult {
  items: Array<{
    id: string;
    title: string;
    slug: string;
    category: string;
    excerpt: string | null;
    content: string | null;
    coverImageUrl: string;
    status: string;
    publishedAt: string | null;
    isFeatured: boolean;
    department: { id: string; name: string } | null;
    author: { name: string };
    readTime: number;
  }>;
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  categories: Array<{ name: string; count: number }>;
}

export const getPublishedPosts = cache(async function getPublishedPosts({
  page = 1,
  pageSize = 9,
  category,
  search,
  isFeatured,
}: GetPublishedPostsParams = {}): Promise<PublishedPostsResult> {
  const skip = (page - 1) * pageSize;

  const conditions: string[] = [`b.status IN ('published', 'PUBLISHED')`];
  const args: SqlArg[] = [];

  if (category && category !== "Semua") {
    conditions.push(`b.kategori = ?`);
    args.push(category);
  }

  if (isFeatured !== undefined) {
    conditions.push(`b.is_featured = ?`);
    args.push(isFeatured ? 1 : 0);
  }

  if (search && search.trim() !== "") {
    const like = `%${search.trim()}%`;
    conditions.push(`(b.judul LIKE ? OR b.ringkasan LIKE ? OR b.konten LIKE ?)`);
    args.push(like, like, like);
  }

  const whereSql = `WHERE ${conditions.join(" AND ")}`;

  try {
    // 1 single HTTP pipeline roundtrip (menggantikan 4 query Prisma sekuensial)
    const [rawItems, countRows, allCategories] = await batchRead([
      {
        sql: `SELECT
                b.id_berita, b.judul, b.slug, b.kategori, b.ringkasan, b.foto_cover,
                b.status, COALESCE(b.tanggal_publish, b.created_at) AS tanggal_publish, b.is_featured,
                d.id_departemen AS dept_id, d.nama_departemen AS dept_name
              FROM T_Berita b
              LEFT JOIN M_Departemen d ON d.id_departemen = b.id_departemen
              ${whereSql}
              ORDER BY b.is_featured DESC, COALESCE(b.tanggal_publish, b.created_at) DESC
              LIMIT ? OFFSET ?`,
        args: [...args, pageSize, skip],
      },
      {
        sql: `SELECT COUNT(*) AS cnt FROM T_Berita b ${whereSql}`,
        args,
      },
      {
        sql: `SELECT kategori, COUNT(*) AS cnt
              FROM T_Berita
              WHERE status IN ('published', 'PUBLISHED')
              GROUP BY kategori`,
      },
    ]);

    const total = Number(countRows[0]?.cnt ?? 0);

    const categoryCounts: Record<string, number> = { Semua: 0 };
    for (const item of allCategories) {
      const cnt = Number(item.cnt ?? 0);
      categoryCounts.Semua += cnt;
      if (item.kategori) {
        const cat = String(item.kategori);
        categoryCounts[cat] = (categoryCounts[cat] || 0) + cnt;
      }
    }

    const items = rawItems.map((p) => {
      const excerpt = p.ringkasan ? String(p.ringkasan) : null;
      const deptName = p.dept_name ? String(p.dept_name) : null;
      return {
        id: String(p.id_berita),
        title: String(p.judul || ""),
        slug: String(p.slug || ""),
        category: String(p.kategori || "Berita"),
        excerpt,
        content: excerpt,
        coverImageUrl: normalizeMediaUrl(p.foto_cover ? String(p.foto_cover) : null) || "/og-default.webp",
        status: String(p.status || "published"),
        publishedAt: parseDate(p.tanggal_publish as number | null)?.toISOString() || null,
        isFeatured: Boolean(p.is_featured),
        department: p.dept_id ? { id: String(p.dept_id), name: deptName || "" } : null,
        author: { name: deptName || "Pengurus PERISAI UMI" },
        readTime: Math.max(2, Math.ceil((excerpt ? excerpt.split(/\s+/).length : 60) / 40)),
      };
    });

    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      categories: Object.entries(categoryCounts).map(([name, count]) => ({ name, count })),
    };
  } catch (err) {
    console.warn("Notice: failed to load T_Berita:", err);
    return {
      items: [],
      total: 0,
      page,
      pageSize,
      totalPages: 1,
      categories: [{ name: "Semua", count: 0 }],
    };
  }
});

export const getPublishedPostBySlug = cache(async function getPublishedPostBySlug(slug: string) {
  try {
    // 1 single HTTP pipeline roundtrip untuk detail artikel + artikel terkait sekaligus
    const [postRows, relatedRows] = await batchRead([
      {
        sql: `SELECT
                b.id_berita, b.judul, b.slug, b.kategori, b.ringkasan, b.konten,
                b.foto_cover, b.foto_dokumentasi, b.status, b.tanggal_publish, b.is_featured,
                d.id_departemen AS dept_id, d.nama_departemen AS dept_name
              FROM T_Berita b
              LEFT JOIN M_Departemen d ON d.id_departemen = b.id_departemen
              WHERE b.slug = ? AND b.status IN ('published', 'PUBLISHED')
              LIMIT 1`,
        args: [slug],
      },
      {
        sql: `SELECT
                b.id_berita, b.judul, b.slug, b.kategori, b.ringkasan, b.foto_cover,
                b.tanggal_publish,
                d.id_departemen AS dept_id, d.nama_departemen AS dept_name
              FROM T_Berita b
              LEFT JOIN M_Departemen d ON d.id_departemen = b.id_departemen
              WHERE b.status IN ('published', 'PUBLISHED')
                AND b.slug != ?
                AND (
                  b.kategori = (SELECT kategori FROM T_Berita WHERE slug = ? LIMIT 1)
                  OR (SELECT kategori FROM T_Berita WHERE slug = ? LIMIT 1) IS NULL
                )
              ORDER BY b.tanggal_publish DESC
              LIMIT 3`,
        args: [slug, slug, slug],
      },
    ]);

    const p = postRows[0];
    if (!p) return null;

    const relatedPosts = relatedRows.map((rp) => {
      const excerpt = rp.ringkasan ? String(rp.ringkasan) : null;
      const deptName = rp.dept_name ? String(rp.dept_name) : null;
      return {
        id: String(rp.id_berita),
        title: String(rp.judul || ""),
        slug: String(rp.slug || ""),
        category: String(rp.kategori || "Berita"),
        excerpt,
        coverImageUrl: normalizeMediaUrl(rp.foto_cover ? String(rp.foto_cover) : null) || "/og-default.webp",
        publishedAt: parseDate(rp.tanggal_publish as number | null)?.toISOString() || null,
        department: rp.dept_id ? { id: String(rp.dept_id), name: deptName || "" } : null,
        author: { name: deptName || "Pengurus PERISAI UMI" },
        readTime: Math.max(2, Math.ceil((excerpt ? excerpt.split(/\s+/).length : 60) / 40)),
      };
    });

    const content = String(p.konten || "");
    const deptName = p.dept_name ? String(p.dept_name) : null;

    return {
      id: String(p.id_berita),
      title: String(p.judul || ""),
      slug: String(p.slug || ""),
      category: String(p.kategori || "Berita"),
      excerpt: p.ringkasan ? String(p.ringkasan) : null,
      content,
      coverImageUrl: p.foto_cover ? String(p.foto_cover) : "/og-default.webp",
      status: String(p.status || "published"),
      publishedAt: parseDate(p.tanggal_publish as number | null)?.toISOString() || null,
      isFeatured: Boolean(p.is_featured),
      department: p.dept_id ? { id: String(p.dept_id), name: deptName || "" } : null,
      author: { name: deptName || "Pengurus PERISAI UMI" },
      readTime: Math.max(2, Math.ceil((content ? content.split(/\s+/).length : 200) / 180)),
      images: p.foto_dokumentasi
        ? [{ id: "dok-1", url: normalizeMediaUrl(String(p.foto_dokumentasi)) || String(p.foto_dokumentasi), caption: String(p.judul || ""), altText: String(p.judul || ""), sortOrder: 0 }]
        : [],
      relatedPosts,
    };
  } catch (err) {
    console.error("Gagal mengambil berita:", err);
    return null;
  }
});
