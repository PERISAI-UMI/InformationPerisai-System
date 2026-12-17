# Dokumentasi Lengkap Panel Admin (CMS) & Daftar Inputan — UKM PERISAI UMI

Dokumen ini menjelaskan secara menyeluruh **seluruh fitur, hak akses (RBAC), aksi yang dapat dilakukan admin, serta detail setiap kolom input, tipe data, opsi pilihan, dan aturan validasi** pada Panel Admin (`/admin`) **InformationPerisai-System (UKM PERISAI UMI)**.

---

## Daftar Isi

1. [Peta Menu & Rute Panel Admin](#1-peta-menu--rute-panel-admin)
2. [Akses Masuk (Login & Logout)](#2-akses-masuk-login--logout)
3. [Matriks Hak Akses (RBAC) & Batas Departemen](#3-matriks-hak-akses-rbac--batas-departemen)
4. [Komponen Input Khusus (Rich Text Editor & Upload Media)](#4-komponen-input-khusus-rich-text-editor--upload-media)
5. [Detail Lengkap Setiap Modul Admin & Inputannya](#5-detail-lengkap-setiap-modul-admin--inputannya)
   - [5.1 Dasbor Pengurus (`/admin`)](#51-dasbor-pengurus-admin)
   - [5.2 Kelola Postingan Berita (`/admin/posts`)](#52-kelola-postingan-berita-adminposts)
   - [5.3 Kelola Peluang & Lomba (`/admin/opportunities`)](#53-kelola-peluang--lomba-adminopportunities)
   - [5.4 Kelola Program Kerja (`/admin/work-programs`)](#54-kelola-program-kerja-adminwork-programs)
   - [5.5 Kelola Departemen (`/admin/departments`)](#55-kelola-departemen-admindepartments)
   - [5.6 Kelola Anggota & Fungsionaris (`/admin/members`)](#56-kelola-anggota--fungsionaris-adminmembers)
   - [5.7 Kelola Periode Kepengurusan (`/admin/periods`)](#57-kelola-periode-kepengurusan-adminperiods)
   - [5.8 Galeri & Media Manager (`/admin/gallery`)](#58-galeri--media-manager-admingallery)
   - [5.9 Kotak Masuk / Inbox (`/admin/inbox`)](#59-kotak-masuk--inbox-admininbox)
   - [5.10 Pengaturan Situs (`/admin/settings`)](#510-pengaturan-situs-adminsettings)
   - [5.11 Manajemen Pengguna (`/admin/users`)](#511-manajemen-pengguna-adminusers)
   - [5.12 Manajemen Peran & Izin (`/admin/roles`)](#512-manajemen-peran--izin-adminroles)
   - [5.13 Catatan Jejak Audit (`/admin/audit-log`)](#513-catatan-jejak-audit-adminaudit-log)
6. [Proses Otomatis Saat Admin Menyimpan/Menghapus Data](#6-proses-otomatis-saat-admin-menyimpanmenghapus-data)

---

## 1. Peta Menu & Rute Panel Admin

| Modul | Rute Daftar | Rute Tambah | Rute Edit / Detail | Izin Minimal Masuk |
| :--- | :--- | :--- | :--- | :--- |
| **Login** | `/admin/login` | — | — | Publik (tanpa sesi) |
| **Dasbor** | `/admin` | — | — | Akun aktif login |
| **Berita & Artikel** | `/admin/posts` | `/admin/posts/new` | `/admin/posts/[id]` | `posts:read` |
| **Peluang & Lomba** | `/admin/opportunities` | `/admin/opportunities/new` | `/admin/opportunities/[id]` | `opportunities:read` |
| **Program Kerja** | `/admin/work-programs` | `/admin/work-programs/new` | `/admin/work-programs/[id]` | `programs:read` |
| **Departemen** | `/admin/departments` | `/admin/departments/new` | `/admin/departments/[id]` | `departments:read` |
| **Anggota & Pengurus** | `/admin/members` | `/admin/members/new` | `/admin/members/[id]` | `members:read` |
| **Periode** | `/admin/periods` | `/admin/periods/new` | `/admin/periods/[id]` | `departments:read` |
| **Galeri & Media** | `/admin/gallery` | *(Upload langsung di halaman daftar)* | `/admin/gallery/[id]` | `gallery:read` |
| **Kotak Masuk (Inbox)** | `/admin/inbox` | *(Masuk dari `/kontak` publik)* | `/admin/inbox/[id]` | `inbox:read` |
| **Pengaturan Situs** | `/admin/settings` | — | *(Form langsung di halaman)* | `settings:read` |
| **Manajemen Pengguna** | `/admin/users` | `/admin/users/new` | `/admin/users/[id]` | `users:read` |
| **Manajemen Role & Izin** | `/admin/roles` | `/admin/roles/new` | `/admin/roles/[id]` | `users:assign_role` |
| **Catatan Audit Log** | `/admin/audit-log` | — | — | `audit:read` |

---

## 2. Akses Masuk (Login & Logout)

### Halaman Login (`/admin/login`)
Endpoint backend: `POST /api/auth/login`

| Label Input | Tipe | Wajib | Validasi & Keterangan |
| :--- | :--- | :---: | :--- |
| **ID PRN atau Email** | `text` | Ya | Menerima ID PERISAI (dengan/tanpa spasi, contoh `PRN0238` / `PRN 0238`, otomatis dibersihkan & kapital) atau alamat email terdaftar di `M_Anggota`. |
| **Kata Sandi** | `password` (ada toggle lihat/sembunyi) | Ya | Diverifikasi terhadap `M_Akun.password_hash` (PBKDF2 / legacy scrypt / legacy SHA-256). |
| **Cloudflare Turnstile** | Widget Anti-Bot | Otomatis (jika dikonfigurasi) | Wajib terverifikasi di produksi; otomatis *bypass* di lokal jika `CLOUDFLARE_TURNSTILE_SECRET_KEY` kosong. |

- **Keamanan Login**: Rate limiting **maksimal 10 percobaan per menit per IP** (HTTP `429` jika terlampaui).
- **Masa Berlaku Sesi**: 7 hari melalui cookie HTTP-only `perisai_session_id` (disimpan di tabel `T_Sesi`).
- **Logout**: `GET` atau `POST /api/auth/logout` menghapus record sesi di database, membersihkan cache sesi, dan mengarahkan kembali ke `/admin/login`.

---

## 3. Matriks Hak Akses (RBAC) & Batas Departemen

Panel admin menerapkan **RBAC Granular** (`src/lib/permissions.ts` & `src/types/permissions.ts`) dengan **33 kunci izin** di **10 domain**. Izin dapat diatur dinamis per role di menu `/admin/roles`, atau otomatis dihitung dari jabatan/departemen berikut jika kolom `M_Role.permissions` kosong:

| Jabatan / Role Default | Hak Akses Default |
| :--- | :--- |
| **Super Admin (`SUPER_ADMIN`)** | Akses penuh mutlak ke seluruh 13 modul (termasuk Users, Roles, dan Audit Log). |
| **Ketua Umum (`ADMIN`)** | Semua modul **kecuali** Manajemen Akun/Role (`users:*`) dan Audit Log (`audit:read`). |
| **Sekretaris Umum (`ADMIN`)** | Kelola penuh Inbox, Anggota, Program Kerja; baca & edit Departemen; baca Berita, Peluang, Pengaturan; baca & unggah Galeri. |
| **Bendahara Umum (`ADMIN`)** | Hanya baca (*read-only*) Program Kerja, Departemen, Anggota, dan Galeri. |
| **Kadep Media (`ADMIN`)** | Kelola penuh Berita (termasuk publish & hapus) dan Galeri (unggah & hapus); kelola Proker departemen; baca Departemen & Anggota. |
| **Kadep Humas (`ADMIN`)** | Buat/edit/publish Berita; baca & tandai dibaca Inbox; kelola Proker departemen; unggah Galeri. |
| **Kadep Kompres (`ADMIN`)** | Kelola penuh Peluang & Lomba (buat, edit, hapus); kelola Proker departemen; unggah Galeri. |
| **Kadep PSDM (`ADMIN`)** | Tambah & edit Anggota/Pengurus; kelola Proker departemen; unggah Galeri. |
| **Kadep Penalaran / Ristek (`ADMIN`)** | Buat & edit Berita (tanpa publish/hapus); kelola Proker departemen; baca Peluang; unggah Galeri. |
| **Editor (`EDITOR`)** | Buat & edit Berita (tanpa publish/hapus), unggah Galeri, serta baca Peluang & Proker. |

> **Isolasi Departemen (*Department Boundary Check*)**: Untuk pengurus selain `SUPER_ADMIN` dan Pimpinan Inti (`Ketua Umum`, `Sekretaris Umum`, tier `inti`), aksi mutasi yang membawa konteks `departmentId` dibatasi hanya pada departemen milik pengurus tersebut.

---

## 4. Komponen Input Khusus (Rich Text Editor & Upload Media)

### A. Rich Text Editor (`src/components/editor/RichTextEditor.tsx`)
Digunakan pada kolom **Isi Konten** di form Berita (`/admin/posts`):
- **Toolbar Pemformatan Cepat**:
  - `H` — Sisipkan Sub-judul (`<h3>...</h3>`)
  - `P` — Sisipkan Paragraf (`<p>...</p>`)
  - `B` — Cetak Tebal (`<strong>...</strong>`)
  - `I` — Cetak Miring (`<em>...</em>`)
  - `Daftar` — Daftar poin (`<ul><li>...</li></ul>`)
  - `Tautan` — Sisipkan link (`<a href="https://">...</a>`)
  - `Kutipan` — Blok kutipan (`<blockquote>...</blockquote>`)
- **Mode Tab**:
  - **Tulis**: Area penulisan HTML/teks (`rows=10`, dapat di-resize vertikal).
  - **Pratinjau**: Menampilkan preview artikel yang sudah disanitasi melalui `sanitizeHtml()` (menghapus `<script>`, `<iframe>`, `onload`/`onerror`/`onclick`, dan `javascript:` URI).

### B. Media Picker & Uploader (`src/components/common/MediaPicker.tsx` & `/api/media`)
Digunakan pada form Berita, Peluang/Lomba, Program Kerja, Departemen, dan Anggota:
- **Dua Cara Pengisian**:
  1. **Tempel / ketik URL gambar langsung** (URL penuh `https://...` atau path lokal `/...`).
  2. **Unggah berkas dari komputer** langsung ke endpoint `POST /api/media`.
- **Aturan & Optimasi Otomatis**:
  - **Format yang Diizinkan**: `JPG/JPEG`, `PNG`, `WebP`, `GIF`, `AVIF`, dan `PDF` (validasi MIME + *magic bytes*).
  - **Format yang Ditolak**: `SVG` ditolak tegas untuk mencegah risiko *Stored XSS*.
  - **Kompresi Otomatis di Browser**: Gambar (selain GIF/SVG) dengan dimensi `> 1920px` atau ukuran `> 900 KB` otomatis di-resize (maks `1920px`) dan dikonversi ke **WebP** (kualitas `0.84`, fallback JPEG `0.86`) sebelum dikirim ke server.
  - **Batas Ukuran Maksimal**: **10 MB** setelah kompresi.
  - **Proteksi Submit**: Tombol simpan form otomatis dinonaktifkan selama unggahan berlangsung (`Menunggu Unggahan Foto...`).
  - **Penyimpanan**: Otomatis masuk ke `T_Media` dan disimpan di Cloudflare R2 (produksi) atau `public/uploads` (lokal), lalu dinormalisasi ke URL proxy same-origin `/api/media/file/...`.

---

## 5. Detail Lengkap Setiap Modul Admin & Inputannya

### 5.1 Dasbor Pengurus (`/admin`)
Halaman ringkasan *read-only* yang ditampilkan setelah login:
- **4 Kartu Statistik Real-time**: Total Postingan (`T_Berita`), Program Kerja (`T_Proker`), Peluang Lomba (`T_Kompetisi`), dan Pesan Masuk Belum Dibaca (`T_Pesan_Masuk`).
- **Daftar 5 Postingan Berita Terkini**: Tautan cepat ke halaman edit berita beserta badge status (`Terbit`, `Draf`, `Arsip`).
- **Daftar 5 Peluang Menjelang Tutup (*Closing Soon*)**: Menampilkan lomba/beasiswa yang tenggat waktunya paling dekat (`deadline >= sekarang`).
- **Badge Notifikasi Sidebar**: Menampilkan jumlah pesan belum dibaca secara langsung di menu Kotak Masuk.

---

### 5.2 Kelola Postingan Berita (`/admin/posts`)

**Aksi yang Bisa Dilakukan Admin**:
- Melihat daftar seluruh berita dengan pencarian judul/ringkasan (`?q=`) dan paginasi.
- Menambah berita baru (`/admin/posts/new`) — butuh izin `posts:create`.
- Mengedit berita, mengganti status (Draft/Published/Archived), atau menyematkan Berita Unggulan (`/admin/posts/[id]`) — butuh izin `posts:update`.
- Menghapus berita secara permanen dengan dialog konfirmasi — butuh izin `posts:delete`.

**Daftar Inputan Form Berita (`PostForm.tsx` & `postSchema`)**:

| Label Input | Nama Field | Tipe Input | Wajib | Validasi / Opsi / Keterangan |
| :--- | :--- | :--- | :---: | :--- |
| **Judul Berita / Postingan** | `title` | `text` | Ya | Min **3** karakter, maks **200** karakter. |
| **Kustom Slug (Opsional)** | `slug` | `text` | Tidak | Jika kosong, dibuat otomatis & unik dari judul (mis. `kegiatan-riset-umi-2026`). |
| **Ringkasan Singkat (Excerpt)** | `excerpt` | `textarea` (3 baris) | Tidak | Maks **300** karakter; tampil di kartu berita & cuplikan SEO. |
| **Isi Konten** | `content` | `RichTextEditor` | Ya | Min **10** karakter; mendukung HTML aman (H3, P, Bold, Italic, List, Link, Blockquote) + live preview. |
| **Kategori** | `category` | `select` | Ya | Min 2, maks 60 karakter. Pilihan bawaan: `Berita`, `Kegiatan`, `Riset` (*Riset & Karya Ilmiah*), `Prestasi`, `Opini` (*Opini & Artikel*), `Pengumuman`. Default: `Berita`. |
| **Status Postingan** | `status` | `select` | Ya | Pilihan: `PUBLISHED` (*Publikasikan*, default), `DRAFT` (*Konsep*, tersembunyi dari publik), `ARCHIVED` (*Arsipkan*). |
| **Tandai sebagai Berita Unggulan (★)** | `isFeatured` | `checkbox` | Tidak | Default `false`. Berita unggulan diprioritaskan paling atas pada marquee/daftar beranda. |
| **Gambar Utama (Cover)** | `coverImageUrl` | `MediaPicker` | Tidak | URL valid (`https://...`) atau path `/...`, bisa diunggah langsung. |

- **Perilaku Otomatis**:
  - Jika status dipilih `PUBLISHED`, `tanggal_publish` otomatis diisi waktu saat ini (jika sebelumnya belum terbit).
  - Perubahan langsung merevalidasi cache publik `/`, `/kabar`, `/kabar/<slug>`, dan alias `/activity`.

---

### 5.3 Kelola Peluang & Lomba (`/admin/opportunities`)

**Aksi yang Bisa Dilakukan Admin**:
- Melihat daftar seluruh peluang lomba, beasiswa, seminar, dan magang dengan pencarian & paginasi.
- Menambah peluang baru (`/admin/opportunities/new`) — butuh izin `opportunities:create`.
- Mengedit informasi lomba, memperpanjang/mengubah deadline, link, dan poster (`/admin/opportunities/[id]`) — butuh izin `opportunities:update`.
- Menghapus peluang secara permanen — butuh izin `opportunities:delete`.

**Daftar Inputan Form Peluang & Lomba (`OpportunityForm.tsx` & `opportunitySchema`)**:

| Label Input | Nama Field | Tipe Input | Wajib | Validasi / Opsi / Keterangan |
| :--- | :--- | :--- | :---: | :--- |
| **Judul Lomba / Peluang** | `title` | `text` | Ya | Min **3** karakter. |
| **Slug Kustom (Opsional)** | `slug` | `text` | Tidak | Jika kosong, dibuat otomatis & unik dari judul. |
| **Penyelenggara** | `organizer` | `text` | Ya | Min **2** karakter (mis. Kemendikbudristek, BEM UMI, dll.). |
| **Kategori** | `category` | `select` | Ya | Pilihan: `LOMBA` (*Lomba / Kompetisi*, default), `BEASISWA` (*Beasiswa*), `SEMINAR` (*Seminar & Workshop*), `MAGANG` (*Magang / Riset*). |
| **Batas Pendaftaran (Deadline)** | `deadlineAt` | `date` (`YYYY-MM-DD`) | Ya | Dikonversi ke timestamp epoch WITA. Status **Buka / Tutup** di halaman publik dihitung otomatis dari tanggal ini (ADR 005). |
| **Tautan Pendaftaran (URL)** | `linkUrl` | `text` (URL) | Tidak | Harus format URL valid (`https://...`) jika diisi. Mengarah ke form pendaftaran eksternal. |
| **Deskripsi & Gambaran Acara** | `description` | `textarea` (4 baris) | Ya | Min **10** karakter. |
| **Tautan Panduan / Guidebook** | `guideUrl` | `text` (URL) | Tidak | Harus format URL valid (`https://...`) jika diisi (mis. Google Drive juknis). |
| **Poster / Banner Peluang** | `coverImageUrl` | `MediaPicker` | Tidak | Upload poster atau tempel URL gambar. |

- **Perilaku Otomatis**:
  - Data baru langsung berstatus `published` dan tersinkron ke `/`, `/peluang`, `/peluang/<slug>`, dan alias `/competition`.
  - Ketika `deadlineAt` sudah melewati waktu sekarang (WITA), badge di portal publik otomatis berubah menjadi **Ditutup** tanpa perlu edit manual.

---

### 5.4 Kelola Program Kerja (`/admin/work-programs`)

**Aksi yang Bisa Dilakukan Admin**:
- Melihat daftar seluruh program kerja tiap departemen dengan pencarian & paginasi.
- Menambah proker baru (`/admin/work-programs/new`) — butuh izin `programs:create`.
- Mengedit rincian, status pelaksanaan, dan dokumentasi proker (`/admin/work-programs/[id]`) — butuh izin `programs:update`.
- Menghapus proker — butuh izin `programs:delete`.

**Daftar Inputan Form Program Kerja (`WorkProgramForm.tsx` & `workProgramSchema`)**:

| Label Input | Nama Field | Tipe Input | Wajib | Validasi / Opsi / Keterangan |
| :--- | :--- | :--- | :---: | :--- |
| **Nama Program Kerja** | `name` | `text` | Ya | Min **3** karakter. |
| **Slug Kustom (Opsional)** | `slug` | `text` | Tidak | Dibuat otomatis dari nama proker jika kosong. |
| **Departemen Pelaksana** | `departmentId` | `select` | Ya | Pilihan diambil dari `M_Departemen`. |
| **Periode Kepengurusan** | `periodId` | `select` | Ya | Pilihan diambil dari `M_Periode`. |
| **Status Pelaksanaan** | `status` | `select` | Ya | Pilihan: `PLANNED` (*Direncanakan*, default), `ONGOING` (*Sedang Berjalan*), `COMPLETED` (*Selesai*), `CANCELLED` (*Dibatalkan*, disembunyikan di beranda publik). |
| **Target Pelaksanaan** | `targetDate` | `text` | Tidak | Teks bebas jadwal (contoh: `November 2026`). |
| **Deskripsi Program Kerja** | `description` | `textarea` (4 baris) | Ya | Min **10** karakter. |
| **Tujuan & Indikator Keberhasilan** | `objectives` | `textarea` (3 baris) | Tidak | Ringkasan target capaian proker (juga tampil sebagai ringkasan kartu di publik). |
| **Foto / Banner Dokumentasi Proker** | `coverImageUrl` | `MediaPicker` | Tidak | Upload foto/banner dokumentasi kegiatan. |

---

### 5.5 Kelola Departemen (`/admin/departments`)

**Aksi yang Bisa Dilakukan Admin**:
- Melihat daftar departemen beserta urutan tampilannya.
- Menambah departemen baru (`/admin/departments/new`) — butuh izin `departments:manage`.
- Mengedit profil, visi, misi, urutan, dan foto grup departemen (`/admin/departments/[id]`) — butuh izin `departments:update`.
- Menghapus departemen — butuh izin `departments:manage`.

**Daftar Inputan Form Departemen (`DepartmentForm.tsx` & `departmentSchema`)**:

| Label Input | Nama Field | Tipe Input | Wajib | Validasi / Opsi / Keterangan |
| :--- | :--- | :--- | :---: | :--- |
| **Nama Departemen** | `name` | `text` | Ya | Min **2** karakter (contoh: `Riset dan Teknologi`). |
| **Kode Singkatan** | `code` | `text` | Tidak | Maks **20** karakter (contoh: `RISTEK`, `HUMAS`). |
| **Slug Kustom (Opsional)** | `slug` | `text` | Tidak | Dibuat otomatis jika kosong. |
| **Urutan Tampilan (Order Index)** | `orderIndex` | `number` | Tidak | Bilangan bulat, default `0` (urutan dari kecil ke besar). |
| **Deskripsi Departemen** | `description` | `textarea` (4 baris) | Tidak | Tupoksi dan fokus bidang departemen. |
| **Visi Departemen (Opsional)** | `vision` | `textarea` (2 baris) | Tidak | Tampil di halaman `/tentang/sumber-daya`. |
| **Misi Departemen (Opsional)** | `mission` | `textarea` (3 baris) | Tidak | Pisahkan tiap poin misi dengan **baris baru** (`Enter`). |
| **Foto Grup / Banner Departemen** | `logoUrl` | `MediaPicker` | Tidak | Foto bersama/banner departemen. |

---

### 5.6 Kelola Anggota & Fungsionaris (`/admin/members`)

**Aksi yang Bisa Dilakukan Admin**:
- Melihat direktori pengurus aktif/arsip dengan pencarian & paginasi.
- Menambahkan fungsionaris baru ke suatu periode (`/admin/members/new`) — butuh izin `members:create`.
- Memperbarui biodata, jabatan, urutan hierarki, status aktif, dan foto resmi (`/admin/members/[id]`) — butuh izin `members:update`.
- Menghapus entri kepengurusan — butuh izin `members:delete`.

**Daftar Inputan Form Anggota (`MemberForm.tsx` & `memberSchema`)**:

| Label Input | Nama Field | Tipe Input | Wajib | Validasi / Opsi / Keterangan |
| :--- | :--- | :--- | :---: | :--- |
| **Nama Lengkap** | `name` | `text` | Ya | Min **2** karakter. |
| **NIM (Nomor Induk Mahasiswa)** | `nim` | `text` | Tidak | NIM mahasiswa UMI. |
| **Fakultas** | `faculty` | `text` | Tidak | Contoh: `Ilmu Komputer`, `Kedokteran`. |
| **Program Studi (Jurusan)** | `major` | `text` | Tidak | Contoh: `Teknik Informatika`. |
| **Periode Kepengurusan** | `periodId` | `select` | Ya | Pilihan dari `M_Periode`. |
| **Departemen (Opsional)** | `departmentId` | `select` | Tidak | Kosongkan (`-- Tanpa Departemen (Pengurus Inti) --`) untuk Ketua Umum, Sekum, Bendum; atau pilih departemen. |
| **Jabatan / Amanah** | `roleOrTitle` | `text` | Ya | Min **2** karakter (contoh: `Ketua Umum`, `Kepala Departemen`, `Staf Ahli`). |
| **Urutan Hierarki (Order Index)** | `orderIndex` | `number` | Tidak | Bilangan bulat, default `0`. Menentukan urutan kartu di halaman Struktur Organisasi. |
| **Status Pengurus Aktif** | `isActive` | `checkbox` | Tidak | Default `true` (aktif). |
| **Foto Profil Resmi Pengurus** | `avatarUrl` | `MediaPicker` | Tidak | Upload foto formal pengurus. |

---

### 5.7 Kelola Periode Kepengurusan (`/admin/periods`)

**Aksi yang Bisa Dilakukan Admin**:
- Melihat seluruh riwayat periode kepengurusan & mana yang sedang aktif.
- Menambah periode baru (`/admin/periods/new`) — butuh izin `departments:manage`.
- Mengedit periode & mengaktifkan periode baru saat serah-terima kepengurusan (`/admin/periods/[id]`).
- Menghapus periode arsip.

**Daftar Inputan Form Periode (`PeriodForm.tsx` & `periodSchema`)**:

| Label Input | Nama Field | Tipe Input | Wajib | Validasi / Opsi / Keterangan |
| :--- | :--- | :--- | :---: | :--- |
| **Nama Periode Kepengurusan** | `name` | `text` | Ya | Min **4** karakter (contoh: `Periode 2026/2027`). |
| **Tanggal Mulai Periode** | `startDate` | `date` | Ya | Tanggal awal masa bakti. |
| **Tanggal Selesai (Opsional)** | `endDate` | `date` | Tidak | Tanggal akhir masa bakti. |
| **Jadikan Sebagai Periode Aktif** | `isActive` | `checkbox` | Tidak | Default `false`. Jika dicentang, **otomatis menonaktifkan periode aktif lainnya** sehingga struktur organisasi publik berpindah ke periode ini. |
| **Visi Kepengurusan** | `vision` | `textarea` (3 baris) | Tidak | Visi kabinet pada periode tersebut. |
| **Misi Kepengurusan** | `mission` | `textarea` (3 baris) | Tidak | Misi strategis pada periode tersebut. |

---

### 5.8 Galeri & Media Manager (`/admin/gallery`)

**Aksi yang Bisa Dilakukan Admin**:
- **Unggah Banyak Berkas Sekaligus (*Multi-file Upload*)** langsung di bagian atas halaman (`GalleryUploader.tsx`) dengan progres per berkas (`accept="image/*"`, masuk ke `POST /api/media` & `T_Media`) — butuh izin `gallery:upload`.
- **Cari Media**: Pencarian berdasarkan nama asli berkas atau `alt_text` + paginasi (10 item/halaman).
- **Lihat Detail & Salin URL Publik** (`/admin/gallery/[id]`): Menampilkan pratinjau penuh, nama berkas, ukuran (KB), MIME type, waktu unggah (WITA), serta kotak URL publik siap salin (`select-all`).
- **Hapus Media**: Menghapus record di `T_Media` sekaligus berkas fisiknya di storage (R2 / disk lokal) — butuh izin `gallery:delete`.

---

### 5.9 Kotak Masuk / Inbox (`/admin/inbox`)

**Aksi yang Bisa Dilakukan Admin**:
- Melihat daftar pesan dari formulir kontak publik (`/kontak`) dengan indikator jumlah pesan belum dibaca, pencarian (nama pengirim, email, subjek), dan paginasi.
- **Membaca Detail Pesan** (`/admin/inbox/[id]`): Menampilkan subjek, nama, email, waktu diterima, dan isi pesan lengkap.
- **Tandai Sudah Dibaca** (`markAsReadAction`) — butuh izin `inbox:mark_read`.
- **Balas Lewat Email**: Tombol cepat `mailto:<email>?subject=Re: <subjek>`.
- **Hapus Pesan** (`deleteMessageAction`) — butuh izin `inbox:delete`.

> **Referensi Input Form Kontak Publik (`/kontak`, `contactSchema`)** yang mengisi Inbox:
> `name` (min 2 karakter), `email` (email valid), `phone` (opsional), `purpose` (opsional, default `pertanyaan`), `subject` (min 3 karakter), `message` (min 10 karakter), + rate limit **3 pesan per 15 menit per email** + verifikasi Cloudflare Turnstile.

---

### 5.10 Pengaturan Situs (`/admin/settings`)

**Aksi yang Bisa Dilakukan Admin**:
- Melihat seluruh konfigurasi website terkelompok dalam 4–5 seksi (`settings:read`).
- Mengubah seluruh variabel sekaligus dalam 1 klik tombol **Simpan Semua Pengaturan** (`settings:update`), langsung memperbarui tampilan halaman publik secara instan.

**Daftar Inputan Pengaturan (`SettingsForm.tsx` → tabel `T_Pengaturan`)**:

| Seksi | Kunci (`key`) | Label & Tipe Input | Keterangan |
| :--- | :--- | :--- | :--- |
| **1. Video Profil Resmi** | `video_profile_url` | URL Video Profil Resmi YouTube (`text`) | Mendukung link `youtu.be`, `watch?v=`, `embed`, atau kode iframe; dilengkapi **Live Preview pemutar YouTube** & deteksi ID video otomatis. |
| **2. Statistik Beranda** | `stat_alumni_count` | Jumlah Alumni & Inovator (`text`) | Contoh: `300+`. |
| | `stat_pengurus_count` | Jumlah Pengurus Aktif (`text`) | Contoh: `42` (override angka kartu statistik beranda). |
| | `stat_active_period_label` | Label Periode Aktif (`text`) | Contoh: `Periode 2026/2027`. |
| | `stat_alumni_era_label` | Label Rentang Tahun Alumni (`text`) | Contoh: `2014 – Sekarang`. |
| **3. Identitas & Profil** | `site_name` | Nama Situs / Organisasi (`text`) | Contoh: `UKM PERISAI UMI`. |
| | `site_tagline` | Tagline / Slogan Resmi (`text`) | Slogan utama organisasi. |
| | `current_generasi` | Generasi Kepengurusan Aktif (`text`) | Contoh: `11`. |
| | `history_content` | Ringkasan Sejarah Singkat (`textarea`, 4 baris) | Tampil di `/tentang` dan `/tentang/sejarah`. |
| | `history_foundation` | Poin Fondasi Awal Berdiri (`textarea`, 4 baris) | 1 poin per baris (`Enter`). |
| | `vision_content` | Visi UKM PERISAI UMI (`textarea`, 4 baris) | Tampil di `/tentang` dan `/tentang/visi-misi`. |
| | `mission_content` | Misi UKM PERISAI UMI (`textarea`, 6 baris) | 1 butir misi per baris (`Enter`). |
| | `goals_content` | Tujuan Organisasi (`textarea`, 6 baris) | 1 sasaran per baris (`Enter`). |
| **4. Kontak & Sosmed** | `contact_email` | Email Narahubung Resmi (`text`) | Contoh: `ukmperisai@umi.ac.id`. |
| | `contact_phone` | Nomor WhatsApp / Telepon (`text`) | Contoh: `+62 812-4489-9985`. |
| | `address` | Alamat Sekretariat (`text`) | Lokasi fisik sekretariat di kampus UMI. |
| | `instagram_url` | Akun Instagram Resmi (`text`) | Tautan profil Instagram. |
| **5. Lainnya (Kustom)** | *(kunci tambahan di DB, mis. `store_url`)* | Input dinamis (`text`) | Kunci ekstra yang ada di `T_Pengaturan` otomatis muncul di seksi ini. |

---

### 5.11 Manajemen Pengguna (`/admin/users`)

**Aksi yang Bisa Dilakukan Admin** *(Khusus `SUPER_ADMIN` / izin `users:*`)*:
- Melihat daftar seluruh akun CMS beserta role dan status aktifnya (`users:read`).
- Membuat akun pengurus baru (`/admin/users/new`) — butuh izin `users:create`.
- Mengedit nama, email, kata sandi (reset password), role, dan mengaktifkan/menonaktifkan akun (`/admin/users/[id]`) — butuh izin `users:update`.

**Daftar Inputan Form Pengguna (`UserForm.tsx` & `userSchema`)**:

| Label Input | Nama Field | Tipe Input | Wajib | Validasi / Opsi / Keterangan |
| :--- | :--- | :--- | :---: | :--- |
| **Nama Lengkap** | `name` | `text` | Ya | Min **2**, maks **150** karakter. |
| **Alamat Email** | `email` | `email` | Ya | Harus format email valid dan unik. |
| **Kata Sandi** | `password` | `password` | Ya saat buat / Opsional saat edit | Min **6** karakter jika diisi. Saat edit, kosongkan jika tidak ingin mengganti password. Di-hash dengan PBKDF2-SHA256 standar PSDM (97 karakter). |
| **Tingkat Hak Akses** | `role` | `select` | Ya | Pilihan dinamis dari tabel `M_Role` (default bawaan: `SUPER_ADMIN`, `ADMIN`, `EDITOR`). |
| **Akun Aktif** | `isActive` | `checkbox` | Tidak | Default `true`. Jika dinonaktifkan, sesi pengguna ditolak saat validasi dan tidak bisa login. |

---

### 5.12 Manajemen Peran & Izin (`/admin/roles`)

**Aksi yang Bisa Dilakukan Admin** *(Butuh izin `users:assign_role`)*:
- Melihat seluruh role (role sistem maupun role kustom), jumlah izin, dan daftar akun yang memegang role tersebut.
- Membuat role kustom baru (`/admin/roles/new`) dan mengatur matriks izin granularnya.
- Mengedit izin dan memindahkan/menugaskan pengurus ke suatu role secara massal (`/admin/roles/[id]`).
- Menghapus role kustom (role bawaan sistem dengan `isSystem = true` dilindungi dari perubahan kode nama & penghapusan).

**Daftar Inputan Form Role (`RoleForm.tsx` & `roleSchema`)**:

| Seksi / Label Input | Nama Field | Tipe Input | Wajib | Validasi / Keterangan |
| :--- | :--- | :--- | :---: | :--- |
| **Kode Nama Peran (ID Peran)** | `name` | `text` (auto uppercase) | Ya | Min **3**, maks **50** karakter, regex `/^[A-Za-z0-9_ -]+$/` (contoh: `STAF_HUMAS`). **Terkunci (`disabled`)** pada role sistem. |
| **Label Tampilan** | `label` | `text` | Ya | Min **3**, maks **100** karakter (contoh: `Staf Publikasi & Media Humas`). |
| **Deskripsi Tugas & Wewenang** | `description` | `textarea` (2 baris) | Tidak | Maks **250** karakter. |
| **Matriks Hak Akses Granular** | `permissions` | Multi-checkbox (10 domain, 33 kunci) | Ya (min 1) | Tersedia tombol pintas **Pilih Semua / Reset** global serta **Pilih Semua / Kosongkan** per domain (`posts`, `opportunities`, `programs`, `members`, `departments`, `inbox`, `gallery`, `settings`, `users`, `audit`). |
| **Alokasi Pengurus (*User Assignment*)** | `assignedUserIds` | Multi-select kartu pengguna + kotak cari | Tidak | Cari pengurus berdasarkan nama, email, atau PRN; klik kartu untuk langsung menugaskan akun ke peran ini (menampilkan role akun saat ini). |

---

### 5.13 Catatan Jejak Audit (`/admin/audit-log`)

Halaman forensik *read-only* khusus `SUPER_ADMIN` (`audit:read`):
- **Pencarian**: Cari berdasarkan **nama pengurus**, **PRN**, **role**, **kode aksi** (contoh: `CREATE_POST`, `UPDATE_POST`, `DELETE_POST`, `CREATE_OPPORTUNITY`, `DELETE_INBOX_MESSAGE`), atau **nama modul**.
- **Informasi yang Ditampilkan**: Waktu kejadian, aktor (Nama, PRN, Role), aksi, modul/entitas, ID entitas, detail perubahan JSON, serta IP address.
- **Paginasi**: 10 baris aktivitas audit per halaman (diurutkan dari terbaru).

---

## 6. Proses Otomatis Saat Admin Menyimpan/Menghapus Data

Setiap kali admin melakukan operasi tulis (`create`, `update`, `delete`) di salah satu modul di atas, backend Server Actions secara otomatis menjalankan 5 langkah pengamanan & sinkronisasi:

1. **Verifikasi Sesi & RBAC Server-Side**: Memastikan cookie sesi valid di `T_Sesi`, akun aktif, dan memiliki izin `hasPermission()` yang sesuai (tidak mengandalkan penyembunyian tombol UI).
2. **Validasi Skema Zod**: Memvalidasi seluruh payload di server sebelum menyentuh database dan mengembalikan error per-field jika tidak valid.
3. **Mutasi Database & Audit Log**: Menyimpan data ke Turso/SQLite lalu otomatis mencatat riwayat aksi beserta identitas aktor (`PRN`, nama, role) ke tabel `T_Audit_Log`.
4. **Invalidasi Cache Sesi (Khusus Role/User)**: Memanggil `clearSessionMemoryCache()` saat role/izin/status akun berubah agar perubahan hak akses langsung berlaku.
5. **Revalidasi Cache Publik Instan (ISR)**: Memanggil `revalidatePublicPaths()` untuk menyegarkan halaman publik terkait (dan alias rewrite seperti `/about`, `/activity`, `/competition`) sehingga konten baru langsung tampil tanpa menunggu 5 menit.
