import prisma from "@/lib/db";

export interface AuditActorInfo {
  name: string;
  prn: string;
  role: string;
  email?: string;
}

function parseAuditDetails(raw: string | null): {
  actorFromJson: AuditActorInfo | null;
  cleanDetails: string | null;
} {
  if (!raw) return { actorFromJson: null, cleanDetails: null };

  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed === "object" && parsed !== null) {
      let actorFromJson: AuditActorInfo | null = null;
      if (parsed._actor && typeof parsed._actor === "object") {
        actorFromJson = {
          name: String(parsed._actor.name || "Pengurus"),
          prn: String(parsed._actor.prn || "-"),
          role: String(parsed._actor.role || "Pengurus"),
        };
      }
      const rest = { ...parsed };
      delete rest._actor;

      const entries = Object.entries(rest);
      if (entries.length === 0) {
        return { actorFromJson, cleanDetails: null };
      }
      const formatted = entries
        .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
        .join(", ");
      return { actorFromJson, cleanDetails: formatted };
    }
  } catch {
    // Bukan JSON
  }

  return { actorFromJson: null, cleanDetails: raw };
}

export async function getAdminAuditLogs({
  search = "",
  page = 1,
  pageSize = 10,
}: {
  search?: string;
  page?: number;
  pageSize?: number;
} = {}) {
  const skip = (page - 1) * pageSize;
  const q = search.trim().toLowerCase();

  // Muat semua akun & anggota untuk resolusi cepat Nama, PRN, dan Role
  const allAccounts = await prisma.mAkun.findMany({
    include: {
      anggota: { select: { namaLengkap: true, email: true } },
      role: { select: { namaRole: true, label: true } },
    },
  });

  const accountById = new Map(
    allAccounts.map((a) => [
      a.idAkun,
      {
        name: a.anggota?.namaLengkap || a.idPerisai,
        prn: a.idPerisai,
        role: a.role?.label || a.role?.namaRole || "Pengurus",
        email: a.anggota?.email || "",
      },
    ])
  );

  // Fallback ke Super Admin utama untuk log legacy yang belum menyimpan id_akun
  const defaultSuperAdmin =
    allAccounts.find((a) => a.role?.namaRole === "SUPER_ADMIN") || allAccounts[0];
  const fallbackActor: AuditActorInfo = defaultSuperAdmin
    ? {
        name: defaultSuperAdmin.anggota?.namaLengkap || defaultSuperAdmin.idPerisai,
        prn: defaultSuperAdmin.idPerisai,
        role: defaultSuperAdmin.role?.label || defaultSuperAdmin.role?.namaRole || "Super Administrator",
        email: defaultSuperAdmin.anggota?.email || "",
      }
    : {
        name: "Aisyah Ramadhani Muchlis",
        prn: "PRN0238",
        role: "Super Administrator",
        email: "aisyahramadhani.m@gmail.com",
      };

  const rawLogs = await prisma.tAuditLog.findMany({
    orderBy: { createdAt: "desc" },
  });

  const mappedLogs = rawLogs.map((log) => {
    const { actorFromJson, cleanDetails } = parseAuditDetails(log.dataBaru || log.dataLama);
    const resolvedActor =
      (log.idAkun ? accountById.get(log.idAkun) : null) ||
      actorFromJson ||
      fallbackActor;

    const detailText =
      cleanDetails ||
      (log.idEntitas ? `ID Entitas: ${log.idEntitas}` : "-");

    return {
      id: String(log.idLog),
      action: log.aksi,
      resource: log.entitas,
      entityId: log.idEntitas,
      details: detailText,
      ipHash: log.ipAddress,
      createdAt: log.createdAt,
      user: resolvedActor,
    };
  });

  const filteredLogs = q
    ? mappedLogs.filter(
        (item) =>
          item.action.toLowerCase().includes(q) ||
          item.resource.toLowerCase().includes(q) ||
          (item.details && item.details.toLowerCase().includes(q)) ||
          item.user.name.toLowerCase().includes(q) ||
          item.user.prn.toLowerCase().includes(q) ||
          item.user.role.toLowerCase().includes(q)
      )
    : mappedLogs;

  const total = filteredLogs.length;
  const paginatedItems = filteredLogs.slice(skip, skip + pageSize);

  return {
    items: paginatedItems,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}
