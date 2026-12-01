/**
 * db.ts — Prisma Client Singleton (Edge-safe)
 *
 * Strategi inisialisasi:
 * - PRODUCTION / EDGE (Cloudflare Workers): @prisma/adapter-libsql (pure web, zero native C++)
 *   Turso URL & token dibaca dari environment variables (wrangler secrets).
 * - DEVELOPMENT / LOCAL: Gunakan LibSQL jika TURSO_DATABASE_URL tersedia,
 *   atau better-sqlite3 secara dinamis di dalam blok else (dev only).
 *
 * ⚠️ TIDAK ADA credentials yang di-hardcode di file ini.
 */

import type { PrismaClient } from "@prisma/client";
import { PrismaLibSql } from "@prisma/adapter-libsql/web";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

const CF_CONTEXT_SYMBOL = Symbol.for("__cloudflare-context__");
const perRequestPrisma = new WeakMap<object, PrismaClient>();

function isCloudflareWorkersRuntime(): boolean {
  return (
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    typeof (globalThis as any).WebSocketPair !== "undefined" ||
    process.env.NEXT_RUNTIME === "edge"
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let ClientConstructor: any;

function getPrismaClientClass(): any {
  if (ClientConstructor) return ClientConstructor;

  // Cloudflare Workers (workerd) mendefinisikan WebSocketPair di globalThis dan melarang WebAssembly.Module() runtime.
  // Oleh karena itu, di Cloudflare Workers wajib menggunakan @prisma/client/edge (pre-compiled WASM).
  // Di Node.js (test suite, local development, dll.), gunakan @prisma/client standar.
  if (isCloudflareWorkersRuntime()) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    ClientConstructor = require("@prisma/client/edge").PrismaClient;
  } else {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    ClientConstructor = require("@prisma/client").PrismaClient;
  }

  return ClientConstructor;
}

function createPrismaClient(): PrismaClient {
  const isProduction = process.env.NODE_ENV === "production";
  const tursoUrl =
    process.env.TURSO_DATABASE_URL ||
    (process.env.DATABASE_URL?.startsWith("libsql://")
      ? process.env.DATABASE_URL
      : undefined);

  const PrismaClientClass = getPrismaClientClass();

  // Jika di production atau ada URL Turso, gunakan adapter LibSQL Web (Edge-safe)
  if (isProduction || tursoUrl) {
    if (!tursoUrl && isProduction) {
      console.warn(
        "[db] Peringatan: TURSO_DATABASE_URL tidak terdeteksi saat build time. Menggunakan fallback adapter agar proses build tidak terhenti."
      );
    }

    const adapter = new PrismaLibSql({
      url: tursoUrl || "libsql://perisai-dev-psdm.aws-ap-northeast-1.turso.io",
      authToken: process.env.TURSO_AUTH_TOKEN || undefined,
    });

    return new PrismaClientClass({
      adapter,
      log: isProduction ? ["error"] : ["error", "warn"],
    });
  }

  // Development / Local SQLite: dynamic require agar TIDAK di-bundle ke Cloudflare Workers
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { PrismaBetterSqlite3 } = require("@prisma/adapter-better-sqlite3");
    const dbPath = (process.env.DATABASE_URL || "file:./psdm-db.db").replace(
      /^file:/,
      ""
    );
    const adapter = new PrismaBetterSqlite3({ url: dbPath });

    return new PrismaClientClass({
      adapter,
      log: ["error", "warn"],
    });
  } catch (error) {
    console.warn(
      "[db] Fallback better-sqlite3 gagal di lingkungan lokal, mencoba LibSQL adapter:",
      error
    );
    const adapter = new PrismaLibSql({
      url: process.env.DATABASE_URL || "file:./psdm-db.db",
    });
    return new PrismaClientClass({ adapter, log: ["error", "warn"] });
  }
}

// Di Cloudflare Workers, JANGAN berbagi 1 PrismaClient/PrismaLibSql lintas request:
// @prisma/adapter-libsql memakai Mutex internal sehingga request yang batal/timeout
// bisa menyebabkan deadlock/cross-request I/O (Cloudflare error 1101).
// Kita isolasi 1 PrismaClient per ExecutionContext (WeakMap) sementara WASM compiler
// tetap di-cache global oleh @prisma/client/edge.
function getDbInstance(): PrismaClient {
  if (isCloudflareWorkersRuntime()) {
    const cfContext = (
      globalThis as unknown as Record<symbol, { ctx?: object } | undefined>
    )[CF_CONTEXT_SYMBOL];
    const reqKey = cfContext?.ctx;
    if (reqKey && typeof reqKey === "object") {
      let reqClient = perRequestPrisma.get(reqKey);
      if (!reqClient) {
        reqClient = createPrismaClient();
        perRequestPrisma.set(reqKey, reqClient);
      }
      return reqClient;
    }
    return createPrismaClient();
  }

  if (globalForPrisma.prisma) {
    return globalForPrisma.prisma;
  }
  const client = createPrismaClient();
  globalForPrisma.prisma = client;
  return client;
}

export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getDbInstance();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const val = (client as any)[prop];
    if (typeof val === "function") {
      return val.bind(client);
    }
    return val;
  },
});

export type SqlArg = string | number | bigint | boolean | null | undefined;

export interface ReadStatement {
  sql: string;
  args?: SqlArg[];
}

interface HranaValue {
  type: "null" | "integer" | "float" | "text" | "blob";
  value?: string | number;
  base64?: string;
}

function encodeHranaArg(v: SqlArg): HranaValue {
  if (v === null || v === undefined) {
    return { type: "null" };
  }
  if (typeof v === "boolean") {
    return { type: "integer", value: v ? "1" : "0" };
  }
  if (typeof v === "bigint") {
    return { type: "integer", value: v.toString() };
  }
  if (typeof v === "number") {
    if (Number.isInteger(v)) {
      return { type: "integer", value: String(v) };
    }
    return { type: "float", value: v };
  }
  return { type: "text", value: String(v) };
}

function decodeHranaValue(cell: HranaValue | null | undefined): unknown {
  if (!cell || cell.type === "null") return null;
  if (cell.type === "integer" || cell.type === "float") {
    return Number(cell.value);
  }
  if (cell.type === "text") {
    return cell.value !== undefined ? String(cell.value) : "";
  }
  if (cell.type === "blob") {
    return cell.base64 ?? cell.value ?? null;
  }
  return cell.value ?? null;
}

function getTursoHttpEndpoint(): { url: string; authToken?: string } | null {
  const raw =
    process.env.TURSO_DATABASE_URL ||
    (process.env.DATABASE_URL?.startsWith("libsql://") ||
    process.env.DATABASE_URL?.startsWith("https://")
      ? process.env.DATABASE_URL
      : undefined);

  if (!raw) return null;

  const base = raw.replace(/^libsql:\/\//i, "https://").replace(/\/+$/, "");
  return {
    url: `${base}/v2/pipeline`,
    authToken: process.env.TURSO_AUTH_TOKEN || undefined,
  };
}

/**
 * Eksekusi satu atau banyak query SELECT dalam SATU HTTP request pipeline ke Turso
 * (`POST /v2/pipeline`) — tanpa handshake ekstra dan tanpa async-mutex internal
 * `@prisma/adapter-libsql` yang memaksa Promise.all() berjalan sekuensial satu per satu.
 *
 * Di lingkungan lokal SQLite (tanpa TURSO_DATABASE_URL), fallback otomatis ke
 * `prisma.$queryRawUnsafe`.
 */
export async function batchRead(
  statements: ReadStatement[]
): Promise<Array<Array<Record<string, unknown>>>> {
  if (statements.length === 0) return [];

  const endpoint = getTursoHttpEndpoint();
  if (endpoint) {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (endpoint.authToken) {
      headers.Authorization = `Bearer ${endpoint.authToken}`;
    }

    const res = await fetch(endpoint.url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        requests: [
          ...statements.map((stmt) => ({
            type: "execute",
            stmt: {
              sql: stmt.sql,
              ...(stmt.args && stmt.args.length > 0
                ? { args: stmt.args.map(encodeHranaArg) }
                : {}),
            },
          })),
          { type: "close" },
        ],
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`Turso pipeline HTTP ${res.status}: ${errBody.slice(0, 200)}`);
    }

    const payload = (await res.json()) as {
      results?: Array<{
        type: "ok" | "error";
        error?: { message?: string };
        response?: {
          type: string;
          result?: {
            cols?: Array<{ name?: string | null }>;
            rows?: HranaValue[][];
          };
        };
      }>;
    };

    const results = payload.results ?? [];
    const output: Array<Array<Record<string, unknown>>> = [];

    for (let i = 0; i < statements.length; i++) {
      const item = results[i];
      if (!item || item.type === "error") {
        throw new Error(
          item?.error?.message || `Turso pipeline query #${i} failed`
        );
      }
      const cols = item.response?.result?.cols ?? [];
      const rows = item.response?.result?.rows ?? [];
      output.push(
        rows.map((row) => {
          const obj: Record<string, unknown> = {};
          for (let c = 0; c < cols.length; c++) {
            const colName = cols[c]?.name ?? `col_${c}`;
            obj[colName] = decodeHranaValue(row[c]);
          }
          return obj;
        })
      );
    }

    return output;
  }

  // Fallback SQLite lokal (better-sqlite3)
  const db = getDbInstance();
  return Promise.all(
    statements.map((stmt) =>
      db.$queryRawUnsafe<Array<Record<string, unknown>>>(
        stmt.sql,
        ...(stmt.args ?? [])
      )
    )
  );
}

/**
 * Helper 1-statement read cepat melalui pipeline stateless (tanpa mutex Prisma).
 */
export async function queryRead<T = Record<string, unknown>>(
  sql: string,
  args: SqlArg[] = []
): Promise<T[]> {
  const [rows] = await batchRead([{ sql, args }]);
  return (rows ?? []) as T[];
}

export default prisma;
