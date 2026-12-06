import { NextResponse } from "next/server";
import { storage } from "@/lib/storage";

export const dynamic = "force-dynamic";

const ALLOWED_RESPONSE_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
  "application/pdf",
]);

function inferContentType(key: string, storedType: string): string {
  const normalized = storedType.toLowerCase().split(";")[0].trim();
  if (ALLOWED_RESPONSE_MIME.has(normalized)) {
    return normalized;
  }
  const ext = key.split(".").pop()?.toLowerCase() || "";
  const map: Record<string, string> = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    gif: "image/gif",
    avif: "image/avif",
    pdf: "application/pdf",
  };
  return map[ext] || "application/octet-stream";
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ key: string[] }> }
) {
  const { key: segments } = await params;

  if (!segments || segments.length === 0) {
    return NextResponse.json({ error: "Berkas tidak ditemukan" }, { status: 404 });
  }

  // Validasi ketat untuk mencegah path traversal
  for (const seg of segments) {
    if (!seg || seg === "." || seg === ".." || seg.includes("\\") || seg.includes("\0")) {
      return NextResponse.json({ error: "Kunci berkas tidak valid" }, { status: 400 });
    }
  }

  const rawKey = segments.join("/");
  const objectKey = rawKey.startsWith("uploads/") ? rawKey : `uploads/${rawKey}`;

  try {
    const obj = await storage.getObject(objectKey);
    if (!obj) {
      return NextResponse.json({ error: "Berkas tidak ditemukan" }, { status: 404 });
    }

    const ifNoneMatch = request.headers.get("if-none-match");
    if (obj.etag && ifNoneMatch && ifNoneMatch === obj.etag) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: obj.etag,
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      });
    }

    const contentType = inferContentType(objectKey, obj.contentType);
    const headers: Record<string, string> = {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
    };

    if (obj.etag) {
      headers.ETag = obj.etag;
    }
    if (obj.contentLength) {
      headers["Content-Length"] = String(obj.contentLength);
    }

    return new NextResponse(Buffer.from(obj.body), {
      status: 200,
      headers,
    });
  } catch (err) {
    console.error("[/api/media/file] Gagal menyajikan media:", err);
    return NextResponse.json({ error: "Gagal memuat media" }, { status: 500 });
  }
}
