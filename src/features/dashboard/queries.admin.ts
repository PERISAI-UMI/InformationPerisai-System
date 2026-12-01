import { batchRead } from "@/lib/db";

export async function getDashboardOverview() {
  const now = Math.floor(Date.now() / 1000);
  try {
    // 1 single HTTP pipeline roundtrip untuk counter + kompetisi + berita terbaru (hemat kolom: tanpa konten/deskripsi penuh)
    const [countRows, closingSoonOpportunitiesRaw, recentPostsRaw] = await batchRead([
      {
        sql: `SELECT
                (SELECT COUNT(*) FROM T_Berita) AS totalPosts,
                (SELECT COUNT(*) FROM T_Proker) AS totalWorkPrograms,
                (SELECT COUNT(*) FROM T_Kompetisi) AS totalOpportunities,
                (SELECT COUNT(*) FROM M_Anggota) AS totalMembers,
                (SELECT COUNT(*) FROM T_Pesan_Masuk WHERE is_read = 0) AS unreadMessages`,
      },
      {
        sql: `SELECT id_kompetisi, nama_kompetisi, slug, penyelenggara, kategori, deadline_pendaftaran, tipe
              FROM T_Kompetisi
              WHERE deadline_pendaftaran >= ?
              ORDER BY deadline_pendaftaran ASC
              LIMIT 5`,
        args: [now],
      },
      {
        sql: `SELECT b.id_berita, b.judul, b.slug, b.status, b.created_at, d.nama_departemen
              FROM T_Berita b
              LEFT JOIN M_Departemen d ON d.id_departemen = b.id_departemen
              ORDER BY b.created_at DESC
              LIMIT 5`,
      },
    ]);

    const c = countRows[0] ?? {};
    const totalPosts = Number(c.totalPosts ?? 0);
    const totalWorkPrograms = Number(c.totalWorkPrograms ?? 0);
    const totalOpportunities = Number(c.totalOpportunities ?? 0);
    const totalMembers = Number(c.totalMembers ?? 0);
    const unreadMessages = Number(c.unreadMessages ?? 0);

    const closingSoonOpportunities = closingSoonOpportunitiesRaw.map((o) => ({
      id: String(o.id_kompetisi),
      title: String(o.nama_kompetisi || ""),
      slug: String(o.slug || ""),
      organizer: String(o.penyelenggara || ""),
      category: String(o.kategori || "LOMBA"),
      deadlineAt: o.deadline_pendaftaran !== null && o.deadline_pendaftaran !== undefined
        ? Number(o.deadline_pendaftaran)
        : null,
      type: String(o.tipe || "lomba"),
    }));

    const recentPosts = recentPostsRaw.map((p) => ({
      id: String(p.id_berita),
      title: String(p.judul || ""),
      slug: String(p.slug || ""),
      status: String(p.status || "DRAFT"),
      createdAt: Number(p.created_at ?? 0),
      author: { name: p.nama_departemen ? String(p.nama_departemen) : "Pengurus" },
    }));

    return {
      stats: {
        totalPosts,
        totalWorkPrograms,
        totalOpportunities,
        totalMembers,
        unreadMessages,
      },
      closingSoonOpportunities,
      recentPosts,
    };
  } catch (err) {
    console.error("Gagal memuat ringkasan dashboard:", err);
    return {
      stats: {
        totalPosts: 0,
        totalWorkPrograms: 0,
        totalOpportunities: 0,
        totalMembers: 42,
        unreadMessages: 0,
      },
      closingSoonOpportunities: [],
      recentPosts: [],
    };
  }
}
