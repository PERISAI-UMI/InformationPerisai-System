import prisma from "@/lib/db";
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
  const skip = (page - 1) * pageSize;
  const q = search.trim();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const where: Record<string, any> = q
    ? {
        OR: [
          { idPerisai: { contains: q } },
          { anggota: { namaLengkap: { contains: q } } },
          { anggota: { email: { contains: q } } },
          { role: { namaRole: { contains: q } } },
          { role: { label: { contains: q } } },
        ],
      }
    : {};

  const [akuns, total] = await Promise.all([
    prisma.mAkun.findMany({
      where,
      include: {
        anggota: true,
        role: true,
      },
      orderBy: [{ idRole: "asc" }, { idAkun: "asc" }],
      skip,
      take: pageSize,
    }),
    prisma.mAkun.count({ where }),
  ]);

  const items = akuns.map((u) => ({
    id: u.idPerisai,
    name: u.anggota?.namaLengkap || "Tanpa Nama",
    email: u.anggota?.email || "-",
    role: u.role?.namaRole || "GUEST",
    roleLabel: u.role?.label || u.role?.namaRole || "Guest",
    isActive: Boolean(u.isActive),
    createdAt: parseDate(u.createdAt)?.toISOString() || new Date().toISOString(),
    _count: { posts: 0, uploadedMedia: 0 },
  }));

  return {
    items,
    total,
    page,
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
