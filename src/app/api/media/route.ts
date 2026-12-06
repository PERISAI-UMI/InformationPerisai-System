import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { storage } from "@/lib/storage";
import { processImageWithMeta } from "@/lib/images";
import prisma from "@/lib/db";

export const dynamic = "force-dynamic";

// Batas ukuran file: 10 MB (gambar besar otomatis dikompres di klien sebelum upload)
const MAX_FILE_SIZE = 10 * 1024 * 1024;

// Tipe file yang diizinkan (SVG ditolak untuk mencegah risiko stored XSS pada bucket publik)
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
  "application/pdf",
]);

function detectMimeFromBuffer(buf: Buffer): string | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    buf.length >= 4 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return "image/png";
  }
  if (
    buf.length >= 4 &&
    buf[0] === 0x47 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x38
  ) {
    return "image/gif";
  }
  if (
    buf.length >= 12 &&
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return "image/webp";
  }
  if (
    buf.length >= 12 &&
    buf[4] === 0x66 &&
    buf[5] === 0x74 &&
    buf[6] === 0x79 &&
    buf[7] === 0x70 &&
    buf.subarray(8, 12).toString("ascii") === "avif"
  ) {
    return "image/avif";
  }
  if (buf.length >= 4 && buf.subarray(0, 4).toString("ascii") === "%PDF") {
    return "application/pdf";
  }
  return null;
}

function resolveFileMime(file: File, buffer: Buffer): string {
  const raw = (file.type || "").toLowerCase().split(";")[0].trim();
  if (raw === "image/svg+xml" || file.name.toLowerCase().endsWith(".svg")) {
    return "image/svg+xml";
  }
  if (raw === "image/jpg") return "image/jpeg";
  if (ALLOWED_MIME_TYPES.has(raw)) return raw;

  // Fallback magic bytes (menangani browser/OS yang mengirim MIME kosong atau application/octet-stream)
  const sniffed = detectMimeFromBuffer(buffer);
  if (sniffed) return sniffed;

  const ext = (file.name.split(".").pop() || "").toLowerCase();
  const extMap: Record<string, string> = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    gif: "image/gif",
    avif: "image/avif",
    pdf: "application/pdf",
  };
  return extMap[ext] || raw || "unknown";
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session || !can(session.user, "create", "gallery")) {
    return NextResponse.json({ error: "Akses ditolak" }, { status: 403 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json(
        { error: "Tidak ada berkas yang diunggah" },
        { status: 400 }
      );
    }

    // Validasi ukuran file
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: `Ukuran berkas melebihi batas maksimum (${MAX_FILE_SIZE / 1024 / 1024} MB)` },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const resolvedMime = resolveFileMime(file, buffer);

    // Validasi tipe MIME
    if (!ALLOWED_MIME_TYPES.has(resolvedMime)) {
      return NextResponse.json(
        {
          error:
            resolvedMime === "image/svg+xml"
              ? "Format SVG tidak diizinkan demi keamanan. Gunakan PNG, JPG, atau WebP."
              : `Tipe berkas tidak didukung (${resolvedMime}). Gunakan JPG, PNG, WebP, GIF, AVIF, atau PDF.`,
        },
        { status: 400 }
      );
    }

    const isImage = resolvedMime.startsWith("image/");
    const originalExt = "." + (file.name.split(".").pop() || "bin").toLowerCase();

    // Proses gambar secara atomik tanpa global mutable state (aman untuk upload paralel)
    const processed = isImage
      ? await processImageWithMeta(buffer, resolvedMime, originalExt, { maxWidth: 1920 })
      : { buffer, outputExt: originalExt, outputMime: resolvedMime, convertedToWebp: false };

    const processedBuffer = processed.buffer;
    const outputExt = processed.outputExt;
    const outputMime = processed.outputMime;

    // Sanitasi nama file: hapus karakter non-alphanumeric kecuali _ dan -
    const baseName = file.name
      .replace(/\.[^/.]+$/, "")
      .replace(/[^a-zA-Z0-9_-]/g, "_")
      .slice(0, 100); // batasi panjang nama

    // Tambahkan random salt untuk menjamin keunikan kunci penyimpanan saat upload paralel/batch
    const randomSalt = Math.random().toString(36).substring(2, 8);
    const cleanFilename = `${Date.now()}-${randomSalt}-${baseName}${outputExt}`;

    // Upload ke storage (R2 atau lokal)
    const uploaded = await storage.upload(processedBuffer, cleanFilename, outputMime);

    // Simpan metadata ke T_Media
    const idMedia = `med-${Date.now()}-${randomSalt}`;
    const mediaRecord = await prisma.tMedia.create({
      data: {
        idMedia,
        kunciPenyimpanan: cleanFilename,
        namaBerkas: file.name,
        tipeMime: outputMime,
        ukuranByte: processedBuffer.length,
        url: uploaded.url,
        diunggahOleh: session.user.id,
        createdAt: Math.floor(Date.now() / 1000),
      },
    });

    return NextResponse.json({
      id: mediaRecord.idMedia,
      storageKey: mediaRecord.kunciPenyimpanan,
      url: uploaded.url,
      path: uploaded.path,
      mimeType: outputMime,
      sizeBytes: processedBuffer.length,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[/api/media] Gagal mengunggah media:", message);
    return NextResponse.json(
      { error: "Gagal mengunggah media: " + message },
      { status: 500 }
    );
  }
}
