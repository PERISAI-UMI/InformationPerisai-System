import prisma, { batchRead, type SqlArg } from "@/lib/db";

export async function getAdminWorkPrograms({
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
        return `WHERE (pr.nama_proker LIKE ? OR pr.deskripsi LIKE ? OR d.nama_departemen LIKE ?)`;
      })()
    : "";

  const baseFrom = `
    FROM T_Proker pr
    LEFT JOIN M_Departemen d ON d.id_departemen = pr.id_departemen
    LEFT JOIN M_Periode pe ON pe.id_periode = pr.id_periode
  `;

  // 1 single HTTP pipeline roundtrip (menggantikan 4 query nested Prisma sekuensial)
  const [items, countRows] = await batchRead([
    {
      sql: `SELECT
              pr.id_proker, pr.id_departemen, pr.nama_proker, pr.slug, pr.deskripsi,
              pr.indikator_keberhasilan, pr.target_pelaksanaan, pr.status,
              pr.foto_cover, pr.foto_dokumentasi, pr.created_at,
              d.nama_departemen AS dept_name, d.singkatan AS dept_code,
              pe.id_periode AS period_id, pe.nama_periode AS period_name
            ${baseFrom}
            ${whereSql}
            ORDER BY pr.urutan ASC, pr.id_proker DESC
            LIMIT ? OFFSET ?`,
      args: [...whereArgs, pageSize, skip],
    },
    {
      sql: `SELECT COUNT(*) AS cnt ${baseFrom} ${whereSql}`,
      args: whereArgs,
    },
  ]);

  const total = Number(countRows[0]?.cnt ?? 0);

  return {
    items: items.map((p) => {
      const desc = String(p.deskripsi || "");
      const obj = p.indikator_keberhasilan ? String(p.indikator_keberhasilan) : null;
      const deptName = p.dept_name ? String(p.dept_name) : null;
      return {
        id: String(p.id_proker),
        name: String(p.nama_proker || ""),
        title: String(p.nama_proker || ""),
        slug: String(p.slug || ""),
        summary: obj || desc || null,
        description: desc,
        objectives: obj,
        targetDate: p.target_pelaksanaan ? String(p.target_pelaksanaan) : null,
        status: String(p.status || "rencana"),
        coverImageUrl: p.foto_cover ? String(p.foto_cover) : null,
        documentationUrl: p.foto_dokumentasi ? String(p.foto_dokumentasi) : null,
        departmentId: String(p.id_departemen),
        department: deptName
          ? {
              id: String(p.id_departemen),
              nama: deptName,
              name: deptName,
              code: p.dept_code ? String(p.dept_code) : "",
            }
          : null,
        period: p.period_id
          ? {
              id: String(p.period_id),
              name: String(p.period_name || "Periode Berjalan"),
            }
          : { id: "1", name: "Periode Berjalan" },
        createdAt: Number(p.created_at ?? 0),
      };
    }),
    total,
    page: safePage,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}

export async function getAdminWorkProgramById(id: string) {
  const idNum = parseInt(id, 10);
  if (isNaN(idNum)) return null;

  const p = await prisma.tProker.findUnique({
    where: { idProker: idNum },
    include: {
      departemen: true,
      penanggungJawab: true,
    },
  });

  if (!p) return null;

  return {
    id: String(p.idProker),
    name: p.namaProker,
    title: p.namaProker,
    slug: p.slug,
    departmentId: String(p.idDepartemen),
    periodId: String(p.idPeriode),
    summary: p.indikatorKeberhasilan,
    objectives: p.indikatorKeberhasilan,
    targetDate: p.targetPelaksanaan,
    content: p.deskripsi || "",
    description: p.deskripsi || "",
    status: p.status,
    coverMediaId: p.fotoCover,
    coverImageUrl: p.fotoCover || null,
    documentationUrl: p.fotoDokumentasi || null,
    department: {
      id: String(p.departemen.idDepartemen),
      name: p.departemen.namaDepartemen,
      nama: p.departemen.namaDepartemen,
      slug: p.departemen.slug,
    },
    images: p.fotoDokumentasi
      ? [{ mediaId: "dok-proker-1", url: p.fotoDokumentasi, caption: p.namaProker }]
      : [],
    createdAt: p.createdAt,
  };
}
