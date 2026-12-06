/**
 * storage/index.ts — Storage Driver Factory (Edge-safe)
 *
 * Memilih driver penyimpanan berdasarkan:
 * - STORAGE_DRIVER env var: "r2" | "s3" | "local"
 * - Di edge runtime (Cloudflare Workers), selalu gunakan S3/R2,
 *   karena filesystem lokal tidak tersedia.
 */

import { S3StorageDriver } from "./s3";

export interface StoredObjectData {
  body: Uint8Array;
  contentType: string;
  etag?: string;
  contentLength?: number;
}

export interface StorageDriver {
  upload(
    file: Buffer | Uint8Array,
    filename: string,
    mimeType?: string
  ): Promise<{ url: string; path: string }>;
  getObject(key: string): Promise<StoredObjectData | null>;
  delete(path: string): Promise<boolean>;
}

/** Apakah runtime saat ini adalah Cloudflare Workers / edge */
function isEdgeRuntime(): boolean {
  return (
    typeof (globalThis as unknown as { WebSocketPair?: unknown }).WebSocketPair !== "undefined" ||
    process.env.NEXT_RUNTIME === "edge" ||
    process.env.NODE_ENV === "production"
  );
}

const globalForStorage = globalThis as unknown as {
  storageDrivers?: Record<string, StorageDriver>;
};

function hasCloudStorageCredentials(): boolean {
  const accessKeyId =
    process.env.R2_ACCESS_KEY_ID ||
    process.env.S3_ACCESS_KEY_ID ||
    process.env.AWS_ACCESS_KEY_ID ||
    "";
  const secretAccessKey =
    process.env.R2_SECRET_ACCESS_KEY ||
    process.env.S3_SECRET_ACCESS_KEY ||
    process.env.AWS_SECRET_ACCESS_KEY ||
    "";
  const bucket =
    process.env.R2_BUCKET ||
    process.env.R2_BUCKET_NAME ||
    process.env.S3_BUCKET ||
    "";
  return Boolean(accessKeyId && secretAccessKey && bucket);
}

export function getStorageDriver(): StorageDriver {
  const requestedDriver = (process.env.STORAGE_DRIVER || "").toLowerCase();
  const useLocal =
    !isEdgeRuntime() &&
    (requestedDriver === "local" || (!requestedDriver && !hasCloudStorageCredentials()));
  const driver = useLocal ? "local" : requestedDriver || "r2";

  if (!globalForStorage.storageDrivers) {
    globalForStorage.storageDrivers = {};
  }

  if (globalForStorage.storageDrivers[driver]) {
    return globalForStorage.storageDrivers[driver];
  }

  let instance: StorageDriver;
  if (useLocal) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { LocalStorageDriver } = require("./local");
      instance = new LocalStorageDriver();
    } catch {
      instance = new S3StorageDriver();
    }
  } else {
    instance = new S3StorageDriver();
  }

  globalForStorage.storageDrivers[driver] = instance;
  return instance;
}

export const storage: StorageDriver = new Proxy({} as StorageDriver, {
  get(_target, prop) {
    const driver = getStorageDriver();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const val = (driver as any)[prop];
    if (typeof val === "function") {
      return val.bind(driver);
    }
    return val;
  },
});

