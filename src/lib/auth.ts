/**
 * auth.ts — Session Management (Edge-safe)
 *
 * Menggunakan cookie-based session dengan opaque token ber-entropi tinggi (32 bytes).
 * Setiap sesi tersimpan dan divalidasi ke tabel `T_Sesi` (model Prisma `tSesi`)
 * yang mencakup pengecekan masa aktif (`expires_at`), verifikasi status akun aktif,
 * serta penghapusan sesi kedaluwarsa.
 *
 * Modul crypto diakses melalui Web Crypto API (globalThis.crypto) yang kompatibel
 * murni dengan Cloudflare Workers Isolate dan Node.js 20+.
 */

import { cache } from "react";
import { cookies } from "next/headers";
import type { AuthUser, Session, PermissionKey } from "@/types";
import prisma, { queryRead } from "./db";
import { computeDefaultPermissions } from "./permissions";

export const SESSION_COOKIE_NAME = "perisai_session_id";
export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60; // 7 hari

// In-memory cache per-token (dibatasi maksimal 200 entri untuk mencegah memory leak di isolate)
const sessionMemoryCache = new Map<string, { session: Session; expiry: number }>();
const SESSION_CACHE_TTL_MS = 30 * 1000; // 30 detik
const SESSION_CACHE_MAX_SIZE = 200;

/**
 * Bersihkan cache sesi in-memory (dipanggil saat role/izin/status akun diubah).
 */
export function clearSessionMemoryCache(token?: string): void {
  if (token) {
    sessionMemoryCache.delete(token);
  } else {
    sessionMemoryCache.clear();
  }
}

function setSessionMemoryCache(token: string, session: Session, expiry: number): void {
  if (sessionMemoryCache.size >= SESSION_CACHE_MAX_SIZE) {
    const now = Date.now();
    for (const [k, v] of sessionMemoryCache.entries()) {
      if (v.expiry <= now) sessionMemoryCache.delete(k);
    }
    if (sessionMemoryCache.size >= SESSION_CACHE_MAX_SIZE) {
      const oldestKey = sessionMemoryCache.keys().next().value;
      if (oldestKey) sessionMemoryCache.delete(oldestKey);
    }
  }
  sessionMemoryCache.set(token, { session, expiry });
}

/**
 * Buat sesi baru di tabel T_Sesi dan kembalikan token unik ber-entropi tinggi.
 */
export async function createSessionRecord({
  idAkun,
  ipAddress,
  userAgent,
}: {
  idAkun: number;
  ipAddress?: string;
  userAgent?: string | null;
}): Promise<{ token: string; expiresAt: number }> {
  const tokenBytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(tokenBytes);
  const token = Array.from(tokenBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  const idSesi = globalThis.crypto.randomUUID();
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS;

  await prisma.tSesi.create({
    data: {
      idSesi,
      idAkun,
      token,
      ipAddress: ipAddress || null,
      userAgent: userAgent || null,
      expiresAt,
    },
  });

  return { token, expiresAt };
}

/**
 * Hapus sesi dari database berdasarkan token.
 */
export async function destroySessionRecord(token: string): Promise<void> {
  if (!token) return;
  sessionMemoryCache.delete(token);
  try {
    await prisma.tSesi.deleteMany({
      where: { token },
    });
  } catch (err) {
    console.warn("[auth] Gagal menghapus record T_Sesi:", err);
  }
}

/**
 * Ambil sesi dari cookie request saat ini.
 * Memvalidasi token terhadap tabel `T_Sesi` di database dan memeriksa masa kedaluwarsa.
 * Mengembalikan null jika token tidak ada, kedaluwarsa, atau akun tidak aktif.
 */
export const getSession = cache(async function getSession(): Promise<Session | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

    if (!token || token.trim() === "") {
      return null;
    }

    const nowMs = Date.now();
    const cached = sessionMemoryCache.get(token);
    if (cached && cached.expiry > nowMs) {
      return cached.session;
    }

    const now = Math.floor(nowMs / 1000);

    // 1 single JOIN query stateless via HTTP pipeline (menggantikan 7 query nested Prisma sekuensial)
    const rows = await queryRead<{
      expires_at: number;
      akun_is_active: number;
      nama_role: string;
      role_permissions: string | null;
      id_perisai: string;
      nama_lengkap: string;
      email: string;
      kep_id_departemen: number | null;
      kep_tier: string | null;
      dept_id: number | null;
      dept_slug: string | null;
      pos_title: string | null;
    }>(
      `SELECT
        s.expires_at,
        ak.is_active AS akun_is_active,
        r.nama_role,
        r.permissions AS role_permissions,
        a.id_perisai,
        a.nama_lengkap,
        a.email,
        k.id_departemen AS kep_id_departemen,
        k.tier AS kep_tier,
        d.id_departemen AS dept_id,
        d.slug AS dept_slug,
        j.nama_jabatan AS pos_title
      FROM T_Sesi s
      JOIN M_Akun ak ON ak.id_akun = s.id_akun
      JOIN M_Role r ON r.id_role = ak.id_role
      JOIN M_Anggota a ON a.id_perisai = ak.id_perisai
      LEFT JOIN T_Kepengurusan k ON k.id_kepengurusan = (
        SELECT k2.id_kepengurusan
        FROM T_Kepengurusan k2
        WHERE k2.id_perisai = a.id_perisai AND k2.status = 'aktif'
        ORDER BY k2.id_kepengurusan DESC
        LIMIT 1
      )
      LEFT JOIN M_Departemen d ON d.id_departemen = k.id_departemen
      LEFT JOIN M_Jabatan j ON j.id_jabatan = k.id_jabatan
      WHERE s.token = ?
      LIMIT 1`,
      [token]
    );

    const row = rows[0];
    if (!row) {
      return null;
    }

    // Validasi masa aktif sesi
    if (Number(row.expires_at) <= now) {
      try {
        await prisma.tSesi.deleteMany({ where: { token } });
      } catch {
        // Abaikan jika record telah dihapus oleh worker lain
      }
      return null;
    }

    if (Number(row.akun_is_active) !== 1 || !row.id_perisai) {
      return null;
    }

    const cmsRole = mapRoleToCmsRole(String(row.nama_role || "EDITOR"));
    const deptSlug = row.dept_slug || undefined;
    const deptNum = row.dept_id ?? row.kep_id_departemen ?? null;
    const posTitle = row.pos_title || undefined;
    const tier = row.kep_tier || undefined;

    // Baca permissions dinamis dari tabel M_Role
    let dynamicPermissions: PermissionKey[] = [];
    if (row.role_permissions) {
      try {
        const parsed = JSON.parse(row.role_permissions);
        if (Array.isArray(parsed) && parsed.length > 0) {
          dynamicPermissions = parsed as PermissionKey[];
        }
      } catch {
        // Abaikan jika parsing gagal
      }
    }

    // Jika permissions dinamis dari basis data ada, prioritaskan; fallback ke komputasi default jabatan
    const permissions =
      dynamicPermissions.length > 0
        ? dynamicPermissions
        : computeDefaultPermissions(cmsRole, posTitle, deptSlug);

    const sessionObj: Session = {
      user: {
        id: row.id_perisai,
        name: row.nama_lengkap,
        email: row.email,
        role: cmsRole,
        isActive: true,
        departmentId: deptSlug,
        departmentNumericId: deptNum !== null ? Number(deptNum) : null,
        positionTitle: posTitle,
        tier,
        permissions,
      },
      expires: new Date(Number(row.expires_at) * 1000).toISOString(),
    };

    setSessionMemoryCache(token, sessionObj, nowMs + SESSION_CACHE_TTL_MS);

    return sessionObj;
  } catch (err) {
    console.error("[auth] Error retrieving session:", err);
    return null;
  }
});

/**
 * Map nama role dari database PSDM ke role CMS internal.
 */
export function mapRoleToCmsRole(namaRole: string): AuthUser["role"] {
  switch (namaRole.toUpperCase()) {
    case "SUPER_ADMIN":
      return "SUPER_ADMIN";
    // Pengurus Inti (Ketua Umum, Sekum, Bendum) & Kepala Departemen (Kadep)
    case "ADMIN":
    case "PENGURUS_INTI":
    case "PIMPINAN":
    case "KADEP":
    case "BPH": // fallback kompatibilitas data legacy database lama jika ada
      return "ADMIN";
    default:
      return "EDITOR";
  }
}

// Parameter PBKDF2 standar PSDM (format 97-karakter: <32-hex salt>:<64-hex key>, 100k iterasi SHA-256)
// Kompatibel 100% dengan Web Crypto API di Cloudflare Workers (batas maksimum PBKDF2 = 100.000 iterasi) & Node.js 20+
const PSDM_PBKDF2_ITERATIONS = 100_000;
const PSDM_PBKDF2_HASH = "SHA-256";
const PSDM_PBKDF2_BITS = 256;

const HEX_REGEX = /^[0-9a-f]+$/i;
const PSDM_HASH_REGEX = /^[0-9a-f]{32}:[0-9a-f]{64}$/i;
const LEGACY_SHA256_REGEX = /^[0-9a-f]{64}$/i;

function constantTimeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function derivePbkdf2Hex(
  password: string,
  saltHex: string,
  iterations: number,
  hashAlg: "SHA-256" | "SHA-512",
  keyLengthBits: number
): Promise<string | null> {
  if (!saltHex || saltHex.length % 2 !== 0 || !HEX_REGEX.test(saltHex)) {
    return null;
  }
  const salt = new Uint8Array(saltHex.length / 2);
  for (let i = 0; i < salt.length; i++) {
    salt[i] = parseInt(saltHex.slice(i * 2, i * 2 + 2), 16);
  }
  const enc = new TextEncoder();
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveBits"]
  );
  const derivedBits = await globalThis.crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: hashAlg },
    keyMaterial,
    keyLengthBits
  );
  return Array.from(new Uint8Array(derivedBits))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Verifikasi password terhadap hash yang tersimpan di `M_Akun.password_hash`.
 *
 * Mendukung format:
 * 1. Format PSDM 97-karakter — "<32-hex salt>:<64-hex key>" (PBKDF2-SHA256, 100.000 iterasi, 16-byte raw hex salt, 32-byte key)
 * 2. Versioned Edge PBKDF2 — "pbkdf2$<iters>$<sha256|sha512>$<saltHex>:<keyHex>" (backward compatibility akun CMS sebelumnya)
 * 3. Legacy PBKDF2 / scrypt — "<saltHex>:<keyHex>" selain 97-karakter (mis. 161-karakter SHA-512/scrypt)
 * 4. Legacy SHA-256 hex — 64 karakter hex (seed data awal)
 */
export async function verifyPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  try {
    if (!storedHash || typeof storedHash !== "string") return false;
    const normalizedHash = storedHash.trim();
    if (!normalizedHash) return false;

    // Format 1: Standar PSDM 97-karakter ("<32-hex salt>:<64-hex key>", PBKDF2-SHA256 100k)
    if (normalizedHash.length === 97 && PSDM_HASH_REGEX.test(normalizedHash)) {
      const [saltHex, expectedKey] = normalizedHash.split(":");
      const computedHex = await derivePbkdf2Hex(
        password,
        saltHex,
        PSDM_PBKDF2_ITERATIONS,
        PSDM_PBKDF2_HASH,
        PSDM_PBKDF2_BITS
      );
      return computedHex !== null && constantTimeHexEqual(computedHex, expectedKey.toLowerCase());
    }

    // Format 2: Versioned Edge PBKDF2 ("pbkdf2$10000$sha256$saltHex:keyHex")
    if (normalizedHash.startsWith("pbkdf2$")) {
      const segs = normalizedHash.split("$");
      if (segs.length !== 4) return false;
      const iterations = Number(segs[1]);
      const algRaw = segs[2].toUpperCase();
      const hashAlg: "SHA-256" | "SHA-512" = algRaw === "SHA512" || algRaw === "SHA-512" ? "SHA-512" : "SHA-256";
      const keyParts = segs[3].split(":");
      if (keyParts.length !== 2) return false;
      const [saltHex, expectedKey] = keyParts;
      if (
        !Number.isFinite(iterations) ||
        iterations < 1000 ||
        !saltHex ||
        !expectedKey ||
        expectedKey.length % 2 !== 0 ||
        !HEX_REGEX.test(expectedKey)
      ) {
        return false;
      }
      const computedHex = await derivePbkdf2Hex(
        password,
        saltHex,
        iterations,
        hashAlg,
        expectedKey.length * 4
      );
      return computedHex !== null && constantTimeHexEqual(computedHex, expectedKey.toLowerCase());
    }

    // Format 3: Legacy PBKDF2 atau scrypt ("salt:hexKey", mis. 161-karakter SHA-512 / scrypt 64-byte)
    if (normalizedHash.includes(":")) {
      const parts = normalizedHash.split(":");
      if (parts.length !== 2 || !parts[0] || !parts[1]) return false;

      const [saltHex, expectedKey] = parts;
      if (expectedKey.length % 2 !== 0 || !HEX_REGEX.test(expectedKey)) {
        return false;
      }

      // 3a. Verifikasi dengan Web Crypto PBKDF2 (100k iterasi format lama)
      try {
        const expectedKeyLengthBits = expectedKey.length * 4;
        const hashAlg = expectedKeyLengthBits > 256 ? "SHA-512" : "SHA-256";
        const computedHexKey = await derivePbkdf2Hex(
          password,
          saltHex,
          PSDM_PBKDF2_ITERATIONS,
          hashAlg,
          expectedKeyLengthBits
        );
        if (computedHexKey && constantTimeHexEqual(computedHexKey, expectedKey.toLowerCase())) {
          return true;
        }
      } catch (pbkdf2Err) {
        console.warn("[auth] PBKDF2 verify skipped/failed:", pbkdf2Err);
      }

      // 3b. Fallback legacy scrypt HANYA di Node.js (di Cloudflare Workers scryptSync
      // mengonsumsi >35ms CPU & 16MB RAM sehingga melampaui batas Free Tier 10ms -> 500)
      const isWorkers =
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        typeof (globalThis as any).WebSocketPair !== "undefined" ||
        process.env.NEXT_RUNTIME === "edge";

      if (!isWorkers) {
        try {
          const cryptoMod = await import("node:crypto");
          if (typeof cryptoMod.scryptSync === "function") {
            const keyBuffer = Buffer.from(expectedKey, "hex");
            const derivedKey = cryptoMod.scryptSync(password, saltHex, keyBuffer.length);
            if (cryptoMod.timingSafeEqual(keyBuffer, derivedKey)) {
              return true;
            }
          }
        } catch {
          // Abaikan jika scryptSync tidak tersedia
        }
      }

      return false;
    }

    // Format 4: SHA-256 hex (legacy seed data)
    if (LEGACY_SHA256_REGEX.test(normalizedHash)) {
      const encoder = new TextEncoder();
      const data = encoder.encode(password);
      const hashBuffer = await globalThis.crypto.subtle.digest(
        "SHA-256",
        data
      );
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const sha256Hex = hashArray
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");

      return constantTimeHexEqual(sha256Hex, normalizedHash.toLowerCase());
    }

    return false;
  } catch (err) {
    console.error("[auth] Error verifying password:", err);
    return false;
  }
}

/**
 * Buat hash password dalam format 97-karakter standar PSDM (`<32-hex salt>:<64-hex key>`),
 * menggunakan Web Crypto PBKDF2-HMAC-SHA256 (100.000 iterasi, salt 16-byte, key 32-byte).
 * Kompatibel penuh antara CMS Website, sistem PSDM, Cloudflare Workers, dan Node.js 20+.
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const hexSalt = Array.from(salt)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const hexKey = await derivePbkdf2Hex(
    password,
    hexSalt,
    PSDM_PBKDF2_ITERATIONS,
    PSDM_PBKDF2_HASH,
    PSDM_PBKDF2_BITS
  );
  if (!hexKey) {
    throw new Error("Gagal menghasilkan hash kata sandi");
  }
  return `${hexSalt}:${hexKey}`;
}

/**
 * Cek apakah string hash kata sandi masih menggunakan format legacy SHA-256 (64 hex characters tanpa separator colon).
 */
export function isLegacyPasswordHash(storedHash: string): boolean {
  if (!storedHash || typeof storedHash !== "string") return false;
  return LEGACY_SHA256_REGEX.test(storedHash.trim());
}

export { SESSION_COOKIE_NAME as default };


