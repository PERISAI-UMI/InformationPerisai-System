import { test } from "node:test";
import assert from "node:assert/strict";
import { expandPublicPaths, revalidatePublicPaths } from "../src/lib/revalidate";

test("expandPublicPaths mengekspansi alias rewrite tanpa duplikasi", () => {
  const expanded = expandPublicPaths([
    "/",
    "/kabar",
    "/kabar/lomba-karya-tulis/",
    "/peluang",
    "/peluang/pkm-2026",
    "/tentang/sumber-daya",
    "/admin/posts",
  ]);

  assert.deepEqual(new Set(expanded), new Set([
    "/",
    "/kabar",
    "/activity",
    "/kabar/lomba-karya-tulis",
    "/activity/lomba-karya-tulis",
    "/peluang",
    "/competition",
    "/peluang/pkm-2026",
    "/competition/pkm-2026",
    "/tentang/sumber-daya",
    "/about/sumber-daya",
    "/admin/posts",
  ]));
});

test("revalidatePublicPaths memicu HEAD x-prerender-revalidate ke WORKER_SELF_REFERENCE hanya untuk rute publik", async () => {
  const cfSym = Symbol.for("__cloudflare-context__");
  const prevCtx = (globalThis as Record<symbol, unknown>)[cfSym];
  const prevPreviewId = process.env.NEXT_PREVIEW_MODE_ID;
  const prevAppUrl = process.env.NEXT_PUBLIC_APP_URL;

  const calls: Array<{ url: string; method?: string; headers?: Record<string, string> }> = [];

  (globalThis as Record<symbol, unknown>)[cfSym] = {
    env: {
      WORKER_SELF_REFERENCE: {
        fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
          calls.push({
            url: String(input),
            method: init?.method,
            headers: init?.headers as Record<string, string>,
          });
          return new Response(null, { status: 200 });
        },
      },
    },
  };
  process.env.NEXT_PREVIEW_MODE_ID = "test-preview-id-123";
  process.env.NEXT_PUBLIC_APP_URL = "https://perisaiumi.web.id";

  try {
    await revalidatePublicPaths(["/", "/kabar", "/peluang/asas", "/admin/posts"]);

    const calledUrls = new Set(calls.map((c) => c.url));
    assert.deepEqual(calledUrls, new Set([
      "https://perisaiumi.web.id/",
      "https://perisaiumi.web.id/kabar",
      "https://perisaiumi.web.id/activity",
      "https://perisaiumi.web.id/peluang/asas",
      "https://perisaiumi.web.id/competition/asas",
    ]));

    for (const c of calls) {
      assert.equal(c.method, "HEAD");
      assert.equal(c.headers?.["x-prerender-revalidate"], "test-preview-id-123");
      assert.equal(c.headers?.["x-isr"], "1");
    }
  } finally {
    if (prevCtx === undefined) {
      delete (globalThis as Record<symbol, unknown>)[cfSym];
    } else {
      (globalThis as Record<symbol, unknown>)[cfSym] = prevCtx;
    }
    if (prevPreviewId === undefined) delete process.env.NEXT_PREVIEW_MODE_ID;
    else process.env.NEXT_PREVIEW_MODE_ID = prevPreviewId;
    if (prevAppUrl === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = prevAppUrl;
  }
});
