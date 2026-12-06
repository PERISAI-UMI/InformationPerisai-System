/**
 * media-url.ts — Normalisasi URL media agar tidak pernah terkena blokir ISP Indonesia pada `*.r2.dev`.
 *
 * Banyak ISP di Indonesia (XL Axiata, IndiHome, dll.) memblokir domain publik bawaan Cloudflare
 * `pub-*.r2.dev` (mengembalikan halaman blokir dengan sertifikat tidak cocok -> ERR_CERT_AUTHORITY_INVALID).
 * Helper ini mengubah URL `*.r2.dev` menjadi path same-origin `/api/media/file/...` yang disajikan
 * langsung dari domain utama melalui Cloudflare Workers + CDN cache.
 */

export function isBlockedR2DevUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.hostname.toLowerCase().endsWith(".r2.dev");
  } catch {
    return false;
  }
}

export function normalizeMediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.hostname.toLowerCase().endsWith(".r2.dev")) {
        const cleanPath = parsed.pathname.replace(/^\/+/, "");
        if (cleanPath) {
          return `/api/media/file/${cleanPath}`;
        }
      }
    } catch {
      // Biarkan apa adanya jika bukan URL valid
    }
  }

  return trimmed;
}

export function hasCustomMediaImage(url?: string | null): url is string {
  return Boolean(
    url &&
      !url.includes("og-default") &&
      !url.endsWith("default.jpg") &&
      (url.startsWith("http") ||
        url.startsWith("/uploads") ||
        url.startsWith("/images") ||
        url.startsWith("/api/media/"))
  );
}
