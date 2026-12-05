import { UserForm } from "@/features/users/components/UserForm";
import { requirePermission } from "@/lib/permissions.server";
import { queryRead } from "@/lib/db";

export default async function AdminNewUserPage() {
  await requirePermission("users:create");
  const roleRows = await queryRead<{ nama_role: string; label: string }>(
    `SELECT nama_role, label FROM M_Role ORDER BY is_system DESC, id_role ASC`
  );
  const roles = roleRows.map((r) => ({ name: String(r.nama_role), label: String(r.label || r.nama_role) }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">
          Buat Akun Pengguna Baru
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Tambahkan akun untuk pengurus atau editor konten portal.
        </p>
      </div>

      <UserForm roles={roles} />
    </div>
  );
}
