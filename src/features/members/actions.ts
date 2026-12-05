"use server";

import prisma from "@/lib/db";
import { getSession } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { writeAuditLog } from "@/lib/audit";
import { memberSchema, type MemberInput } from "./schema";
import type { ActionResponse } from "@/types";
import { revalidatePublicPaths } from "@/lib/revalidate";

function inferPositionHierarchy(roleTitle: string): { levelHirarki: number; tier: "inti" | "kadep" | "staf" } {
  const lower = roleTitle.trim().toLowerCase();
  if (
    /\b(kadep|kepala\s+departemen|koordinator\s+departemen|kepala\s+divisi)\b/.test(lower)
  ) {
    return { levelHirarki: 3, tier: "kadep" };
  }
  if (
    /\b(ketua|wakil\s+ketua|sekretaris|bendahara)\b/.test(lower) &&
    !/\b(departemen|divisi|bidang)\b/.test(lower)
  ) {
    return { levelHirarki: lower.includes("ketua") ? 1 : 2, tier: "inti" };
  }
  return { levelHirarki: 4, tier: "staf" };
}

async function resolveJurusanId(
  facultyRaw?: string | null,
  majorRaw?: string | null
): Promise<number | null> {
  const major = (majorRaw || "").trim();
  const faculty = (facultyRaw || "").trim();
  if (!major && !faculty) return null;

  const fakultasName = faculty || "Umum";
  let fakultas = await prisma.mFakultas.findFirst({
    where: { namaFakultas: fakultasName },
  });
  if (!fakultas) {
    fakultas = await prisma.mFakultas.create({
      data: { namaFakultas: fakultasName },
    });
  }

  if (!major) return null;

  let jurusan = await prisma.mJurusan.findFirst({
    where: { idFakultas: fakultas.idFakultas, namaJurusan: major },
  });
  if (!jurusan) {
    jurusan = await prisma.mJurusan.create({
      data: { idFakultas: fakultas.idFakultas, namaJurusan: major },
    });
  }
  return jurusan.idJurusan;
}

export async function createMemberAction(data: MemberInput): Promise<ActionResponse> {
  const session = await getSession();
  if (!session || !hasPermission(session.user, "members:create")) {
    return { success: false, message: "Akses ditolak: Anda tidak memiliki izin menambah anggota/pengurus." };
  }

  const parsed = memberSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, message: "Data tidak valid", errors: parsed.error.flatten().fieldErrors };
  }

  try {
    const periodId = parseInt(parsed.data.periodId, 10) || 1;
    const deptId = parsed.data.departmentId ? parseInt(parsed.data.departmentId, 10) : null;
    const { levelHirarki, tier } = inferPositionHierarchy(parsed.data.roleOrTitle);

    // Cari atau buat jabatan dengan level hierarki yang akurat
    let jabatan = await prisma.mJabatan.findFirst({
      where: { namaJabatan: parsed.data.roleOrTitle.trim() },
    });
    if (!jabatan) {
      jabatan = await prisma.mJabatan.create({
        data: {
          namaJabatan: parsed.data.roleOrTitle.trim(),
          idDepartemen: deptId,
          levelHirarki,
        },
      });
    }

    const idJurusan = await resolveJurusanId(parsed.data.faculty, parsed.data.major);

    // Buat ID anggota unik; gunakan NIM dari form jika diisi
    const uniqueSuffix = `${Date.now().toString().slice(-4)}${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    const prnId = `PRN${uniqueSuffix}`;
    const cleanNim = (parsed.data.nim || "").trim() || prnId;

    // Jalankan dalam transaksi agar mAnggota dan tKepengurusan tercipta secara atomik
    const { anggota, kepengurusan } = await prisma.$transaction(async (tx) => {
      const newAnggota = await tx.mAnggota.create({
        data: {
          idPerisai: prnId,
          namaLengkap: parsed.data.name.trim(),
          nim: cleanNim,
          idJurusan,
          angkatan: new Date().getFullYear(),
          gen: 11,
          email: `${prnId.toLowerCase()}@perisai.umi.ac.id`,
          fotoUrl: parsed.data.avatarUrl || null,
          status: parsed.data.isActive ? "aktif" : "cuti",
        },
      });

      const newKepengurusan = await tx.tKepengurusan.create({
        data: {
          idPeriode: periodId,
          idPerisai: newAnggota.idPerisai,
          idJabatan: jabatan.idJabatan,
          idDepartemen: deptId,
          tier,
          status: parsed.data.isActive ? "aktif" : "cuti",
          urutan: parsed.data.orderIndex ?? 0,
        },
      });

      return { anggota: newAnggota, kepengurusan: newKepengurusan };
    });

    await writeAuditLog({
      userId: session.user.id,
      action: "CREATE_MEMBER",
      resource: "members",
      resourceId: String(kepengurusan.idKepengurusan),
      details: { name: anggota.namaLengkap, role: parsed.data.roleOrTitle, tier },
    });

    await revalidatePublicPaths([
      "/",
      "/tentang",
      "/tentang/sumber-daya",
      "/tentang/struktur",
      "/admin/members",
    ]);
    return { success: true, data: { id: String(kepengurusan.idKepengurusan), ...kepengurusan } };
  } catch (err: unknown) {
    return { success: false, message: "Gagal menyimpan pengurus: " + (err instanceof Error ? err.message : String(err)) };
  }
}

export async function updateMemberAction(id: string, data: MemberInput): Promise<ActionResponse> {
  const session = await getSession();
  if (!session || !hasPermission(session.user, "members:update")) {
    return { success: false, message: "Akses ditolak: Anda tidak memiliki izin mengubah data pengurus." };
  }

  const parsed = memberSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, message: "Data tidak valid", errors: parsed.error.flatten().fieldErrors };
  }

  const numId = parseInt(id, 10);
  if (isNaN(numId)) return { success: false, message: "ID pengurus tidak valid." };

  try {
    const existing = await prisma.tKepengurusan.findUnique({
      where: { idKepengurusan: numId },
    });
    if (!existing) return { success: false, message: "Data kepengurusan tidak ditemukan." };

    const deptId = parsed.data.departmentId ? parseInt(parsed.data.departmentId, 10) : null;
    const periodId = parseInt(parsed.data.periodId, 10) || existing.idPeriode;
    const { levelHirarki, tier } = inferPositionHierarchy(parsed.data.roleOrTitle);

    let jabatan = await prisma.mJabatan.findFirst({
      where: { namaJabatan: parsed.data.roleOrTitle.trim() },
    });
    if (!jabatan) {
      jabatan = await prisma.mJabatan.create({
        data: {
          namaJabatan: parsed.data.roleOrTitle.trim(),
          idDepartemen: deptId,
          levelHirarki,
        },
      });
    }

    const idJurusan = await resolveJurusanId(parsed.data.faculty, parsed.data.major);
    const cleanNim = (parsed.data.nim || "").trim();

    const [, updated] = await prisma.$transaction([
      prisma.mAnggota.update({
        where: { idPerisai: existing.idPerisai },
        data: {
          namaLengkap: parsed.data.name.trim(),
          ...(cleanNim && cleanNim !== "-" ? { nim: cleanNim } : {}),
          ...(idJurusan !== null ? { idJurusan } : {}),
          fotoUrl: parsed.data.avatarUrl || null,
          status: parsed.data.isActive ? "aktif" : "cuti",
        },
      }),
      prisma.tKepengurusan.update({
        where: { idKepengurusan: numId },
        data: {
          idJabatan: jabatan.idJabatan,
          idDepartemen: deptId,
          idPeriode: periodId,
          tier,
          status: parsed.data.isActive ? "aktif" : "cuti",
          urutan: parsed.data.orderIndex ?? 0,
        },
      }),
    ]);

    await writeAuditLog({
      userId: session.user.id,
      action: "UPDATE_MEMBER",
      resource: "members",
      resourceId: id,
      details: { name: parsed.data.name, role: parsed.data.roleOrTitle, tier },
    });

    await revalidatePublicPaths([
      "/",
      "/tentang",
      "/tentang/sumber-daya",
      "/tentang/struktur",
      "/admin/members",
    ]);
    return { success: true, data: { id: String(updated.idKepengurusan), ...updated } };
  } catch (err: unknown) {
    return { success: false, message: "Gagal memperbarui pengurus: " + (err instanceof Error ? err.message : String(err)) };
  }
}

export async function deleteMemberAction(id: string): Promise<ActionResponse> {
  const session = await getSession();
  if (!session || !hasPermission(session.user, "members:delete")) {
    return { success: false, message: "Akses ditolak: Anda tidak memiliki izin menghapus pengurus." };
  }

  const numId = parseInt(id, 10);
  if (isNaN(numId)) return { success: false, message: "ID pengurus tidak valid." };

  try {
    const existing = await prisma.tKepengurusan.findUnique({
      where: { idKepengurusan: numId },
      include: { anggota: true },
    });
    await prisma.tKepengurusan.delete({ where: { idKepengurusan: numId } });
    await writeAuditLog({
      userId: session.user.id,
      action: "DELETE_MEMBER",
      resource: "members",
      resourceId: id,
      details: existing?.anggota ? { name: existing.anggota.namaLengkap } : undefined,
    });

    await revalidatePublicPaths([
      "/",
      "/tentang",
      "/tentang/sumber-daya",
      "/tentang/struktur",
      "/admin/members",
    ]);
    return { success: true };
  } catch (err: unknown) {
    return { success: false, message: "Gagal menghapus pengurus: " + (err instanceof Error ? err.message : String(err)) };
  }
}
