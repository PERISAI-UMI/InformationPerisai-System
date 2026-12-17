import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

const CF_CONTEXT_SYMBOL = Symbol.for("__cloudflare-context__");

interface ServiceFetcher {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

interface CloudflareRuntimeContext {
  env?: {
    WORKER_SELF_REFERENCE?: ServiceFetcher;
  };
}

const ALIAS_PREFIX_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["/kabar", "/activity"],
  ["/peluang", "/competition"],
  ["/tentang", "/about"],
];

/**
 * Ekspansi path publik beserta alias rewrite-nya (/kabar <-> /activity,
 * /peluang <-> /competition, /tentang <-> /about) tanpa duplikasi.
 */
export function expandPublicPaths(paths: string[]): string[] {
  const expanded = new Set<string>();

  for (const raw of paths) {
    if (!raw) continue;
    const normalized = raw === "/" ? "/" : raw.replace(/\/+$/, "");
    expanded.add(normalized);

    for (const [a, b] of ALIAS_PREFIX_PAIRS) {
      if (normalized === a || normalized.startsWith(`${a}/`)) {
        expanded.add(b + normalized.slice(a.length));
      } else if (normalized === b || normalized.startsWith(`${b}/`)) {
        expanded.add(a + normalized.slice(b.length));
      }
    }
  }

  return Array.from(expanded);
}

async function resolveOrigin(): Promise<string> {
  try {
    const hdrs = await headers();
    const host = hdrs.get("x-forwarded-host") || hdrs.get("host");
    if (host) {
      const proto =
        hdrs.get("x-forwarded-proto") ||
        (host.includes("localhost") || host.startsWith("127.") ? "http" : "https");
      return `${proto}://${host}`;
    }
  } catch {
    // Di luar konteks request (misal unit test)
  }

  const configured = process.env.NEXT_PUBLIC_APP_URL || "https://perisaiumi.web.id";
  return configured.replace(/\/+$/, "");
}

/**
 * Revalidasi path pada Next.js + paksa pembaruan langsung R2 ISR cache di Cloudflare Workers.
 *
 * Mengapa perlu ini?
 * Pada `@opennextjs/cloudflare` tanpa D1/DO `tagCache`, `revalidatePath()` tidak menulis
 * tag invalidation sehingga R2 incremental cache tetap menyajikan HTML lama hingga masa
 * `revalidate` habis (+1 request `STALE`). Dengan memanggil `WORKER_SELF_REFERENCE` memakai
 * header internal `x-prerender-revalidate` (mekanisme resmi yang sama dengan `memory-queue`),
 * halaman publik langsung dirender ulang dari Turso dan menimpa R2 secara sinkron sebelum
 * Server Action kembali ke browser admin.
 */
export async function revalidatePublicPaths(paths: string[]): Promise<void> {
  const allPaths = expandPublicPaths(paths);

  for (const p of allPaths) {
    try {
      revalidatePath(p);
    } catch {
      // Abaikan jika dipanggil di luar runtime Next.js (misal unit test)
    }
  }

  // Trigger on-demand ISR re-render di Cloudflare Workers untuk halaman publik saja
  const cfContext = (
    globalThis as unknown as Record<symbol, CloudflareRuntimeContext | undefined>
  )[CF_CONTEXT_SYMBOL];
  const selfService = cfContext?.env?.WORKER_SELF_REFERENCE;
  const previewModeId =
    process.env.NEXT_PREVIEW_MODE_ID || process.env.__NEXT_PREVIEW_MODE_ID;

  if (!selfService || !previewModeId) {
    return;
  }

  const publicPaths = allPaths.filter((p) => !p.startsWith("/admin"));
  if (publicPaths.length === 0) return;

  const origin = await resolveOrigin();

  await Promise.allSettled(
    publicPaths.map(async (path) => {
      let response: Response | undefined;
      try {
        response = await selfService.fetch(`${origin}${path}`, {
          method: "HEAD",
          headers: {
            "x-prerender-revalidate": previewModeId,
            "x-isr": "1",
          },
          signal: AbortSignal.timeout(8_000),
        });
      } catch (err) {
        console.warn(`[revalidate] Gagal merevalidasi ${path}:`, err);
      } finally {
        try {
          await response?.body?.cancel();
        } catch {
          // Stream sudah selesai atau kosong
        }
      }
    })
  );
}
