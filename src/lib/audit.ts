import prisma, { queryRead } from "./db";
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
      // 1 single JOIN query (menggantikan 3 query nested Prisma sekuensial)
      const rows = await queryRead<{
        id_akun: number;
        id_perisai: string;
        nama_lengkap: string | null;
        role_label: string | null;
        nama_role: string | null;
      }>(
        `SELECT ak.id_akun, ak.id_perisai, a.nama_lengkap, r.label AS role_label, r.nama_role
         FROM M_Akun ak
         LEFT JOIN M_Anggota a ON a.id_perisai = ak.id_perisai
         LEFT JOIN M_Role r ON r.id_role = ak.id_role
         WHERE ak.id_perisai = ?
         LIMIT 1`,
        [prn]
      ).catch(() => []);

      const akun = rows[0];
      if (akun) {
        idAkun = Number(akun.id_akun);
        actorMeta = {
          prn: akun.id_perisai,
          name: akun.nama_lengkap || akun.id_perisai,
          role: akun.role_label || akun.nama_role || "Pengurus",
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
