import { pbkdf2Sync } from "node:crypto";
import {
  hashPassword,
  verifyPassword,
  isLegacyPasswordHash,
} from "../src/lib/auth";
import { verifyTurnstileToken } from "../src/lib/turnstile";

function runTest(name: string, fn: () => void | Promise<void>): Promise<void> {
  return Promise.resolve()
    .then(() => fn())
    .then(() => {
      console.log(`  ✓ PASSED: ${name}`);
    })
    .catch((err) => {
      console.error(`  ✗ FAILED: ${name}`, err);
      throw err;
    });
}

function assert(condition: boolean, msg: string) {
  if (!condition) throw new Error(msg);
}

async function main() {
  console.log("🧪 Running Auth Re-hash & Turnstile security tests...");

  // 1. Uji deteksi legacy SHA-256 hash
  await runTest("isLegacyPasswordHash mendeteksi hash SHA-256 64-karakter dengan benar", () => {
    // SHA-256 hash untuk 'perisai2026'
    const legacySha256 = "a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3";
    assert(isLegacyPasswordHash(legacySha256) === true, "Harus mengidentifikasi SHA-256 sebagai legacy hash");

    const psdm97Hash = `${"a".repeat(32)}:${"b".repeat(64)}`;
    assert(psdm97Hash.length === 97, "Contoh hash PSDM harus tepat 97 karakter");
    assert(isLegacyPasswordHash(psdm97Hash) === false, "Hash PSDM 97-karakter tidak boleh dianggap legacy SHA-256");

    const versionedHash = `pbkdf2$10000$sha256$${"a".repeat(32)}:${"b".repeat(64)}`;
    assert(isLegacyPasswordHash(versionedHash) === false, "Hash versioned pbkdf2$ tidak boleh dianggap legacy SHA-256");

    assert(isLegacyPasswordHash("z".repeat(64)) === false, "64 karakter non-hex bukan legacy SHA-256");
    assert(isLegacyPasswordHash("") === false, "String kosong bukan legacy hash");
    assert(isLegacyPasswordHash("short") === false, "String pendek bukan legacy hash");
  });

  // 2. Uji verifikasi legacy SHA-256
  await runTest("verifyPassword dapat memverifikasi kata sandi legacy SHA-256", async () => {
    const rawPassword = "perisai2026";
    const legacySha256 = "4283b39888d7d101c980f6a155b8ce46377d5d9ecf23089bbc659d3e302bf5d7";

    const isMatch = await verifyPassword(rawPassword, legacySha256);
    assert(isMatch === true, "Kata sandi yang cocok dengan hash SHA-256 harus lolos");

    const isWrong = await verifyPassword("wrongpassword", legacySha256);
    assert(isWrong === false, "Kata sandi yang salah harus ditolak");
  });

  // 3. Uji hashing format 97-karakter standar PSDM dan verifikasinya
  await runTest("hashPassword menghasilkan format 97-karakter PSDM (PBKDF2-SHA256 100k) yang kompatibel penuh", async () => {
    const rawPassword = "rahasiaUKMPerisai2026!";
    const newHash = await hashPassword(rawPassword);

    assert(typeof newHash === "string", "Hash harus berupa string");
    assert(newHash.length === 97, `Hash PSDM harus tepat 97 karakter, didapat ${newHash.length}`);
    assert(/^[0-9a-f]{32}:[0-9a-f]{64}$/.test(newHash), "Format harus <32-hex salt>:<64-hex key>");

    const [saltHex, keyHex] = newHash.split(":");
    const expectedFromNode = pbkdf2Sync(
      rawPassword,
      Buffer.from(saltHex, "hex"),
      100_000,
      32,
      "sha256"
    ).toString("hex");
    assert(keyHex === expectedFromNode, "Derived key harus identik dengan PBKDF2-SHA256 100.000 iterasi PSDM");

    assert(isLegacyPasswordHash(newHash) === false, "Hash baru tidak boleh terdeteksi sebagai legacy hash");

    const isMatch = await verifyPassword(rawPassword, newHash);
    assert(isMatch === true, "verifyPassword harus memvalidasi kata sandi terhadap hash 97-karakter");

    const isMatchTrimUpper = await verifyPassword(rawPassword, `  ${newHash.toUpperCase()}  `);
    assert(isMatchTrimUpper === true, "verifyPassword harus menoleransi whitespace dan hex huruf besar");

    const isWrong = await verifyPassword("salahKataSandi", newHash);
    assert(isWrong === false, "verifyPassword harus menolak kata sandi yang salah terhadap hash 97-karakter");

    const malformed97 = `${"g".repeat(32)}:${"a".repeat(64)}`;
    assert((await verifyPassword(rawPassword, malformed97)) === false, "Hash 97-karakter non-hex harus ditolak");
  });

  // 4. Uji backward compatibility format versioned Edge PBKDF2 (117-karakter akun CMS lama)
  await runTest("verifyPassword tetap memverifikasi format versioned Edge PBKDF2 (pbkdf2$10000$sha256$...)", async () => {
    const rawPassword = "akunCmsLama2026";
    const saltHex = "0123456789abcdef0123456789abcdef";
    const keyHex = pbkdf2Sync(rawPassword, Buffer.from(saltHex, "hex"), 10_000, 32, "sha256").toString("hex");
    const legacyCmsHash = `pbkdf2$10000$sha256$${saltHex}:${keyHex}`;

    assert(legacyCmsHash.length === 117, "Format versioned pbkdf2$10000$sha256$ harus 117 karakter");
    assert((await verifyPassword(rawPassword, legacyCmsHash)) === true, "Harus menerima hash versioned CMS lama");
    assert((await verifyPassword("salah", legacyCmsHash)) === false, "Harus menolak password salah pada hash versioned");
  });

  // 4. Uji Turnstile tanpa secret key (graceful bypass agar admin tidak terkunci jika belum diset)
  await runTest("verifyTurnstileToken melewatkan verifikasi jika secret key kosong", async () => {
    const prevSecret = process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY;
    const prevOldSecret = process.env.TURNSTILE_SECRET_KEY;

    try {
      delete process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY;
      delete process.env.TURNSTILE_SECRET_KEY;

      const res = await verifyTurnstileToken("");
      assert(res === true, "Harus mengembalikan true jika secret key tidak dikonfigurasi (graceful bypass)");
    } finally {
      if (prevSecret) process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY = prevSecret;
      if (prevOldSecret) process.env.TURNSTILE_SECRET_KEY = prevOldSecret;
    }
  });

  // 5. Uji Turnstile token bypass ketika widget belum aktif di client
  await runTest("verifyTurnstileToken menerima token bypass client 'turnstile-not-configured'", async () => {
    const prevSecret = process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY;

    try {
      process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY = "dummy-secret-key";

      const resBypass = await verifyTurnstileToken("turnstile-not-configured");
      assert(resBypass === true, "Token 'turnstile-not-configured' harus di-bypass");

      const resDevBypass = await verifyTurnstileToken("dev-bypass-turnstile-token");
      assert(resDevBypass === true, "Token 'dev-bypass-turnstile-token' harus di-bypass");
    } finally {
      if (prevSecret) {
        process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY = prevSecret;
      } else {
        delete process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY;
      }
    }
  });


  // 6. Uji Turnstile jika secret key ada namun token kosong
  await runTest("verifyTurnstileToken menolak token kosong meskipun secret key diset", async () => {
    const prevSecret = process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY;

    try {
      process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY = "dummy-secret-key";

      const resEmpty = await verifyTurnstileToken("");
      assert(resEmpty === false, "Token kosong harus ditolak");

      const resWhitespace = await verifyTurnstileToken("   ");
      assert(resWhitespace === false, "Token whitespace harus ditolak");
    } finally {
      if (prevSecret) {
        process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY = prevSecret;
      } else {
        delete process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY;
      }
    }
  });

  console.log("🎉 All Auth Re-hash & Turnstile tests passed successfully!\n");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
