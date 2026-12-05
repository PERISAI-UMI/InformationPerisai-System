"use server";

import prisma from "@/lib/db";
import { getSession, clearSessionMemoryCache, hashPassword } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { writeAuditLog } from "@/lib/audit";
import { userSchema, type UserInput } from "./schema";
import type { ActionResponse } from "@/types";
import { revalidatePath } from "next/cache";

async function findRoleByName(roleName: string) {
  const target = roleName.trim().toLowerCase();
  const roles = await prisma.mRole.findMany({
    select: { idRole: true, namaRole: true },
  });
  return roles.find((r) => r.namaRole.trim().toLowerCase() === target) || null;
}

export async function createUserAction(data: UserInput): Promise<ActionResponse> {
  const session = await getSession();
  if (!session || !hasPermission(session.user, "users:create")) {
    return {
      success: false,
      message: "Akses ditolak: Hanya Super Admin yang berhak membuat atau mendaftarkan akun pengguna.",
    };
  }

  const parsed = userSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, message: "Data tidak valid", errors: parsed.error.flatten().fieldErrors };
  }

  const rawPassword = (parsed.data.password || "").trim();
  if (rawPassword.length < 6) {
    return {
      success: false,
      message: "Kata sandi wajib diisi minimal 6 karakter untuk akun baru.",
    };
  }

  try {
    const existing = await prisma.mAnggota.findUnique({
      where: { email: parsed.data.email.trim().toLowerCase() },
    });
    if (!existing) {
      return {
        success: false,
        message: "Akun pengurus belum ada di sistem database PSDM. Pastikan email terdaftar di data pengurus.",
      };
    }

    const roleRecord = await findRoleByName(parsed.data.role);
    if (!roleRecord) {
      return {
        success: false,
        message: `Peran '${parsed.data.role}' tidak ditemukan di sistem.`,
      };
    }

    const hashedPassword = await hashPassword(rawPassword);
    const activeFlag = parsed.data.isActive ? 1 : 0;
    const now = Math.floor(Date.now() / 1000);

    await prisma.$transaction(async (tx) => {
      if (parsed.data.name.trim() && parsed.data.name.trim() !== existing.namaLengkap) {
        await tx.mAnggota.update({
          where: { idPerisai: existing.idPerisai },
          data: { namaLengkap: parsed.data.name.trim(), updatedAt: now },
        });
      }

      const akun = await tx.mAkun.upsert({
        where: { idPerisai: existing.idPerisai },
        update: {
          idRole: roleRecord.idRole,
          passwordHash: hashedPassword,
          isActive: activeFlag,
          updatedAt: now,
        },
        create: {
          idPerisai: existing.idPerisai,
          idRole: roleRecord.idRole,
          passwordHash: hashedPassword,
          isActive: activeFlag,
          createdAt: now,
          updatedAt: now,
        },
      });

      if (activeFlag === 0) {
        await tx.tSesi.deleteMany({ where: { idAkun: akun.idAkun } });
      }
    });

    await writeAuditLog({
      userId: session.user.id,
      action: "ASSIGN_USER_ACCESS",
      resource: "users",
      resourceId: existing.idPerisai,
      details: { email: existing.email, role: roleRecord.namaRole, isActive: parsed.data.isActive },
    });

    clearSessionMemoryCache();
    revalidatePath("/admin/users");
    return { success: true, data: existing };
  } catch (err: unknown) {
    return {
      success: false,
      message: "Gagal mengatur hak akses pengguna: " + (err instanceof Error ? err.message : String(err)),
    };
  }
}

export async function updateUserAction(id: string, data: UserInput): Promise<ActionResponse> {
  const session = await getSession();
  if (!session || !hasPermission(session.user, "users:update")) {
    return { success: false, message: "Akses ditolak: Anda tidak memiliki izin memperbarui akun pengguna." };
  }

  const parsed = userSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, message: "Data tidak valid", errors: parsed.error.flatten().fieldErrors };
  }

  try {
    const existingAkun = await prisma.mAkun.findUnique({ where: { idPerisai: id } });
    if (!existingAkun) {
      return { success: false, message: "Akun pengguna tidak ditemukan." };
    }

    const roleRecord = await findRoleByName(parsed.data.role);
    if (!roleRecord) {
      return {
        success: false,
        message: `Peran '${parsed.data.role}' tidak ditemukan di sistem.`,
      };
    }

    const now = Math.floor(Date.now() / 1000);
    const activeFlag = parsed.data.isActive ? 1 : 0;
    const rawPassword = (parsed.data.password || "").trim();
    const nextPasswordHash = rawPassword.length >= 6 ? await hashPassword(rawPassword) : undefined;

    await prisma.$transaction(async (tx) => {
      await tx.mAnggota.update({
        where: { idPerisai: id },
        data: {
          namaLengkap: parsed.data.name.trim(),
          updatedAt: now,
        },
      });

      await tx.mAkun.update({
        where: { idPerisai: id },
        data: {
          idRole: roleRecord.idRole,
          isActive: activeFlag,
          ...(nextPasswordHash ? { passwordHash: nextPasswordHash } : {}),
          updatedAt: now,
        },
      });

      // Cabut sesi aktif jika akun dinonaktifkan atau kata sandi direset
      if (activeFlag === 0 || nextPasswordHash) {
        await tx.tSesi.deleteMany({ where: { idAkun: existingAkun.idAkun } });
      }
    });

    await writeAuditLog({
      userId: session.user.id,
      action: "UPDATE_USER_ACCESS",
      resource: "users",
      resourceId: id,
      details: {
        role: roleRecord.namaRole,
        isActive: parsed.data.isActive,
        passwordChanged: Boolean(nextPasswordHash),
      },
    });

    clearSessionMemoryCache();
    revalidatePath("/admin/users");
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      message: "Gagal memperbarui pengguna: " + (err instanceof Error ? err.message : String(err)),
    };
  }
}

export async function toggleUserStatusAction(id: string, isActive: boolean): Promise<ActionResponse> {
  const session = await getSession();
  if (!session || !hasPermission(session.user, "users:update")) {
    return {
      success: false,
      message: "Akses ditolak: Anda tidak memiliki izin mengaktifkan/menonaktifkan pengguna.",
    };
  }

  try {
    const existingAkun = await prisma.mAkun.findUnique({ where: { idPerisai: id } });
    if (!existingAkun) {
      return { success: false, message: "Akun pengguna tidak ditemukan." };
    }

    const now = Math.floor(Date.now() / 1000);
    await prisma.$transaction(async (tx) => {
      await tx.mAkun.update({
        where: { idPerisai: id },
        data: { isActive: isActive ? 1 : 0, updatedAt: now },
      });

      if (!isActive) {
        await tx.tSesi.deleteMany({ where: { idAkun: existingAkun.idAkun } });
      }
    });

    await writeAuditLog({
      userId: session.user.id,
      action: isActive ? "ACTIVATE_USER_CMS" : "DEACTIVATE_USER_CMS",
      resource: "users",
      resourceId: id,
    });

    clearSessionMemoryCache();
    revalidatePath("/admin/users");
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      message: "Gagal mengubah status pengguna: " + (err instanceof Error ? err.message : String(err)),
    };
  }
}
