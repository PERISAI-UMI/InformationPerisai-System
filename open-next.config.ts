import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import r2IncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache";
import memoryQueue from "@opennextjs/cloudflare/overrides/queue/memory-queue";

// Gunakan R2 Incremental Cache secara langsung tanpa RegionalCache wrapper
// agar setiap revalidasi on-demand dari panel admin langsung konsisten
// secara global di seluruh edge datacenter Cloudflare (zero cross-DC stale).
export default defineCloudflareConfig({
  incrementalCache: r2IncrementalCache,
  queue: memoryQueue,
});
