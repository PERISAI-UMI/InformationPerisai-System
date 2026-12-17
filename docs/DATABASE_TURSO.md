# Dokumentasi Lengkap Basis Data Turso (LibSQL) — UKM PERISAI UMI

Dokumen ini merupakan referensi teknis lengkap untuk arsitektur, skema, relasi, indeks, pipeline query, keamanan, serta operasional basis data **Turso Cloud (LibSQL / SQLite)** pada sistem **InformationPerisai-System (UKM PERISAI UMI)**.

> **Sumber Kebenaran Skema**: Dokumentasi ini disusun langsung dari kode produksi dan definisi skema aktif pada:
> - `prisma/schema.prisma` (21 model Prisma)
> - `db/migrations/002_complete_perisai_schema.sql` (DDL SQLite/LibSQL tunggal)
> - `src/lib/db.ts` (Adapter Prisma & Turso HTTP Pipeline `v2/pipeline`)
> - `docs/decisions.md` (ADR 002, ADR 007, ADR 008, ADR 009)
> - `db/protected-schema.snapshot.json` & `db/guard.mjs` (proteksi tabel PSDM)

---

## Daftar Isi

1. [Ringkasan Arsitektur Database Turso](#1-ringkasan-arsitektur-database-turso)
2. [Konfigurasi Koneksi & Environment Variables](#2-konfigurasi-koneksi--environment-variables)
3. [Diagram Relasi Entitas (ERD)](#3-diagram-relasi-entitas-erd)
4. [Kamus Data Lengkap — 21 Tabel Fisik](#4-kamus-data-lengkap--21-tabel-fisik)
   - [Bagian 1: Tabel Master Data & Referensi Akademik (`M_*`)](#bagian-1-tabel-master-data--referensi-akademik-m_)
   - [Bagian 2: Data Keanggotaan, Akun & Sesi](#bagian-2-data-keanggotaan-akun--sesi)
   - [Bagian 3: Transaksi Kepengurusan & Program Kerja](#bagian-3-transaksi-kepengurusan--program-kerja)
   - [Bagian 4: Konten Publik & Portofolio Prestasi](#bagian-4-konten-publik--portofolio-prestasi)
   - [Bagian 5: Keuangan, Pesan, Pengaturan, Audit & Media](#bagian-5-keuangan-pesan-pengaturan-audit--media)
5. [Daftar Indeks & Optimasi Query](#5-daftar-indeks--optimasi-query)
6. [Kamus Kunci Konfigurasi (`T_Pengaturan`)](#6-kamus-kunci-konfigurasi-t_pengaturan)
7. [Pemetaan Fitur Website ↔ Tabel Database](#7-pemetaan-fitur-website--tabel-database)
8. [Autentikasi, Sesi, RBAC & Audit Log](#8-autentikasi-sesi-rbac--audit-log)
9. [Integrasi Database Bersama PSDM & Schema Guard](#9-integrasi-database-bersama-psdm--schema-guard)
10. [Temuan Konsistensi Skema & Catatan Penting](#10-temuan-konsistensi-skema--catatan-penting)
11. [Panduan Operasional Turso CLI, Backup & Diagnostik](#11-panduan-operasional-turso-cli-backup--diagnostik)

---

## 1. Ringkasan Arsitektur Database Turso

Sistem menggunakan basis data berbasis **SQLite / LibSQL** dengan dua mode runtime yang diatur otomatis oleh `src/lib/db.ts`:

```mermaid
flowchart LR
    App["Next.js 16 App Router"] --> ReadPath{"Jenis Operasi"}
    ReadPath -- "SELECT / Read Cepat" --> Pipeline["batchRead() / queryRead()"]
    ReadPath -- "INSERT / UPDATE / DELETE / ORM" --> PrismaProxy["Prisma Client Proxy"]

    Pipeline -- "TURSO_DATABASE_URL aktif" --> TursoHTTP["Turso Hrana HTTP\nPOST /v2/pipeline"]
    Pipeline -- "Lokal tanpa Turso" --> LocalSQLite["SQLite Lokal\n(psdm-db.db via better-sqlite3)"]

    PrismaProxy -- "Cloudflare Workers (Edge)" --> PrismaEdge["@prisma/client/edge\n+ @prisma/adapter-libsql/web\n(1 client per ExecutionContext)"]
    PrismaProxy -- "Node.js + Turso" --> PrismaNodeTurso["@prisma/client\n+ @prisma/adapter-libsql/web"]
    PrismaProxy -- "Node.js Lokal" --> PrismaLocal["@prisma/client\n+ @prisma/adapter-better-sqlite3"]

    PrismaEdge --> TursoCloud[("Turso Cloud LibSQL\nRegion Tokyo aws-ap-northeast-1")]
    PrismaNodeTurso --> TursoCloud
    TursoHTTP --> TursoCloud
    PrismaLocal --> LocalSQLite
```

### Karakteristik Teknis Utama
| Aspek | Implementasi di Proyek |
| :--- | :--- |
| **Engine Database** | Turso Cloud (LibSQL — fork SQLite untuk edge) di produksi; SQLite 3 (`psdm-db.db`) untuk development lokal |
| **Region Rekomendasi** | Tokyo (`aws-ap-northeast-1`) untuk latensi optimal dari Indonesia |
| **ORM** | Prisma `7.10.0` (`engineType = "client"`, tanpa binary query engine Rust) |
| **Adapter Produksi (Edge)** | `@prisma/adapter-libsql/web` + `@prisma/client/edge` (pre-compiled WASM, 100% bebas modul C++ native, kompatibel Cloudflare Workers `workerd`) |
| **Adapter Lokal** | `@prisma/adapter-better-sqlite3` (di-`require` dinamis agar tidak masuk bundle Cloudflare Workers) |
| **Isolasi Per-Request di Workers** | `WeakMap<ExecutionContext, PrismaClient>` mencegah deadlock mutex / Cloudflare Error `1101` (cross-request I/O) |
| **Stateless Batch Read Pipeline** | `batchRead()` & `queryRead()` mengirim banyak query `SELECT` sekaligus dalam **1 HTTP request** ke `POST https://<host>/v2/pipeline` (Hrana v2 JSON), menghindari async-mutex internal `@prisma/adapter-libsql` (memangkas 13 query beranda menjadi 1 roundtrip ~95ms) |
| **Format Timestamp** | Seluruh kolom waktu (`created_at`, `updated_at`, `expires_at`, `tanggal_publish`, `deadline_pendaftaran`, dll.) menggunakan **Unix Epoch Integer (detik)** dengan default `(unixepoch())` |
| **Zona Waktu Tampilan** | WITA (`Asia/Makassar`, UTC+8) sesuai ADR 006 |
| **Konvensi Skema** | 21 tabel fisik bersih hasil konsolidasi ADR 009: **9 Tabel Master (`M_*`)** dan **12 Tabel Transaksi/Operasional (`T_*`)** |

---

## 2. Konfigurasi Koneksi & Environment Variables

### Variabel Lingkungan Turso
```env
# Produksi / Cloudflare Workers (Wajib menggunakan libsql:// atau https://)
TURSO_DATABASE_URL=libsql://<nama-db>-<org>.aws-ap-northeast-1.turso.io
TURSO_AUTH_TOKEN=<jwt-token-dari-turso>

# Development Offline Lokal (dipakai hanya jika TURSO_DATABASE_URL kosong & NODE_ENV !== production)
DATABASE_URL=file:./psdm-db.db
```

### Prioritas Resolusi Koneksi di `src/lib/db.ts`
1. Jika `TURSO_DATABASE_URL` terisi **atau** `DATABASE_URL` diawali `libsql://` **atau** `NODE_ENV === "production"` → sistem memakai **Turso LibSQL** (`@prisma/adapter-libsql/web` untuk Prisma, dan `POST <https-url>/v2/pipeline` untuk `batchRead`/`queryRead`).
2. Jika di lingkungan `development` dan tidak ada URL Turso → sistem memakai **SQLite lokal** (`DATABASE_URL` atau default `file:./psdm-db.db`) melalui `@prisma/adapter-better-sqlite3`.

### Pendaftaran Secret di Cloudflare Workers (Wrangler)
Secret tidak pernah disimpan di `wrangler.jsonc` maupun Git. Daftarkan via CLI:
```bash
npx wrangler secret put TURSO_DATABASE_URL
npx wrangler secret put TURSO_AUTH_TOKEN
```
Atau secara massal menggunakan `npm run secrets:setup` (`scripts/setup-secrets.sh`).

---

## 3. Diagram Relasi Entitas (ERD)

```mermaid
erDiagram
    M_Fakultas ||--o{ M_Jurusan : "memiliki"
    M_Jurusan ||--o{ M_Anggota : "asal prodi"
    M_Anggota ||--o| M_Akun : "memiliki akun"
    M_Role ||--o{ M_Akun : "otorisasi"
    M_Akun ||--o{ T_Sesi : "sesi aktif"
    M_Akun ||--o{ T_Audit_Log : "aktor audit"

    M_Departemen ||--o{ M_Jabatan : "struktur jabatan"
    M_Departemen ||--o{ T_Kepengurusan : "penempatan"
    M_Periode ||--o{ T_Kepengurusan : "periode jabatan"
    M_Anggota ||--o{ T_Kepengurusan : "menjabat"
    M_Jabatan ||--o{ T_Kepengurusan : "posisi"

    M_Departemen ||--o{ T_Proker : "program kerja"
    M_Periode ||--o{ T_Proker : "periode proker"
    M_Anggota ||--o{ T_Proker : "PJ / editor"

    M_Departemen ||--o{ T_Berita : "terkait dept"
    M_Anggota ||--o{ T_Berita : "penulis / editor"

    M_Departemen ||--o{ T_Kompetisi : "kurator dept"
    M_Anggota ||--o{ T_Kompetisi : "penulis / editor"

    M_Anggota ||--o{ T_Prestasi : "peraih prestasi"
    T_Prestasi ||--o{ T_Prestasi_Anggota : "anggota tim"
    M_Anggota ||--o{ T_Prestasi_Anggota : "referensi anggota"

    M_Periode ||--o{ T_Keuangan : "pembukuan periode"
    M_Anggota ||--o{ T_Keuangan : "dicatat oleh"

    M_Anggota ||--o{ T_Pesan_Masuk : "dibalas oleh"
    M_Anggota ||--o{ T_Pengaturan : "diperbarui oleh"
    M_Anggota ||--o{ T_Media : "diunggah oleh"

    M_Pembina {
        int id_pembina PK
        text nama
        text jabatan
        text kategori
    }
```

---

## 4. Kamus Data Lengkap — 21 Tabel Fisik

### Ringkasan Tabel

| Kategori | Jumlah | Daftar Tabel |
| :--- | :---: | :--- |
| **Master (`M_*`)** | 9 | `M_Fakultas`, `M_Jurusan`, `M_Departemen`, `M_Jabatan`, `M_Periode`, `M_Role`, `M_Pembina`, `M_Anggota`, `M_Akun` |
| **Transaksi (`T_*`)** | 12 | `T_Sesi`, `T_Kepengurusan`, `T_Proker`, `T_Berita`, `T_Kompetisi`, `T_Prestasi`, `T_Prestasi_Anggota`, `T_Keuangan`, `T_Pesan_Masuk`, `T_Pengaturan`, `T_Audit_Log`, `T_Media` |
| **Total** | **21** | Seluruh tabel menggunakan normalisasi 1NF–3NF (ADR 008 & ADR 009) |

---

### Bagian 1: Tabel Master Data & Referensi Akademik (`M_*`)

#### 1. `M_Fakultas` (Model Prisma: `MFakultas`)
Referensi fakultas di Universitas Muslim Indonesia (3NF).

| Kolom | Tipe | Constraint | Default | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `id_fakultas` | `INTEGER` | `PK`, `AUTOINCREMENT` | — | ID unik fakultas |
| `nama_fakultas` | `TEXT` | `NOT NULL`, `UNIQUE` | — | Nama resmi fakultas (mis. Fakultas Ilmu Komputer) |
| `kode_fakultas` | `TEXT` | `UNIQUE`, `NULL` | `NULL` | Kode singkat fakultas (mis. `FIKOM`, `FT`) |
| `created_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembuatan (epoch detik) |
| `updated_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembaruan terakhir |

---

#### 2. `M_Jurusan` (Model Prisma: `MJurusan`)
Program studi/jurusan yang berelasi hierarkis ke `M_Fakultas`.

| Kolom | Tipe | Constraint | Default | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `id_jurusan` | `INTEGER` | `PK`, `AUTOINCREMENT` | — | ID unik program studi |
| `id_fakultas` | `INTEGER` | `NOT NULL`, `FK → M_Fakultas(id_fakultas)` `ON DELETE CASCADE` | — | Fakultas induk |
| `nama_jurusan` | `TEXT` | `NOT NULL` | — | Nama program studi |
| `jenjang` | `TEXT` | `NOT NULL` | `'S1'` | Jenjang pendidikan (`S1`, `S2`, `D3`, `Profesi`) |
| `created_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembuatan |
| `updated_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembaruan |

---

#### 3. `M_Departemen` (Model Prisma: `MDepartemen`)
Master departemen & divisi fungsionaris UKM PERISAI UMI beserta profil publiknya.

| Kolom | Tipe | Constraint | Default | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `id_departemen` | `INTEGER` | `PK`, `AUTOINCREMENT` | — | ID unik departemen |
| `nama_departemen` | `TEXT` | `NOT NULL`, `UNIQUE` | — | Nama lengkap departemen |
| `singkatan` | `TEXT` | `NOT NULL`, `UNIQUE` | — | Singkatan (mis. `RISTEK`, `PSDM`, `HUMAS`, `MEDFO`, `KOMPRES`, `PENALARAN`) |
| `slug` | `TEXT` | `NOT NULL`, `UNIQUE` | — | Slug URL ramah SEO (mis. `ristek`, `humas`) |
| `tupoksi_utama` | `TEXT` | `NULL` | `NULL` | Tugas pokok dan fungsi utama |
| `deskripsi_singkat` | `TEXT` | `NULL` | `NULL` | Ringkasan profil departemen di portal publik |
| `visi` | `TEXT` | `NULL` | `NULL` | Visi departemen |
| `misi` | `TEXT` | `NULL` | `NULL` | Misi departemen |
| `foto_grup` | `TEXT` | `NULL` | `NULL` | URL foto bersama pengurus departemen |
| `urutan` | `INTEGER` | `NOT NULL` | `0` | Urutan tampilan publik |
| `is_active` | `INTEGER` | `NOT NULL` | `1` | Status aktif (`1` = aktif, `0` = nonaktif) |
| `created_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembuatan |
| `updated_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembaruan |

---

#### 4. `M_Jabatan` (Model Prisma: `MJabatan`)
Master jabatan fungsionaris dan level hirarki organisasi.

| Kolom | Tipe | Constraint | Default | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `id_jabatan` | `INTEGER` | `PK`, `AUTOINCREMENT` | — | ID unik jabatan |
| `id_departemen` | `INTEGER` | `NULL`, `FK → M_Departemen(id_departemen)` `ON DELETE SET NULL` | `NULL` | Departemen terkait (`NULL` untuk Pengurus Inti) |
| `nama_jabatan` | `TEXT` | `NOT NULL` | — | Nama jabatan (mis. Ketua Umum, Sekretaris Umum, Kepala Departemen, Staf Ahli) |
| `level_hirarki` | `INTEGER` | `NOT NULL` | `5` | `1` = Ketua Umum, `2` = Sekum/Bendum, `3` = Kadep, `4` = Staf Ahli, `5` = Anggota |
| `urutan` | `INTEGER` | `NOT NULL` | `0` | Urutan tampilan dalam level hirarki |
| `created_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembuatan |
| `updated_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembaruan |

> **Catatan Logika Aplikasi (`src/features/members/queries.public.ts`)**: `level_hirarki <= 2` dipetakan ke tier `"inti"`, `level_hirarki === 3` ke `"kadep"`, dan lainnya ke `"staf"`.

---

#### 5. `M_Periode` (Model Prisma: `MPeriode`)
Periode masa bakti kepengurusan tahunan. Hanya satu periode yang bernilai `is_active = 1` pada satu waktu.

| Kolom | Tipe | Constraint | Default | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `id_periode` | `INTEGER` | `PK`, `AUTOINCREMENT` | — | ID unik periode |
| `nama_periode` | `TEXT` | `NOT NULL`, `UNIQUE` | — | Nama periode (contoh: `2026/2027`) |
| `tahun_mulai` | `INTEGER` | `NOT NULL` | — | Tahun mulai kepengurusan (mis. `2026`) |
| `tahun_selesai` | `INTEGER` | `NOT NULL` | — | Tahun selesai kepengurusan (mis. `2027`) |
| `is_active` | `INTEGER` | `NOT NULL` | `0` | Penanda periode aktif (`1` = aktif, `0` = arsip) |
| `tema_kepengurusan` | `TEXT` | `NULL` | `NULL` | Nama/tema kabinet |
| `visi` | `TEXT` | `NULL` | `NULL` | Visi periode |
| `misi` | `TEXT` | `NULL` | `NULL` | Misi periode |
| `created_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembuatan |
| `updated_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembaruan |

---

#### 6. `M_Role` (Model Prisma: `MRole`)
Master peran otorisasi CMS (RBAC) yang mendukung daftar izin dinamis dalam format JSON.

| Kolom | Tipe | Constraint | Default | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `id_role` | `INTEGER` | `PK`, `AUTOINCREMENT` | — | ID unik role |
| `nama_role` | `TEXT` | `NOT NULL`, `UNIQUE` | — | Kode role: `SUPER_ADMIN`, `ADMIN` (atau `PENGURUS_INTI`/`PIMPINAN`/`KADEP`), `EDITOR`, `ANGGOTA` |
| `label` | `TEXT` | `NOT NULL` | — | Nama tampilan ramah pengguna |
| `deskripsi` | `TEXT` | `NULL` | `NULL` | Penjelasan kewenangan role |
| `permissions` | `TEXT` | `NULL` | `'[]'` | JSON Array `PermissionKey[]` untuk RBAC dinamis; jika kosong, fallback ke `computeDefaultPermissions()` |
| `is_system` | `INTEGER` (Prisma: `Boolean`) | `NOT NULL` | `0` (`false`) | `1` = role bawaan sistem (dilindungi dari penghapusan) |
| `created_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembuatan |
| `updated_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembaruan |

---

#### 7. `M_Pembina` (Model Prisma: `MPembina`)
Master Dewan Pembina, Dewan Penasihat Organisasi (DPO), dan Alumni Kehormatan.

| Kolom | Tipe | Constraint | Default | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `id_pembina` | `INTEGER` | `PK`, `AUTOINCREMENT` | — | ID unik pembina |
| `nama` | `TEXT` | `NOT NULL` | — | Nama lengkap (tanpa/dengan gelar) |
| `gelar` | `TEXT` | `NULL` | `NULL` | Gelar akademik (digabung `, <gelar>` di tampilan publik) |
| `jabatan` | `TEXT` | `NOT NULL` | — | Jabatan (mis. Dewan Pembina, Dewan Penasihat) |
| `kategori` | `TEXT` | `NOT NULL` | `'pembina'` | Nilai: `pembina`, `penasihat`, `alumni_kehormatan` |
| `foto_url` | `TEXT` | `NULL` | `NULL` | URL foto profil |
| `linkedin` | `TEXT` | `NULL` | `NULL` | URL profil LinkedIn |
| `urutan` | `INTEGER` | `NOT NULL` | `0` | Urutan tampilan |
| `is_active` | `INTEGER` | `NOT NULL` | `1` | `1` = tampil di halaman publik |
| `created_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembuatan |
| `updated_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembaruan |

---

### Bagian 2: Data Keanggotaan, Akun & Sesi

#### 8. `M_Anggota` (Model Prisma: `MAnggota`)
Biodata induk anggota & fungsionaris UKM PERISAI UMI. Menggunakan **ID PERISAI (PRN)** sebagai Primary Key.

| Kolom | Tipe | Constraint | Default | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `id_perisai` | `TEXT` | `PK` | — | Nomor registrasi anggota tanpa spasi (contoh: `PRN0238`) |
| `nama_lengkap` | `TEXT` | `NOT NULL` | — | Nama lengkap anggota |
| `nim` | `TEXT` | `NOT NULL`, `UNIQUE` | — | Nomor Induk Mahasiswa UMI |
| `id_jurusan` | `INTEGER` | `NULL`, `FK → M_Jurusan(id_jurusan)` `ON DELETE SET NULL` | `NULL` | Program studi (fakultas diturunkan via `M_Jurusan` — 3NF) |
| `angkatan` | `INTEGER` | `NOT NULL` | — | Tahun masuk kuliah (mis. `2023`, `2024`) |
| `gen` | `INTEGER` | `NOT NULL` | — | Generasi anggota di UKM PERISAI (mis. `10`, `11`) |
| `tempat_lahir` | `TEXT` | `NULL` | `NULL` | Kota/kabupaten lahir |
| `tanggal_lahir` | `TEXT` | `NULL` | `NULL` | Format ISO `YYYY-MM-DD` |
| `jenis_kelamin` | `TEXT` | `NULL` | `'L'` | `L` (Laki-laki) atau `P` (Perempuan) |
| `email` | `TEXT` | `NOT NULL`, `UNIQUE` | — | Email unik (dapat digunakan untuk login) |
| `no_wa` | `TEXT` | `NULL` | `NULL` | Nomor WhatsApp |
| `alamat` | `TEXT` | `NULL` | `NULL` | Alamat domisili |
| `linkedin` | `TEXT` | `NULL` | `NULL` | Tautan profil LinkedIn |
| `instagram` | `TEXT` | `NULL` | `NULL` | Username/URL Instagram |
| `hobi` | `TEXT` | `NULL` | `NULL` | Minat/hobi anggota |
| `quotes` | `TEXT` | `NULL` | `NULL` | Kutipan pribadi |
| `foto_url` | `TEXT` | `NULL` | `NULL` | URL foto profil (R2 / lokal) |
| `status` | `TEXT` | `NOT NULL` | `'aktif'` | Status keanggotaan: `aktif`, `demisioner`, `alumni`, `cuti` |
| `created_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembuatan |
| `updated_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembaruan |

---

#### 9. `M_Akun` (Model Prisma: `MAkun`)
Kredensial login panel CMS yang dipisahkan dari biodata (`M_Anggota`) untuk kepatuhan 3NF dan keamanan.

| Kolom | Tipe | Constraint | Default | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `id_akun` | `INTEGER` | `PK`, `AUTOINCREMENT` | — | ID internal akun |
| `id_perisai` | `TEXT` | `NOT NULL`, `UNIQUE`, `FK → M_Anggota(id_perisai)` `ON DELETE CASCADE` | — | Relasi 1:1 ke anggota |
| `id_role` | `INTEGER` | `NOT NULL`, `FK → M_Role(id_role)` `ON DELETE RESTRICT` | — | Role otorisasi akun |
| `password_hash` | `TEXT` | `NOT NULL` | — | Hash sandi standar PSDM 97-karakter (`<32-hex salt>:<64-hex key>` PBKDF2-SHA256 100k), plus kompatibilitas `pbkdf2$...`, legacy `salt:key`, dan legacy SHA-256 |
| `is_active` | `INTEGER` | `NOT NULL` | `1` | `1` = boleh login, `0` = diblokir/nonaktif |
| `last_login` | `INTEGER` | `NULL` | `NULL` | Timestamp epoch login terakhir |
| `created_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembuatan |
| `updated_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembaruan |

---

#### 10. `T_Sesi` (Model Prisma: `TSesi`)
Penyimpanan sesi login berbasis opaque token (`perisai_session_id` HTTP-only cookie).

| Kolom | Tipe | Constraint | Default | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `id_sesi` | `TEXT` | `PK` | — | UUID v4 sesi (`crypto.randomUUID()`) |
| `id_akun` | `INTEGER` | `NOT NULL`, `FK → M_Akun(id_akun)` `ON DELETE CASCADE` | — | Pemilik sesi |
| `token` | `TEXT` | `NOT NULL`, `UNIQUE` | — | Opaque token 32-byte hex (64 karakter) |
| `ip_address` | `TEXT` | `NULL` | `NULL` | IP klien saat login (`cf-connecting-ip` / `x-forwarded-for`) |
| `user_agent` | `TEXT` | `NULL` | `NULL` | User-Agent browser |
| `payload` | `TEXT` | `NULL` | `NULL` | Metadata sesi opsional |
| `expires_at` | `INTEGER` | `NOT NULL` | — | Waktu kedaluwarsa (default +7 hari = `604800` detik) |
| `created_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembuatan |

---

### Bagian 3: Transaksi Kepengurusan & Program Kerja

#### 11. `T_Kepengurusan` (Model Prisma: `TKepengurusan`)
Junction table 4-arah yang memetakan penugasan anggota pada periode, jabatan, dan departemen tertentu.

| Kolom | Tipe | Constraint | Default | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `id_kepengurusan` | `INTEGER` | `PK`, `AUTOINCREMENT` | — | ID unik penugasan |
| `id_periode` | `INTEGER` | `NOT NULL`, `FK → M_Periode(id_periode)` `ON DELETE CASCADE` | — | Periode kepengurusan |
| `id_perisai` | `TEXT` | `NOT NULL`, `FK → M_Anggota(id_perisai)` `ON DELETE CASCADE` | — | Anggota yang menjabat |
| `id_jabatan` | `INTEGER` | `NOT NULL`, `FK → M_Jabatan(id_jabatan)` `ON DELETE RESTRICT` | — | Jabatan yang diemban |
| `id_departemen` | `INTEGER` | `NULL`, `FK → M_Departemen(id_departemen)` `ON DELETE SET NULL` | `NULL` | Departemen (`NULL` untuk Pengurus Inti) |
| `tier` | `TEXT` | `NOT NULL` | `'staf'` | Klasifikasi struktur: `inti`, `kadep`, `staf` |
| `status` | `TEXT` | `NOT NULL` | `'aktif'` | Status jabatan: `aktif`, `selesai`, `cuti` |
| `urutan` | `INTEGER` | `NOT NULL` | `0` | Urutan tampil pada halaman struktur organisasi |
| `created_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembuatan |
| `updated_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembaruan |

- **Unique Composite Constraint**: `UNIQUE(id_periode, id_perisai, id_jabatan)`

---

#### 12. `T_Proker` (Model Prisma: `TProker`)
Program kerja departemen per periode. Sesuai ADR 009, galeri dokumentasi proker digabung pada kolom `foto_dokumentasi`.

| Kolom | Tipe | Constraint | Default | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `id_proker` | `INTEGER` | `PK`, `AUTOINCREMENT` | — | ID unik program kerja |
| `id_departemen` | `INTEGER` | `NOT NULL`, `FK → M_Departemen(id_departemen)` `ON DELETE CASCADE` | — | Departemen pelaksana |
| `id_periode` | `INTEGER` | `NOT NULL`, `FK → M_Periode(id_periode)` `ON DELETE CASCADE` | — | Periode pelaksanaan |
| `nama_proker` | `TEXT` | `NOT NULL` | — | Nama program kerja |
| `slug` | `TEXT` | `NOT NULL`, `UNIQUE` | — | Slug unik URL |
| `deskripsi` | `TEXT` | `NULL` | `NULL` | Deskripsi lengkap proker |
| `target_pelaksanaan` | `TEXT` | `NULL` | `NULL` | Jadwal / target waktu pelaksanaan |
| `indikator_keberhasilan` | `TEXT` | `NULL` | `NULL` | Indikator / ringkasan tujuan proker |
| `penanggung_jawab_id` | `TEXT` | `NULL`, `FK → M_Anggota(id_perisai)` `ON DELETE SET NULL` | `NULL` | PRN penanggung jawab |
| `foto_cover` | `TEXT` | `NULL` | `NULL` | URL poster/cover utama |
| `foto_dokumentasi` | `TEXT` | `NULL` | `NULL` | URL atau JSON Array multi-URL dokumentasi |
| `status` | `TEXT` | `NOT NULL` | `'rencana'` | Nilai: `rencana`, `berjalan`, `terlaksana`, `evaluasi` (publik menyembunyikan `draft`/`dibatalkan`/`cancelled`) |
| `urutan` | `INTEGER` | `NOT NULL` | `0` | Urutan tampilan showcase |
| `diperbarui_oleh` | `TEXT` | `NULL`, `FK → M_Anggota(id_perisai)` `ON DELETE SET NULL` | `NULL` | PRN editor terakhir |
| `created_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembuatan |
| `updated_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembaruan |

---

### Bagian 4: Konten Publik & Portofolio Prestasi

#### 13. `T_Berita` (Model Prisma: `TBerita`)
Artikel, berita kegiatan, karya riset, opini, dan pengumuman. Sesuai ADR 009, galeri foto artikel digabung di kolom `foto_dokumentasi`.

| Kolom | Tipe | Constraint | Default | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `id_berita` | `INTEGER` | `PK`, `AUTOINCREMENT` | — | ID unik berita |
| `id_departemen` | `INTEGER` | `NULL`, `FK → M_Departemen(id_departemen)` `ON DELETE SET NULL` | `NULL` | Departemen terkait |
| `judul` | `TEXT` | `NOT NULL` | — | Judul artikel |
| `slug` | `TEXT` | `NOT NULL`, `UNIQUE` | — | Slug URL (`/kabar/<slug>` & `/activity/<slug>`) |
| `kategori` | `TEXT` | `NOT NULL` | `'berita'` | Nilai: `berita`, `riset`, `opini`, `pengumuman` |
| `ringkasan` | `TEXT` | `NULL` | `NULL` | Excerpt / ringkasan kartu berita |
| `konten` | `TEXT` | `NOT NULL` | — | Konten artikel (disanitasi via `sanitize-html`) |
| `foto_cover` | `TEXT` | `NULL` | `NULL` | URL thumbnail utama |
| `foto_dokumentasi` | `TEXT` | `NULL` | `NULL` | JSON Array / multi-URL galeri dokumentasi |
| `penulis_id` | `TEXT` | `NULL`, `FK → M_Anggota(id_perisai)` `ON DELETE SET NULL` | `NULL` | PRN penulis |
| `status` | `TEXT` | `NOT NULL` | `'draft'` | Nilai: `draft`, `published`, `archived` (publik hanya membaca `published`) |
| `tanggal_publish` | `INTEGER` | `NULL` | `NULL` | Epoch detik tanggal publikasi |
| `is_featured` | `INTEGER` | `NOT NULL` | `0` | `1` = artikel unggulan (diprioritaskan di beranda) |
| `views` | `INTEGER` | `NOT NULL` | `0` | Penghitung tampilan |
| `diperbarui_oleh` | `TEXT` | `NULL`, `FK → M_Anggota(id_perisai)` `ON DELETE SET NULL` | `NULL` | PRN editor terakhir |
| `created_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembuatan |
| `updated_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembaruan |

---

#### 14. `T_Kompetisi` (Model Prisma: `TKompetisi`)
Direktori peluang lomba, beasiswa, seminar, dan hibah. Status buka/tutup (`is_open`) dihitung dinamis dari `deadline_pendaftaran >= now` (ADR 005).

| Kolom | Tipe | Constraint | Default | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `id_kompetisi` | `INTEGER` | `PK`, `AUTOINCREMENT` | — | ID unik peluang |
| `id_departemen` | `INTEGER` | `NULL`, `FK → M_Departemen(id_departemen)` `ON DELETE SET NULL` | `NULL` | Departemen pengunggah |
| `tipe` | `TEXT` | `NOT NULL` | `'lomba'` | Nilai: `lomba`, `beasiswa`, `seminar`, `hibah` |
| `nama_kompetisi` | `TEXT` | `NOT NULL` | — | Judul kompetisi/peluang |
| `slug` | `TEXT` | `NOT NULL`, `UNIQUE` | — | Slug URL (`/peluang/<slug>` & `/competition/<slug>`) |
| `kategori` | `TEXT` | `NOT NULL` | `'KTI'` | Contoh: `PKM`, `KTI`, `Inovasi`, `Desain`, `Debat`, `Bisnis` |
| `tingkat` | `TEXT` | `NOT NULL` | `'Nasional'` | Nilai: `Universitas`, `Regional`, `Nasional`, `Internasional` |
| `penyelenggara` | `TEXT` | `NOT NULL` | — | Nama instansi penyelenggara |
| `deskripsi` | `TEXT` | `NULL` | `NULL` | Deskripsi lengkap & persyaratan |
| `deadline_pendaftaran` | `INTEGER` | `NULL` | `NULL` | Batas pendaftaran (Unix epoch detik, WITA) |
| `tanggal_pelaksanaan` | `TEXT` | `NULL` | `NULL` | Keterangan tanggal pelaksanaan |
| `link_pendaftaran` | `TEXT` | `NULL` | `NULL` | Tautan pendaftaran eksternal |
| `link_panduan` | `TEXT` | `NULL` | `NULL` | Tautan guidebook / juknis |
| `link_poster` | `TEXT` | `NULL` | `NULL` | URL poster kompetisi |
| `status` | `TEXT` | `NOT NULL` | `'published'` | Nilai: `draft`, `published`, `archived` |
| `tanggal_publish` | `INTEGER` | `NULL` | `NULL` | Epoch detik publikasi |
| `views` | `INTEGER` | `NOT NULL` | `0` | Penghitung tampilan |
| `penulis_id` | `TEXT` | `NULL`, `FK → M_Anggota(id_perisai)` `ON DELETE SET NULL` | `NULL` | PRN pembuat |
| `diperbarui_oleh` | `TEXT` | `NULL`, `FK → M_Anggota(id_perisai)` `ON DELETE SET NULL` | `NULL` | PRN editor terakhir |
| `created_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembuatan |
| `updated_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembaruan |

---

#### 15. `T_Prestasi` (Model Prisma: `TPrestasi`)
Portofolio rekam jejak prestasi dan juara anggota (skema terpadu PSDM & Web).

| Kolom | Tipe | Constraint | Default | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `id_prestasi` | `INTEGER` | `PK`, `AUTOINCREMENT` | — | ID unik prestasi |
| `id_perisai` | `TEXT` | `NOT NULL`, `FK → M_Anggota(id_perisai)` `ON DELETE CASCADE` | — | Ketua tim / peraih utama |
| `nama_kompetisi` | `TEXT` | `NOT NULL` | — | Nama ajang kompetisi |
| `judul_karya` | `TEXT` | `NULL` | `NULL` | Judul karya ilmiah/inovasi |
| `kategori` | `TEXT` | `NULL` | `NULL` | Bidang kategori lomba |
| `tingkat` | `TEXT` | `NOT NULL` | `'Nasional'` | Tingkat kompetisi |
| `peringkat` | `TEXT` | `NOT NULL` | — | Capaian (mis. `Juara 1`, `Medali Emas`, `Best Paper`, `Finalis`) |
| `tahun` | `INTEGER` | `NOT NULL` | — | Tahun perolehan |
| `penyelenggara` | `TEXT` | `NULL` | `NULL` | Instansi penyelenggara |
| `foto_dokumentasi` | `TEXT` | `NULL` | `NULL` | URL dokumentasi penyerahan penghargaan |
| `link_sertifikat` | `TEXT` | `NULL` | `NULL` | URL berkas sertifikat |
| `created_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembuatan |
| `updated_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembaruan |

---

#### 16. `T_Prestasi_Anggota` (Model Prisma: `TPrestasiAnggota`)
Detail anggota tim pada suatu prestasi (normalisasi 1NF/2NF pemecahan atribut multivalue anggota tim).

| Kolom | Tipe | Constraint | Default | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `id_prestasi_anggota` | `INTEGER` | `PK`, `AUTOINCREMENT` | — | ID unik baris anggota tim |
| `id_prestasi` | `INTEGER` | `NOT NULL`, `FK → T_Prestasi(id_prestasi)` `ON DELETE CASCADE` | — | Referensi prestasi |
| `id_perisai` | `TEXT` | `NULL`, `FK → M_Anggota(id_perisai)` `ON DELETE SET NULL` | `NULL` | PRN anggota (boleh `NULL` jika rekan eksternal non-PERISAI) |
| `nama_anggota` | `TEXT` | `NOT NULL` | — | Nama lengkap anggota tim |
| `peran` | `TEXT` | `NOT NULL` | `'Anggota'` | Nilai: `Ketua Tim`, `Anggota` |
| `created_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembuatan |

---

### Bagian 5: Keuangan, Pesan, Pengaturan, Audit & Media

#### 17. `T_Keuangan` (Model Prisma: `TKeuangan`)
Pembukuan kas masuk dan kas keluar Bendahara Umum per periode (disiapkan dalam skema terpadu organisasi).

| Kolom | Tipe | Constraint | Default | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `id_transaksi` | `INTEGER` | `PK`, `AUTOINCREMENT` | — | ID unik transaksi |
| `id_periode` | `INTEGER` | `NOT NULL`, `FK → M_Periode(id_periode)` `ON DELETE CASCADE` | — | Periode anggaran |
| `jenis_transaksi` | `TEXT` | `NOT NULL` | — | Nilai: `pemasukan`, `pengeluaran` |
| `kategori` | `TEXT` | `NOT NULL` | `'Kas Bulanan'` | Pos kategori transaksi |
| `nominal` | `REAL` (Prisma: `Float`) | `NOT NULL` | `0` | Nominal dalam Rupiah |
| `keterangan` | `TEXT` | `NOT NULL` | — | Uraian transaksi |
| `tanggal_transaksi` | `TEXT` | `NOT NULL` | — | Tanggal transaksi (`YYYY-MM-DD`) |
| `bukti_nota` | `TEXT` | `NULL` | `NULL` | URL foto bukti/kwitansi |
| `dicatat_oleh` | `TEXT` | `NULL`, `FK → M_Anggota(id_perisai)` `ON DELETE SET NULL` | `NULL` | PRN pencatat |
| `created_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembuatan |
| `updated_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembaruan |

---

#### 18. `T_Pesan_Masuk` (Model Prisma: `TPesanMasuk`)
Kotak masuk pesan dari formulir kontak publik (`/kontak`).

| Kolom | Tipe | Constraint | Default | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `id_pesan` | `INTEGER` | `PK`, `AUTOINCREMENT` | — | ID unik pesan |
| `nama_pengirim` | `TEXT` | `NOT NULL` | — | Nama pengirim |
| `email` | `TEXT` | `NOT NULL` | — | Email pengirim |
| `no_wa` | `TEXT` | `NULL` | `NULL` | Nomor WhatsApp pengirim |
| `instansi` | `TEXT` | `NULL` | `NULL` | Asal kampus/instansi |
| `tujuan` | `TEXT` | `NOT NULL` | `'pertanyaan'` | Tujuan pesan (mis. `pertanyaan`, `kolaborasi`, `media_partner`) |
| `subjek` | `TEXT` | `NOT NULL` | — | Subjek pesan |
| `isi_pesan` | `TEXT` | `NOT NULL` | — | Isi pesan |
| `is_read` | `INTEGER` | `NOT NULL` | `0` | `0` = belum dibaca, `1` = sudah dibaca |
| `dibalas_pada` | `INTEGER` | `NULL` | `NULL` | Epoch detik saat ditandai dibalas |
| `dibalas_oleh` | `TEXT` | `NULL`, `FK → M_Anggota(id_perisai)` `ON DELETE SET NULL` | `NULL` | PRN pengurus yang membalas |
| `ip_address` | `TEXT` | `NULL` | `NULL` | IP pengirim untuk rate-limiting/audit |
| `created_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pesan diterima |

---

#### 19. `T_Pengaturan` (Model Prisma: `TPengaturan`)
Penyimpanan konfigurasi global website berbentuk *key-value*.

| Kolom | Tipe | Constraint | Default | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `kunci` | `TEXT` | `PK` | — | Nama kunci konfigurasi unik (lihat [Bagian 6](#6-kamus-kunci-konfigurasi-t_pengaturan)) |
| `nilai` | `TEXT` | `NULL` | `NULL` | Nilai konfigurasi (string atau teks multi-baris) |
| `tipe` | `TEXT` | `NOT NULL` | `'string'` | Tipe nilai (`string`, `number`, `json`, dll.) |
| `diperbarui_oleh` | `TEXT` | `NULL`, `FK → M_Anggota(id_perisai)` `ON DELETE SET NULL` | `NULL` | PRN pengubah terakhir |
| `updated_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu pembaruan terakhir |

---

#### 20. `T_Audit_Log` (Model Prisma: `TAuditLog`)
Jejak rekam aktivitas admin dan perubahan data pada CMS (`src/lib/audit.ts`).

| Kolom | Tipe | Constraint | Default | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `id_log` | `INTEGER` | `PK`, `AUTOINCREMENT` | — | ID unik log |
| `id_akun` | `INTEGER` | `NULL`, `FK → M_Akun(id_akun)` `ON DELETE SET NULL` | `NULL` | Akun pelaku aksi |
| `aksi` | `TEXT` | `NOT NULL` | — | Jenis aksi (mis. `CREATE`, `UPDATE`, `DELETE`, `LOGIN`, `LOGOUT`) |
| `entitas` | `TEXT` | `NOT NULL` | — | Nama entitas/resource (mis. `post`, `member`, `settings`, `role`, `user`) |
| `id_entitas` | `TEXT` | `NULL` | `NULL` | ID record yang dimodifikasi |
| `data_lama` | `TEXT` | `NULL` | `NULL` | Snapshot JSON sebelum perubahan (opsional) |
| `data_baru` | `TEXT` | `NULL` | `NULL` | JSON detail perubahan + metadata `_actor: { prn, name, role }` |
| `ip_address` | `TEXT` | `NULL` | `NULL` | IP klien |
| `user_agent` | `TEXT` | `NULL` | `NULL` | User-Agent klien |
| `created_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu kejadian |

---

#### 21. `T_Media` (Model Prisma: `TMedia`)
Indeks metadata berkas unggahan (gambar, poster, foto pengurus) yang fisiknya disimpan di **Cloudflare R2** atau disk lokal (`public/uploads`).

| Kolom | Tipe | Constraint | Default | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `id_media` | `TEXT` | `PK` | — | UUID berkas media |
| `nama_berkas` | `TEXT` | `NOT NULL` | — | Nama asli berkas saat diunggah |
| `kunci_penyimpanan` | `TEXT` | `NOT NULL`, `UNIQUE` | — | Storage object key di R2 / path lokal |
| `url` | `TEXT` | `NOT NULL` | — | URL publik / proxy `/api/media/file/...` |
| `tipe_mime` | `TEXT` | `NOT NULL` | — | MIME type (mis. `image/webp`, `image/jpeg`, `image/png`) |
| `ukuran_byte` | `INTEGER` | `NOT NULL` | — | Ukuran berkas dalam byte |
| `lebar` | `INTEGER` | `NULL` | `NULL` | Lebar gambar (px) |
| `tinggi` | `INTEGER` | `NULL` | `NULL` | Tinggi gambar (px) |
| `alt_text` | `TEXT` | `NULL` | `NULL` | Teks alternatif aksesibilitas / pencarian galeri |
| `diunggah_oleh` | `TEXT` | `NULL`, `FK → M_Anggota(id_perisai)` `ON DELETE SET NULL` | `NULL` | PRN pengunggah |
| `created_at` | `INTEGER` | `NOT NULL` | `(unixepoch())` | Waktu unggah |

---

## 5. Daftar Indeks & Optimasi Query

### A. Indeks pada `db/migrations/002_complete_perisai_schema.sql` (15 Indeks)
| Nama Indeks | Tabel | Kolom |
| :--- | :--- | :--- |
| `idx_m_anggota_jurusan` | `M_Anggota` | `(id_jurusan)` |
| `idx_m_anggota_gen` | `M_Anggota` | `(gen, angkatan)` |
| `idx_m_pembina_kategori` | `M_Pembina` | `(kategori, urutan)` |
| `idx_t_kepengurusan_periode` | `T_Kepengurusan` | `(id_periode, id_departemen, urutan)` |
| `idx_t_kepengurusan_tier` | `T_Kepengurusan` | `(tier, urutan)` |
| `idx_t_proker_periode` | `T_Proker` | `(id_periode, id_departemen)` |
| `idx_t_proker_slug` | `T_Proker` | `(slug)` |
| `idx_t_berita_status` | `T_Berita` | `(status, tanggal_publish)` |
| `idx_t_berita_slug` | `T_Berita` | `(slug)` |
| `idx_t_kompetisi_status` | `T_Kompetisi` | `(status, deadline_pendaftaran)` |
| `idx_t_kompetisi_slug` | `T_Kompetisi` | `(slug)` |
| `idx_t_prestasi_anggota` | `T_Prestasi` | `(id_perisai, tahun)` |
| `idx_t_prestasi_tim` | `T_Prestasi_Anggota` | `(id_prestasi, id_perisai)` |
| `idx_t_keuangan_periode` | `T_Keuangan` | `(id_periode, jenis_transaksi)` |
| `idx_t_pesan_masuk_read` | `T_Pesan_Masuk` | `(is_read, created_at)` |

### B. Indeks Komposit Tambahan di `prisma/schema.prisma` (19 Indeks)
Indeks berikut didefinisikan pada `prisma/schema.prisma` (commit optimasi `fbe9b42`) untuk mempercepat filter query publik, sesi, dashboard, dan audit log. Jika database Turso dibangun hanya dari `002_complete_perisai_schema.sql`, jalankan SQL aditif berikut di Turso agar indeks ini aktif:

```sql
CREATE INDEX IF NOT EXISTS M_Departemen_is_active_urutan_idx ON M_Departemen (is_active, urutan);
CREATE INDEX IF NOT EXISTS M_Periode_is_active_idx ON M_Periode (is_active);
CREATE INDEX IF NOT EXISTS M_Pembina_is_active_urutan_idx ON M_Pembina (is_active, urutan);
CREATE INDEX IF NOT EXISTS T_Sesi_id_akun_idx ON T_Sesi (id_akun);
CREATE INDEX IF NOT EXISTS T_Sesi_expires_at_idx ON T_Sesi (expires_at);
CREATE INDEX IF NOT EXISTS T_Kepengurusan_id_periode_status_urutan_idx ON T_Kepengurusan (id_periode, status, urutan);
CREATE INDEX IF NOT EXISTS T_Kepengurusan_id_perisai_status_idx ON T_Kepengurusan (id_perisai, status);
CREATE INDEX IF NOT EXISTS T_Kepengurusan_id_departemen_status_idx ON T_Kepengurusan (id_departemen, status);
CREATE INDEX IF NOT EXISTS T_Proker_status_urutan_idx ON T_Proker (status, urutan);
CREATE INDEX IF NOT EXISTS T_Proker_id_departemen_status_idx ON T_Proker (id_departemen, status);
CREATE INDEX IF NOT EXISTS T_Berita_status_is_featured_tanggal_publish_idx ON T_Berita (status, is_featured, tanggal_publish);
CREATE INDEX IF NOT EXISTS T_Berita_status_kategori_tanggal_publish_idx ON T_Berita (status, kategori, tanggal_publish);
CREATE INDEX IF NOT EXISTS T_Berita_created_at_idx ON T_Berita (created_at);
CREATE INDEX IF NOT EXISTS T_Kompetisi_status_deadline_pendaftaran_idx ON T_Kompetisi (status, deadline_pendaftaran);
CREATE INDEX IF NOT EXISTS T_Kompetisi_status_tipe_idx ON T_Kompetisi (status, tipe);
CREATE INDEX IF NOT EXISTS T_Pesan_Masuk_is_read_created_at_idx ON T_Pesan_Masuk (is_read, created_at);
CREATE INDEX IF NOT EXISTS T_Pesan_Masuk_created_at_idx ON T_Pesan_Masuk (created_at);
CREATE INDEX IF NOT EXISTS T_Audit_Log_created_at_idx ON T_Audit_Log (created_at);
CREATE INDEX IF NOT EXISTS T_Audit_Log_id_akun_created_at_idx ON T_Audit_Log (id_akun, created_at);
```

---

## 6. Kamus Kunci Konfigurasi (`T_Pengaturan`)

Semua kunci di bawah dibaca dari tabel `T_Pengaturan` melalui `getPublicSettings()` (`src/features/settings/queries.public.ts`) dan dikelola melalui `/admin/settings` (`SettingsForm.tsx`):

| Kategori | Kunci (`kunci`) | Dipakai Di | Keterangan / Format |
| :--- | :--- | :--- | :--- |
| **Video** | `video_profile_url` | Beranda (`/`) | URL YouTube (`youtu.be`, `watch?v=`, `embed`, atau iframe) |
| **Statistik** | `stat_alumni_count` | Beranda (`/`) | Teks angka alumni (mis. `300+`) |
| **Statistik** | `stat_pengurus_count` | Beranda (`/`) | Override jumlah pengurus aktif (jika kosong, hitung dinamis `M_Pembina + T_Kepengurusan`) |
| **Statistik** | `stat_active_period_label` | Beranda (`/`) | Label periode pada kartu statistik (mis. `Periode 2026/2027`) |
| **Statistik** | `stat_alumni_era_label` | Beranda (`/`) | Rentang tahun alumni (mis. `2014 – Sekarang`) |
| **Statistik** | `periode_aktif` | Beranda (`/`) | Fallback label periode jika `stat_active_period_label` belum diset |
| **Identitas** | `site_name` | Global | Nama organisasi (`UKM PERISAI UMI`) |
| **Identitas** | `site_tagline` | Global | Slogan utama organisasi |
| **Identitas** | `current_generasi` | Profil | Nomor generasi aktif (mis. `11`) |
| **Identitas** | `history_content` | `/tentang`, `/tentang/sejarah` | Paragraf sejarah pendirian |
| **Identitas** | `history_foundation` | `/tentang/sejarah` | Daftar poin fondasi awal (dipisahkan `\n` per baris) |
| **Identitas** | `vision_content` | `/tentang`, `/tentang/visi-misi` | Pernyataan visi organisasi |
| **Identitas** | `mission_content` | `/tentang/visi-misi` | Daftar butir misi (dipisahkan `\n` per baris) |
| **Identitas** | `goals_content` | `/tentang/visi-misi` | Daftar tujuan strategis (dipisahkan `\n` per baris) |
| **Kontak** | `contact_email` | `/kontak`, Footer | Email narahubung resmi |
| **Kontak** | `contact_phone` | `/kontak`, Beranda (Perisai Store) | Nomor WhatsApp / telepon sekretariat |
| **Kontak** | `address` | `/kontak`, Footer | Alamat sekretariat |
| **Kontak** | `instagram_url` | Footer / Kontak | URL akun Instagram resmi |
| **Store** | `store_url` | Beranda (`/`) | Tautan eksternal Perisai Store (opsional) |

---

## 7. Pemetaan Fitur Website ↔ Tabel Database

| Modul / Rute | Tabel yang Diakses | Metode Akses Utama |
| :--- | :--- | :--- |
| **Beranda (`/`)** | `T_Berita`, `T_Proker`, `M_Departemen`, `M_Periode`, `M_Pembina`, `T_Kepengurusan`, `T_Kompetisi`, `T_Pengaturan` | `batchRead()` (1 HTTP pipeline + `getPublicSettings()`, ISR `revalidate = 300`) |
| **Profil & Struktur (`/tentang/*`)** | `M_Pembina`, `T_Kepengurusan`, `M_Anggota`, `M_Jabatan`, `M_Departemen`, `M_Periode`, `T_Pengaturan`, `T_Proker` | `batchRead()` + `queryRead()` |
| **Berita & Karya (`/kabar`, `/activity`)** | `T_Berita`, `M_Departemen`, `M_Anggota` | `queryRead()` / `batchRead()` (publik) & Prisma (admin CRUD) |
| **Peluang & Lomba (`/peluang`, `/competition`)** | `T_Kompetisi`, `M_Departemen` | `queryRead()` / `batchRead()` (publik) & Prisma (admin CRUD) |
| **Kontak (`/kontak`, `/admin/inbox`)** | `T_Pesan_Masuk` | Prisma (insert/update/delete) & `batchRead()` (list admin) |
| **Dashboard Admin (`/admin`)** | `T_Berita`, `T_Proker`, `T_Kompetisi`, `M_Anggota`, `T_Pesan_Masuk`, `M_Departemen` | `batchRead()` (1 HTTP pipeline) |
| **Manajemen Pengurus (`/admin/members`)** | `M_Anggota`, `T_Kepengurusan`, `M_Jabatan`, `M_Departemen`, `M_Periode`, `M_Jurusan`, `M_Fakultas`, `M_Pembina` | `batchRead()` (list) & Prisma (CRUD) |
| **Manajemen Periode (`/admin/periods`)** | `M_Periode` | Prisma |
| **Manajemen Proker (`/admin/work-programs`)** | `T_Proker`, `M_Departemen`, `M_Periode`, `M_Anggota` | `batchRead()` & Prisma |
| **Manajemen Media (`/admin/gallery`, `/api/media`)** | `T_Media` | `batchRead()` & Prisma (`T_Media`) + R2/Local Storage |
| **Pengaturan (`/admin/settings`)** | `T_Pengaturan` | Prisma (`getAdminSettings` / upsert) & `queryRead()` |
| **Akun, Role & Auth (`/api/auth/*`, `/admin/users`, `/admin/roles`)** | `M_Akun`, `M_Anggota`, `M_Role`, `T_Sesi`, `T_Kepengurusan`, `M_Departemen`, `M_Jabatan` | `queryRead()` (1 JOIN sesi) & Prisma (CRUD akun/role/sesi) |
| **Audit Log (`/admin/audit-log`)** | `T_Audit_Log`, `M_Akun`, `M_Anggota`, `M_Role` | `queryRead()` + `prisma.tAuditLog.create()` |
| **Health Check (`/api/health`)** | Ping `SELECT 1, datetime('now')` | `prisma.$queryRaw` (di-cache 30 detik per isolate) |
| **Modul PSDM / Ekspansi Mendatang** | `T_Prestasi`, `T_Prestasi_Anggota`, `T_Keuangan` | Skema & relasi sudah tersedia penuh di Turso & Prisma |

---

## 8. Autentikasi, Sesi, RBAC & Audit Log

### Alur Validasi Sesi (`src/lib/auth.ts`)
1. Cookie HTTP-only `perisai_session_id` menyimpan opaque token 64 karakter hex (berlaku **7 hari**).
2. Di server, `getSession()` mengecek in-memory cache per isolate (TTL **30 detik**, batas maksimal **200 entri** untuk mencegah memory leak).
3. Jika cache miss, sistem menjalankan **1 single JOIN query** via `queryRead()` ke `T_Sesi` → `M_Akun` → `M_Role` → `M_Anggota` → `T_Kepengurusan` (status `'aktif'` terbaru) → `M_Departemen` & `M_Jabatan`.
4. Jika `expires_at <= now`, sesi otomatis dihapus dari `T_Sesi` dan mengembalikan `null`.

### Format Hashing Password (`src/lib/auth.ts`)
- **Format Utama (Standar PSDM 97-karakter, default saat buat akun/ganti password/re-hash)**:
  `<32-hex salt>:<64-hex key>` — menggunakan Web Crypto API PBKDF2-HMAC-SHA256 (**100.000 iterasi**, salt 16-byte, key 32-byte), kompatibel penuh antara CMS Website, sistem PSDM, Cloudflare Workers, dan Node.js 20+.
- **Format Backward Compatibility yang Tetap Didukung Saat Verifikasi**:
  1. Versioned Edge PBKDF2 (`pbkdf2$<iters>$<sha256|sha512>$<saltHex>:<keyHex>`).
  2. Legacy PBKDF2 / scrypt (`<saltHex>:<keyHex>` selain 97-karakter, mis. 161-karakter SHA-512 / scrypt 64-byte khusus Node.js).
  3. Legacy SHA-256 64-karakter hex (seed awal `perisai2026`) → otomatis di-rehash ke format 97-karakter PBKDF2-SHA256 saat login berhasil.

### Pemetaan Role & RBAC
- `SUPER_ADMIN` → Akses penuh seluruh modul & manajemen user/role.
- `ADMIN` (dipetakan dari `ADMIN`, `PENGURUS_INTI`, `PIMPINAN`, `KADEP`) → Pengelolaan konten, pengurus, dan isolasi departemen untuk Kadep.
- `EDITOR` → Kontribusi konten berita/kompetisi/proker sesuai izin.
- Seluruh pemeriksaan izin dilakukan terpusat melalui `can()` / `hasPermission()` di `src/lib/permissions.ts`, dengan dukungan override array JSON `M_Role.permissions`.

---

## 9. Integrasi Database Bersama PSDM & Schema Guard

Database organisasi berbagi lingkungan dengan sistem **PSDM** (ADR 007). Daftar tabel bawaan PSDM yang **terlindungi (read-only / dilarang diubah secara destruktif)** dicatat di `db/protected-schema.snapshot.json`:

| No | Tabel Terlindungi PSDM | Fungsi |
| :-: | :--- | :--- |
| 1 | `users` | Data pengguna sistem PSDM |
| 2 | `sessions` | Sesi login PSDM |
| 3 | `departments` | Master departemen PSDM |
| 4 | `fakultas` | Master fakultas PSDM |
| 5 | `program_studi` | Master program studi PSDM |
| 6 | `activities` | Daftar kegiatan PSDM |
| 7 | `attendances` | Presensi kegiatan PSDM |
| 8 | `permissions` | Pengajuan izin ketidakhadiran PSDM |
| 9 | `pj_departments` | Pemetaan penanggung jawab departemen PSDM |

### Aturan Wajib Migrasi
1. **Dilarang** menjalankan `prisma migrate dev`, `prisma migrate reset`, atau `prisma db push --force-reset`.
2. Seluruh migrasi ditulis sebagai berkas SQL manual aditif di `db/migrations/` (hanya `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, atau penambahan kolom aman).
3. Verifikasi setiap berkas SQL sebelum dieksekusi:
   ```bash
   node db/guard.mjs sql db/migrations/<nama_file>.sql
   ```
4. Verifikasi integritas database SQLite live:
   ```bash
   node db/guard.mjs live psdm-db.db
   ```

---

## 10. Temuan Konsistensi Skema & Catatan Penting

Berdasarkan audit menyeluruh terhadap repositori, beberapa hal penting berikut perlu diperhatikan oleh tim developer:

1. **Konsolidasi ADR 009 vs `db/README.md`**:
   - Skema aktif di `prisma/schema.prisma` dan `db/migrations/002_complete_perisai_schema.sql` adalah **21 tabel fisik** (tanpa `T_Galeri`, `T_Statistik`, `T_Berita_Foto`, `T_Proker_Dokumentasi`, dan tanpa SQL views).
   - `db/README.md` masih mencantumkan dokumentasi lama (25 tabel + 21 views). Gunakan dokumen ini (`docs/DATABASE_TURSO.md`) dan `prisma/schema.prisma` sebagai acuan terbaru.
2. **Peringatan pada `db/migrate-turso.mjs`**:
   - Skrip `db/migrate-turso.mjs` masih memiliki bagian seeding lama yang menyisipkan data ke tabel `web_department_profiles`, `web_site_settings`, `web_periods`, `web_statistics`, `web_extra_people`, dan `web_user_access` (skema sebelum konsolidasi `M_*`/`T_*`). **Jangan jalankan skrip tersebut secara langsung** pada database Turso baru tanpa memperbarui bagian seeding-nya terlebih dahulu.
3. **Sinkronisasi Indeks Komposit ke Turso**:
   - Pastikan 19 indeks komposit dari [Bagian 5B](#b-indeks-komposit-tambahan-di-prismaschemaprisma-19-indeks) sudah diterapkan di Turso agar query `T_Sesi`, `T_Berita`, `T_Kepengurusan`, `T_Kompetisi`, dan `T_Audit_Log` tetap berjalan tanpa full table scan.

---

## 11. Panduan Operasional Turso CLI, Backup & Diagnostik

### A. Pengujian Koneksi dari Proyek
Setelah mengisi `TURSO_DATABASE_URL` dan `TURSO_AUTH_TOKEN` di `.env`:
```bash
# Uji koneksi Turso LibSQL + Cloudflare R2
npm run test:connections

# Diagnostik lengkap 4 komponen (Turso, R2 CDN, R2 S3 API, Turnstile)
npm run check:infra

# Health check via HTTP saat server berjalan
curl http://localhost:3000/api/health
```

### B. Inspeksi Live Database via Turso CLI
```bash
# Login ke akun Turso
turso auth login

# Lihat daftar database dan region
turso db list
turso db show <nama-database>

# Buka SQL shell interaktif ke Turso
turso db shell <nama-database>
```

Query diagnostik cepat di dalam `turso db shell`:
```sql
-- 1. Daftar seluruh tabel fisik
SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name;

-- 2. Daftar seluruh indeks aktif
SELECT name, tbl_name FROM sqlite_master WHERE type='index' AND name NOT LIKE 'sqlite_%' ORDER BY tbl_name, name;

-- 3. Ringkasan jumlah baris tabel utama
SELECT 'M_Anggota' AS tabel, COUNT(*) AS total FROM M_Anggota
UNION ALL SELECT 'M_Akun', COUNT(*) FROM M_Akun
UNION ALL SELECT 'M_Departemen', COUNT(*) FROM M_Departemen
UNION ALL SELECT 'M_Periode', COUNT(*) FROM M_Periode
UNION ALL SELECT 'M_Pembina', COUNT(*) FROM M_Pembina
UNION ALL SELECT 'T_Kepengurusan', COUNT(*) FROM T_Kepengurusan
UNION ALL SELECT 'T_Proker', COUNT(*) FROM T_Proker
UNION ALL SELECT 'T_Berita', COUNT(*) FROM T_Berita
UNION ALL SELECT 'T_Kompetisi', COUNT(*) FROM T_Kompetisi
UNION ALL SELECT 'T_Media', COUNT(*) FROM T_Media
UNION ALL SELECT 'T_Pesan_Masuk', COUNT(*) FROM T_Pesan_Masuk
UNION ALL SELECT 'T_Pengaturan', COUNT(*) FROM T_Pengaturan
UNION ALL SELECT 'T_Sesi', COUNT(*) FROM T_Sesi
UNION ALL SELECT 'T_Audit_Log', COUNT(*) FROM T_Audit_Log;
```

### C. Backup (Dump) & Restore Turso
```bash
# Backup seluruh skema & data Turso ke file SQL
turso db shell <nama-database> .dump > backup-turso-$(date +%Y%m%d).sql

# Menerapkan migrasi DDL aditif ke Turso
turso db shell <nama-database> < db/migrations/002_complete_perisai_schema.sql

# Membuat database baru dari dump (Restore)
turso db create <nama-database-baru> --from-dump backup-turso-YYYYMMDD.sql
```
