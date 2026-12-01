import { batchRead, type SqlArg } from "@/lib/db";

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
  const safePage = Math.max(1, Number.isFinite(page) ? page : 1);
  const skip = (safePage - 1) * pageSize;
  const q = search.trim();

  const whereArgs: SqlArg[] = [];
  const whereSql = q
    ? (() => {
        const like = `%${q}%`;
        whereArgs.push(like, like, like, like, like, like, like, like);
        return `WHERE (
          l.aksi LIKE ? OR l.entitas LIKE ? OR l.data_baru LIKE ? OR l.data_lama LIKE ?
          OR a.nama_lengkap LIKE ? OR ak.id_perisai LIKE ? OR r.label LIKE ? OR r.nama_role LIKE ?
        )`;
      })()
    : "";

  const baseFrom = `
    FROM T_Audit_Log l
    LEFT JOIN M_Akun ak ON ak.id_akun = l.id_akun
    LEFT JOIN M_Anggota a ON a.id_perisai = ak.id_perisai
    LEFT JOIN M_Role r ON r.id_role = ak.id_role
  `;

  // 1 single HTTP pipeline roundtrip: paginated SQL JOIN + total count + fallback actor
  const [rawLogs, countRows, fallbackRows] = await batchRead([
    {
      sql: `SELECT
              l.id_log, l.id_akun, l.aksi, l.entitas, l.id_entitas,
              l.data_lama, l.data_baru, l.ip_address, l.created_at,
              ak.id_perisai AS actor_prn,
              a.nama_lengkap AS actor_name,
              a.email AS actor_email,
              r.label AS actor_role_label,
              r.nama_role AS actor_role_name
            ${baseFrom}
            ${whereSql}
            ORDER BY l.created_at DESC, l.id_log DESC
            LIMIT ? OFFSET ?`,
      args: [...whereArgs, pageSize, skip],
    },
    {
      sql: `SELECT COUNT(*) AS cnt ${baseFrom} ${whereSql}`,
      args: whereArgs,
    },
    {
      sql: `SELECT ak.id_perisai, a.nama_lengkap, a.email, r.label, r.nama_role
            FROM M_Akun ak
            LEFT JOIN M_Anggota a ON a.id_perisai = ak.id_perisai
            LEFT JOIN M_Role r ON r.id_role = ak.id_role
            ORDER BY CASE WHEN r.nama_role = 'SUPER_ADMIN' THEN 0 ELSE 1 END, ak.id_akun ASC
            LIMIT 1`,
    },
  ]);

  const fb = fallbackRows[0];
  const fallbackActor: AuditActorInfo = fb
    ? {
        name: String(fb.nama_lengkap || fb.id_perisai || "Pengurus"),
        prn: String(fb.id_perisai || "-"),
        role: String(fb.label || fb.nama_role || "Super Administrator"),
        email: String(fb.email || ""),
      }
    : {
        name: "Sistem PERISAI",
        prn: "SYSTEM",
        role: "Super Administrator",
        email: "",
      };

  const items = rawLogs.map((log) => {
    const rawDetail = log.data_baru ? String(log.data_baru) : log.data_lama ? String(log.data_lama) : null;
    const { actorFromJson, cleanDetails } = parseAuditDetails(rawDetail);

    const actorFromDb: AuditActorInfo | null = log.actor_prn
      ? {
          name: String(log.actor_name || log.actor_prn),
          prn: String(log.actor_prn),
          role: String(log.actor_role_label || log.actor_role_name || "Pengurus"),
          email: String(log.actor_email || ""),
        }
      : null;

    const resolvedActor = actorFromDb || actorFromJson || fallbackActor;
    const entityId = log.id_entitas ? String(log.id_entitas) : null;
    const detailText = cleanDetails || (entityId ? `ID Entitas: ${entityId}` : "-");

    return {
      id: String(log.id_log),
      action: String(log.aksi || ""),
      resource: String(log.entitas || ""),
      entityId,
      details: detailText,
      ipHash: log.ip_address ? String(log.ip_address) : null,
      createdAt: Number(log.created_at ?? 0),
      user: resolvedActor,
    };
  });

  const total = Number(countRows[0]?.cnt ?? 0);

  return {
    items,
    total,
    page: safePage,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}
