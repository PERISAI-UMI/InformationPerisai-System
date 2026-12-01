import prisma, { batchRead } from "@/lib/db";

export async function getAdminOpportunities({ page = 1, pageSize = 8 } = {}) {
  const safePage = Math.max(1, Number.isFinite(page) ? page : 1);
  const skip = (safePage - 1) * pageSize;

  const [items, countRows] = await batchRead([
    {
      sql: `SELECT id_kompetisi, nama_kompetisi, slug, penyelenggara,
                   SUBSTR(COALESCE(deskripsi, ''), 1, 300) AS deskripsi,
                   kategori, deadline_pendaftaran, link_pendaftaran, link_poster, status, created_at
            FROM T_Kompetisi
            ORDER BY id_kompetisi DESC
            LIMIT ? OFFSET ?`,
      args: [pageSize, skip],
    },
    {
      sql: `SELECT COUNT(*) AS cnt FROM T_Kompetisi`,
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
      posterMediaId: op.link_poster ? String(op.link_poster) : null,
      coverImageUrl: op.link_poster ? String(op.link_poster) : null,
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
    posterMediaId: op.linkPoster,
    coverImageUrl: op.linkPoster,
    status: op.status,
    createdAt: op.createdAt,
  };
}
