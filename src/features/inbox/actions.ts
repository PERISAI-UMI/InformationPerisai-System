"use server";

import prisma from "@/lib/db";
import { getSession } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { checkRateLimit } from "@/lib/rate-limit";
import { verifyTurnstileToken } from "@/lib/turnstile";
import { writeAuditLog } from "@/lib/audit";
import { contactSchema, type ContactInput } from "./schema";
import type { ActionResponse } from "@/types";
import { revalidatePath } from "next/cache";

export async function sendContactMessageAction(data: ContactInput): Promise<ActionResponse> {
  const parsed = contactSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, message: "Data formulir tidak valid", errors: parsed.error.flatten().fieldErrors };
  }

  // Rate Limiting berdasarkan email
  const rl = checkRateLimit(`contact-${parsed.data.email}`, { limit: 3, windowMs: 15 * 60 * 1000 });
  if (!rl.isAllowed) {
    return { success: false, message: "Terlalu banyak permintaan pesan. Silakan tunggu beberapa menit sebelum mencoba lagi." };
  }

  // Cloudflare Turnstile anti-bot token verification
  const isHuman = await verifyTurnstileToken(parsed.data.turnstileToken || "");
  if (!isHuman) {
    return {
      success: false,
      message: "Verifikasi keamanan Turnstile gagal atau kedaluwarsa. Silakan coba kembali.",
    };
  }


  try {
    const message = await prisma.tPesanMasuk.create({
      data: {
        namaPengirim: parsed.data.name,
        email: parsed.data.email,
        noWa: parsed.data.phone || null,
        tujuan: parsed.data.purpose || "pertanyaan",
        subjek: parsed.data.subject,
        isiPesan: parsed.data.message,
        createdAt: Math.floor(Date.now() / 1000),
      },
    });

    return {
      success: true,
      message: "Pesan Anda berhasil dikirim ke pengurus UKM PERISAI UMI.",
      data: { id: String(message.idPesan), ...message },
    };
  } catch (err: unknown) {
    return { success: false, message: "Gagal mengirim pesan: " + (err instanceof Error ? err.message : String(err)) };
  }
}

export async function markAsReadAction(id: string): Promise<ActionResponse> {
  const session = await getSession();
  if (!session || !hasPermission(session.user, "inbox:mark_read")) {
    return { success: false, message: "Akses ditolak: Anda tidak memiliki izin membaca/menandai pesan." };
  }

  const numId = parseInt(id, 10);
  if (isNaN(numId)) return { success: false, message: "ID pesan tidak valid." };

  try {
    await prisma.tPesanMasuk.update({
      where: { idPesan: numId },
      data: { isRead: 1 },
    });

    revalidatePath("/admin", "layout");
    revalidatePath("/admin/inbox");
    return { success: true };
  } catch (err: unknown) {
    return { success: false, message: "Gagal menandai pesan: " + (err instanceof Error ? err.message : String(err)) };
  }
}

export async function deleteMessageAction(id: string): Promise<ActionResponse> {
  const session = await getSession();
  if (!session || !hasPermission(session.user, "inbox:delete")) {
    return { success: false, message: "Akses ditolak: Anda tidak memiliki izin menghapus pesan masuk." };
  }

  const numId = parseInt(id, 10);
  if (isNaN(numId)) return { success: false, message: "ID pesan tidak valid." };

  try {
    await prisma.tPesanMasuk.delete({ where: { idPesan: numId } });
    await writeAuditLog({
      userId: session.user.id,
      action: "DELETE_INBOX_MESSAGE",
      resource: "inbox",
      resourceId: id,
    });

    revalidatePath("/admin", "layout");
    revalidatePath("/admin/inbox");
    return { success: true };
  } catch (err: unknown) {
    return { success: false, message: "Gagal menghapus pesan: " + (err instanceof Error ? err.message : String(err)) };
  }
}
