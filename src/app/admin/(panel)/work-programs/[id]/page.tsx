import { notFound } from "next/navigation";
import { getAdminWorkProgramById } from "@/features/work-programs/queries.admin";
import { getAdminDepartments } from "@/features/departments/queries.admin";
import { getAdminPeriods } from "@/features/periods/queries.admin";
import { WorkProgramForm } from "@/features/work-programs/components/WorkProgramForm";
import { requirePermission } from "@/lib/permissions.server";

export default async function AdminEditWorkProgramPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("programs:update");
  const { id } = await params;
  const [proker, departments, periods] = await Promise.all([
    getAdminWorkProgramById(id),
    getAdminDepartments(),
    getAdminPeriods(),
  ]);

  if (!proker) {
    notFound();
  }

  const rawStatus = (proker.status || "").toUpperCase();
  const mappedStatus: "PLANNED" | "ONGOING" | "COMPLETED" | "CANCELLED" =
    rawStatus === "ONGOING" || rawStatus === "BERJALAN" || rawStatus === "PUBLISHED"
      ? "ONGOING"
      : rawStatus === "COMPLETED" || rawStatus === "SELESAI" || rawStatus === "TERLAKSANA"
      ? "COMPLETED"
      : rawStatus === "CANCELLED" || rawStatus === "DIBATALKAN"
      ? "CANCELLED"
      : "PLANNED";

  const initialData = {
    id: proker.id,
    name: proker.title,
    slug: proker.slug,
    departmentId: proker.departmentId,
    periodId: proker.periodId || periods[0]?.id || "",
    description: proker.content || "",
    objectives: proker.objectives || "",
    targetDate: proker.targetDate || "",
    status: mappedStatus,
    coverImageUrl: proker.coverMediaId,
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">
          Ubah Program Kerja
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Perbarui status capaian, keterangan, atau rincian proker.
        </p>
      </div>

      <WorkProgramForm
        departments={departments}
        periods={periods}
        initialData={initialData}
      />
    </div>
  );
}
