import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import r2IncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache";
import { withRegionalCache } from "@opennextjs/cloudflare/overrides/incremental-cache/regional-cache";
import memoryQueue from "@opennextjs/cloudflare/overrides/queue/memory-queue";

// ISR cache di R2 dibungkus Cache API regional mode "long-lived" (default TTL 5 menit,
// tetap mengikuti revalidate halaman) agar data disajikan dari DC lokal Cloudflare (~50-150ms)
// tanpa terus-menerus mengambil dari R2 lintas-region setiap 60 detik.
export default defineCloudflareConfig({
  incrementalCache: withRegionalCache(r2IncrementalCache, {
    mode: "long-lived",
    defaultLongLivedTtlSec: 300,
  }),
  queue: memoryQueue,
});
