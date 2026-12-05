import { notFound } from "next/navigation";
import { getAdminUserById } from "@/features/users/queries.admin";
import { UserForm } from "@/features/users/components/UserForm";
import { requirePermission } from "@/lib/permissions.server";
import { queryRead } from "@/lib/db";

export default async function AdminEditUserPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("users:update");

  const { id } = await params;
  const [user, roleRows] = await Promise.all([
    getAdminUserById(id),
    queryRead<{ nama_role: string; label: string }>(
      `SELECT nama_role, label FROM M_Role ORDER BY is_system DESC, id_role ASC`
    ),
  ]);

  if (!user) {
    notFound();
  }

  const roles = roleRows.map((r) => ({ name: String(r.nama_role), label: String(r.label || r.nama_role) }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">
          Ubah Akun Pengguna
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Perbarui nama, peran, atau setel ulang kata sandi akun pengguna.
        </p>
      </div>

      <UserForm
        roles={roles}
        initialData={{
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          isActive: user.isActive,
        }}
      />
    </div>
  );
}
