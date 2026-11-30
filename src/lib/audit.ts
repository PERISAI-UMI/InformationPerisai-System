import prisma from "./db";
import { getSession } from "./auth";

export interface AuditLogPayload {
  userId?: string | null;
  action: string;
  resource: string;
  resourceId?: string | null;
  details?: Record<string, unknown> | string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export async function writeAuditLog(payload: AuditLogPayload): Promise<void> {
  try {
    let prn = payload.userId || null;
    if (!prn) {
      const session = await getSession().catch(() => null);
      prn = session?.user?.id || null;
    }

    let idAkun: number | null = null;
    let actorMeta: { prn: string; name: string; role: string } | null = null;

    if (prn) {
      const akun = await prisma.mAkun
        .findUnique({
          where: { idPerisai: prn },
          include: {
            anggota: { select: { namaLengkap: true } },
            role: { select: { namaRole: true, label: true } },
          },
        })
        .catch(() => null);

      if (akun) {
        idAkun = akun.idAkun;
        actorMeta = {
          prn: akun.idPerisai,
          name: akun.anggota?.namaLengkap || akun.idPerisai,
          role: akun.role?.label || akun.role?.namaRole || "Pengurus",
        };
      }
    }

    let detailsObj: Record<string, unknown> = {};
    if (typeof payload.details === "object" && payload.details !== null) {
      detailsObj = { ...payload.details };
    } else if (typeof payload.details === "string" && payload.details.trim() !== "") {
      detailsObj = { note: payload.details };
    }

    if (actorMeta) {
      detailsObj._actor = actorMeta;
    }

    const detailsString =
      Object.keys(detailsObj).length > 0 ? JSON.stringify(detailsObj) : null;

    await prisma.tAuditLog.create({
      data: {
        idAkun,
        aksi: payload.action,
        entitas: payload.resource,
        idEntitas: payload.resourceId || null,
        dataBaru: detailsString,
        ipAddress: payload.ipAddress || null,
        userAgent: payload.userAgent || null,
        createdAt: Math.floor(Date.now() / 1000),
      },
    });
  } catch (error) {
    console.error("Gagal mencatat audit log:", error);
  }
}
