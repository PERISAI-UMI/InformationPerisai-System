import { getAdminAuditLogs } from "@/features/audit/queries.admin";
import { AuditTable } from "@/features/audit/components/AuditTable";
import { Pagination } from "@/components/common/Pagination";
import { AdminSearchBar } from "@/components/common/AdminSearchBar";
import { requirePermission } from "@/lib/permissions.server";

export default async function AdminAuditLogPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string }>;
}) {
  await requirePermission("audit:read");

  const { page: pageStr, q: search } = await searchParams;
  const page = parseInt(pageStr || "1", 10);
  const data = await getAdminAuditLogs({ search, page, pageSize: 10 });

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-white/10">
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
          Catatan Jejak Audit Sistem
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-zinc-400 font-light">
          Khusus Admin Utama: rekam jejak aktivitas penambahan, pembaruan, dan penghapusan data beserta identitas pengurus (Nama, PRN, dan Role).
        </p>
      </div>

      <AdminSearchBar
        placeholder="Cari nama pengurus, PRN, role, aksi (misal: DELETE_POST), atau modul..."
        totalCount={data.total}
        countLabel="aktivitas audit"
      />

      <AuditTable
        logs={data.items.map((log) => ({
          id: String(log.id),
          action: log.action,
          resource: log.resource,
          resourceId: log.entityId,
          details: log.details,
          ipAddress: log.ipHash,
          createdAt: new Date(log.createdAt * 1000),
          user: log.user,
        }))}
      />

      <Pagination
        currentPage={data.page}
        totalPages={data.totalPages}
        createPageUrl={(p) => {
          const params = new URLSearchParams();
          if (search) params.set("q", search);
          params.set("page", String(p));
          return `/admin/audit-log?${params.toString()}`;
        }}
      />
    </div>
  );
}
