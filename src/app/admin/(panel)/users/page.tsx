import Link from "next/link";
import { getAdminUsers } from "@/features/users/queries.admin";
import { UserTable } from "@/features/users/components/UserTable";
import { Pagination } from "@/components/common/Pagination";
import { AdminSearchBar } from "@/components/common/AdminSearchBar";
import { requirePermission } from "@/lib/permissions.server";
import { hasPermission } from "@/lib/permissions";

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string }>;
}) {
  const session = await requirePermission("users:read");
  const user = session.user;
  const canCreate = hasPermission(user, "users:create");
  const canUpdate = hasPermission(user, "users:update");

  const { page: pageStr, q: search } = await searchParams;
  const page = parseInt(pageStr || "1", 10);
  const data = await getAdminUsers({ search, page, pageSize: 8 });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-white/10">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            Manajemen Pengguna & Hak Akses
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-zinc-400 font-light">
            Khusus Super Admin: kelola akun pengurus, status aktif, dan role pengguna.
          </p>
        </div>
        {canCreate && (
          <Link
            href="/admin/users/new"
            className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-[#FFB22C] to-[#FFA000] px-4 py-2.5 text-xs sm:text-sm font-extrabold text-[#16161a] shadow-lg shadow-[#FFB22C]/20 hover:brightness-110 transition-all"
          >
            + Tambah Pengguna Baru
          </Link>
        )}
      </div>

      <AdminSearchBar
        placeholder="Cari nama pengguna, PRN, email, atau peran..."
        totalCount={data.total}
        countLabel="akun pengguna"
      />

      <UserTable
        users={data.items}
        canCreate={canCreate}
        canUpdate={canUpdate}
      />

      <Pagination
        currentPage={data.page}
        totalPages={data.totalPages}
        createPageUrl={(p) => {
          const params = new URLSearchParams();
          if (search) params.set("q", search);
          params.set("page", String(p));
          return `/admin/users?${params.toString()}`;
        }}
      />
    </div>
  );
}
