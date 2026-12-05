"use server";

import prisma from "@/lib/db";
import { getSession } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { slugify, generateUniqueSlug } from "@/lib/slug";
import { writeAuditLog } from "@/lib/audit";
import { postSchema, type PostInput } from "./schema";
import type { ActionResponse } from "@/types";
import { revalidatePublicPaths } from "@/lib/revalidate";

export async function createPostAction(data: PostInput): Promise<ActionResponse> {
  const session = await getSession();
  if (!session || !hasPermission(session.user, "posts:create")) {
    return { success: false, message: "Akses ditolak: Anda tidak memiliki izin membuat postingan." };
  }

  const parsed = postSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, message: "Data tidak valid", errors: parsed.error.flatten().fieldErrors };
  }

  const slug = await generateUniqueSlug("tBerita", parsed.data.slug || parsed.data.title);

  try {
    const now = Math.floor(Date.now() / 1000);
    const isPub = parsed.data.status.toLowerCase() === "published";
    const post = await prisma.tBerita.create({
      data: {
        judul: parsed.data.title,
        slug,
        kategori: parsed.data.category || "Berita",
        konten: parsed.data.content,
        ringkasan: parsed.data.excerpt,
        fotoCover: parsed.data.coverImageUrl,
        status: parsed.data.status.toLowerCase(),
        isFeatured: parsed.data.isFeatured ? 1 : 0,
        penulisId: session.user.id,
        diperbaruiOleh: session.user.id,
        tanggalPublish: isPub ? now : null,
        createdAt: now,
        updatedAt: now,
      },
    });

    await writeAuditLog({
      userId: session.user.id,
      action: "CREATE_POST",
      resource: "posts",
      resourceId: String(post.idBerita),
      details: { title: post.judul },
    });

    await revalidatePublicPaths([
      "/",
      "/kabar",
      `/kabar/${post.slug}`,
      "/admin/posts",
    ]);
    return { success: true, data: { id: String(post.idBerita), ...post } };
  } catch (err: unknown) {
    return { success: false, message: "Gagal menyimpan postingan: " + (err instanceof Error ? err.message : String(err)) };
  }
}

export async function updatePostAction(id: string, data: PostInput): Promise<ActionResponse> {
  const session = await getSession();
  if (!session || !hasPermission(session.user, "posts:update")) {
    return { success: false, message: "Akses ditolak: Anda tidak memiliki izin mengubah postingan." };
  }

  const parsed = postSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, message: "Data tidak valid", errors: parsed.error.flatten().fieldErrors };
  }

  const numId = parseInt(id, 10);
  if (isNaN(numId)) return { success: false, message: "ID postingan tidak valid." };

  try {
    const existing = await prisma.tBerita.findUnique({ where: { idBerita: numId } });
    if (!existing) return { success: false, message: "Postingan tidak ditemukan." };

    const now = Math.floor(Date.now() / 1000);
    const slugTarget = parsed.data.slug ? parsed.data.slug : (parsed.data.title || existing.slug);
    const slug = await generateUniqueSlug("tBerita", slugTarget, numId);
    const isPub = parsed.data.status.toLowerCase() === "published";
    const publishedAt = isPub ? (existing.tanggalPublish ?? now) : null;

    const updated = await prisma.tBerita.update({
      where: { idBerita: numId },
      data: {
        judul: parsed.data.title,
        slug,
        kategori: parsed.data.category || existing.kategori || "Berita",
        konten: parsed.data.content,
        ringkasan: parsed.data.excerpt,
        fotoCover: parsed.data.coverImageUrl,
        status: parsed.data.status.toLowerCase(),
        isFeatured: parsed.data.isFeatured ? 1 : 0,
        tanggalPublish: publishedAt,
        diperbaruiOleh: session.user.id,
        updatedAt: now,
      },
    });

    await writeAuditLog({
      userId: session.user.id,
      action: "UPDATE_POST",
      resource: "posts",
      resourceId: id,
      details: { title: updated.judul, status: updated.status },
    });

    await revalidatePublicPaths([
      "/",
      "/kabar",
      `/kabar/${existing.slug}`,
      `/kabar/${updated.slug}`,
      "/admin/posts",
    ]);
    return { success: true, data: { id: String(updated.idBerita), ...updated } };
  } catch (err: unknown) {
    return { success: false, message: "Gagal memperbarui postingan: " + (err instanceof Error ? err.message : String(err)) };
  }
}

export async function deletePostAction(id: string): Promise<ActionResponse> {
  const session = await getSession();
  if (!session || !hasPermission(session.user, "posts:delete")) {
    return { success: false, message: "Akses ditolak: Anda tidak memiliki izin menghapus postingan." };
  }

  const numId = parseInt(id, 10);
  if (isNaN(numId)) return { success: false, message: "ID postingan tidak valid." };

  try {
    const existing = await prisma.tBerita.findUnique({ where: { idBerita: numId } });
    await prisma.tBerita.delete({ where: { idBerita: numId } });
    await writeAuditLog({
      userId: session.user.id,
      action: "DELETE_POST",
      resource: "posts",
      resourceId: id,
      details: existing ? { title: existing.judul } : undefined,
    });

    await revalidatePublicPaths([
      "/",
      "/kabar",
      ...(existing?.slug ? [`/kabar/${existing.slug}`] : []),
      "/admin/posts",
    ]);
    return { success: true };
  } catch (err: unknown) {
    return { success: false, message: "Gagal menghapus postingan: " + (err instanceof Error ? err.message : String(err)) };
  }
}
