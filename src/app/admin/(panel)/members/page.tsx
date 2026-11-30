import Link from "next/link";
import { getAdminMembers } from "@/features/members/queries.admin";
import { MemberTable } from "@/features/members/components/MemberTable";
import { Pagination } from "@/components/common/Pagination";
import { AdminSearchBar } from "@/components/common/AdminSearchBar";
import { requirePermission } from "@/lib/permissions.server";
import { hasPermission } from "@/lib/permissions";

export default async function AdminMembersPage({
  searchParams,
}: {
  searchParams: Promise<{ periodId?: string; page?: string; q?: string }>;
}) {
  const session = await requirePermission("members:read");
  const user = session.user;
  const canCreate = hasPermission(user, "members:create");
  const canUpdate = hasPermission(user, "members:update");
  const canDelete = hasPermission(user, "members:delete");

  const { periodId, page: pageStr, q: search } = await searchParams;
  const page = parseInt(pageStr || "1", 10);
  const data = await getAdminMembers({ periodId, search, page, pageSize: 8 });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-white/10">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            Kelola Anggota Pengurus
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 font-light mt-1">
            Daftar pengurus inti, kepala departemen, dan staf fungsionaris UKM PERISAI UMI.
          </p>
        </div>
        {canCreate && (
          <Link
            href="/admin/members/new"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FFB22C] to-[#FFA000] px-4 py-2.5 text-xs sm:text-sm font-extrabold text-[#1b1b1f] shadow-lg shadow-[#FFB22C]/20 hover:brightness-110 transition-all"
          >
            <span>+</span>
            <span>Tambah Pengurus Baru</span>
          </Link>
        )}
      </div>

      <AdminSearchBar
        placeholder="Cari nama pengurus, NIM, PRN, jabatan, atau departemen..."
        totalCount={data.total}
        countLabel="pengurus"
      />

      <MemberTable
        members={data.items.map((m) => ({
          id: m.id,
          name: m.name,
          nim: m.nim,
          roleOrTitle: m.roleOrTitle,
          isActive: m.isActive,
          department: m.department ? { name: m.department.nama } : null,
          period: m.period ? { name: m.period.name } : null,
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
          if (periodId) params.set("periodId", periodId);
          if (search) params.set("q", search);
          params.set("page", String(p));
          return `/admin/members?${params.toString()}`;
        }}
      />
    </div>
  );
}
