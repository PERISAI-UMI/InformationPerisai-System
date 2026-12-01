import Link from "next/link";
import { getAdminWorkPrograms } from "@/features/work-programs/queries.admin";
import { WorkProgramTable } from "@/features/work-programs/components/WorkProgramTable";
import { Pagination } from "@/components/common/Pagination";
import { AdminSearchBar } from "@/components/common/AdminSearchBar";
import { requirePermission } from "@/lib/permissions.server";
import { hasPermission } from "@/lib/permissions";

export default async function AdminWorkProgramsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string }>;
}) {
  const session = await requirePermission("programs:read");
  const user = session.user;
  const canCreate = hasPermission(user, "programs:create");
  const canUpdate = hasPermission(user, "programs:update");
  const canDelete = hasPermission(user, "programs:delete");

  const { page: pageStr, q: search } = await searchParams;
  const page = parseInt(pageStr || "1", 10);
  const data = await getAdminWorkPrograms({ page, search });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-white/10">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            Kelola Program Kerja
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 font-light mt-1">
            Daftar seluruh agenda kerja per departemen dan periode kepengurusan UKM PERISAI UMI.
          </p>
        </div>
        {canCreate && (
          <Link
            href="/admin/work-programs/new"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FFB22C] to-[#FFA000] px-4 py-2.5 text-xs sm:text-sm font-extrabold text-[#1b1b1f] shadow-lg shadow-[#FFB22C]/20 hover:brightness-110 transition-all"
          >
            <span>+</span>
            <span>Tambah Proker Baru</span>
          </Link>
        )}
      </div>

      <AdminSearchBar
        placeholder="Cari nama program kerja atau departemen..."
        totalCount={data.total}
        countLabel="proker"
      />

      <WorkProgramTable
        programs={data.items.map((p) => ({
          id: p.id,
          name: p.title,
          slug: p.slug,
          status: p.status,
          department: { name: p.department?.nama || "Umum" },
          period: { name: p.period?.name || "Periode Berjalan" },
        }))}
        canCreate={canCreate}
        canUpdate={canUpdate}
        canDelete={canDelete}
      />

      <Pagination
        currentPage={data.page}
        totalPages={data.totalPages}
        createPageUrl={(p) => {
          const params = new URLSearchParams();
          if (search) params.set("q", search);
          params.set("page", String(p));
          return `/admin/work-programs?${params.toString()}`;
        }}
      />
    </div>
  );
}
