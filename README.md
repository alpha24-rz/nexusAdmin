# NexusAdmin — Dashboard Analitik SaaS & Tata Kelola Akses Zero-Trust (RBAC)

**NexusAdmin** adalah konsol operasional internal (*SaaS control plane*) berbasis **Next.js App Router**, **TypeScript**, **Tailwind CSS v4**, **PostgreSQL**, dan **Drizzle ORM** yang menggabungkan **analitik pendapatan berulang (Revenue Intelligence)** dengan **kontrol akses berbasis peran di sisi server (Zero-Trust RBAC)** dan **jejak audit permanen (Immutable Audit Trail)** dalam satu aplikasi.

---

## 1. Tujuan Produk

Banyak perusahaan SaaS B2B maupun tim pengembang menghadapi celah yang sama saat mengelola operasional harian:

- **Dashboard BI / analitik terpisah** biasanya kuat di visualisasi grafik, tetapi tidak memiliki tata kelola hak akses operasional maupun catatan audit atas siapa yang melihat atau mengekspor data pendapatan sensitif.
- **Template admin CRUD generik** umumnya hanya berisi tabel pengguna dan form dasar, tetapi tidak menyediakan intelijen metrik SaaS (pergerakan MRR/ARR, retensi cohort, ekonomi unit, proyeksi ARR, maupun triase akun berisiko *churn*) serta sering hanya menyembunyikan tombol di frontend tanpa proteksi nyata di API.

**NexusAdmin dibangun untuk menyatukan keduanya dalam satu fondasi:**

1. **Membantu pengambilan keputusan pendapatan yang cepat** — pimpinan, tim RevOps, dan analis dapat memantau tren MRR/ARR, dekomposisi ekspansi vs *churn*, kesehatan akun *enterprise*, hingga simulasi skenario ARR 12 bulan dari satu layar.
2. **Menegakkan prinsip *least privilege* di sisi server** — setiap halaman dan endpoint API diverifikasi terhadap matriks **4 peran × 16 hak akses** yang tersimpan di PostgreSQL. Perubahan izin oleh Super Admin langsung berlaku secara *real-time*, dan setiap percobaan akses ilegal otomatis diblokir (`HTTP 403 Forbidden`) serta tercatat di log audit.
3. **Menjadi referensi & *starter kit* full-stack siap jalan** — dapat dijalankan lokal tanpa setup Docker berkat **embedded PostgreSQL (PGlite)**, namun siap ditingkatkan langsung ke PostgreSQL produksi cukup dengan mengisi `DATABASE_URL`.

---

## 2. Produk Ini Dibuat Untuk Siapa?

NexusAdmin dirancang untuk dua kelompok pengguna utama: **tim internal perusahaan SaaS B2B** sebagai pengguna aplikasinya, serta **developer, founder, dan agency** yang ingin menggunakan atau mengembangkan *source code*-nya.

### A. Pengguna Bisnis / Tim Internal SaaS B2B (4 Peran Bawaan)

| Peran | Profil Pengguna | Tujuan & Tugas Utama di NexusAdmin | Cakupan Akses Bawaan |
| --- | --- | --- | --- |
| **Super Admin** | VP Platform, Head of Security, CTO | Mengelola kebijakan RBAC secara langsung, paket langganan & billing, postur keamanan, ekspor audit kepatuhan, serta menguji batasan akses peran lain lewat fitur **View As**. | **16 / 16** izin *(terkunci agar mencegah lockout)* |
| **Org Admin** | Head of RevOps, Operations Lead, Engineering Lead | Mengundang & mengelola anggota tim *(tanpa hak membuat/mengubah Super Admin)*, mengoperasikan *feature flag* & API key, serta memantau billing, matriks role, dan log audit. | **12 / 16** izin *(billing, role, & audit bersifat baca-saja)* |
| **Growth Analyst** | Data Analyst, Tim FP&A, Product Analytics | Menganalisis pergerakan MRR, heatmap retensi cohort, atribusi CAC/ROI per kanal akuisisi, menjalankan simulator proyeksi ARR 12 bulan, dan mengekspor laporan CSV. | **5 / 16** izin *(analitik, ekspor, forecast, direktori user)* |
| **Executive Viewer** | CEO, Manajemen Puncak, Board / Investor | Memantau KPI eksekutif (MRR, ARR, NRR, *churn*, akun berisiko) secara *read-only* tanpa eksposur ke pengaturan sensitif atau kontrol administratif. | **2 / 16** izin *(baca-saja analitik & pendapatan)* |

### B. Developer, Startup Founder, & Agency (Pengguna Source Code)

- **Startup SaaS B2B tahap awal hingga *growth*** yang membutuhkan pondasi *internal admin dashboard* untuk memantau metrik langganan sekaligus mengatur akses lintas divisi.
- **Full-Stack Developer & Tech Lead** yang mencari contoh implementasi arsitektur nyata: Next.js App Router + Drizzle ORM + PostgreSQL + RBAC terverifikasi server + transaksi ACID + pengujian integrasi Vitest.
- **Software House & Freelancer** yang membutuhkan kerangka *enterprise dashboard* dengan sistem desain rapi (*matte mineral design system*, kontras WCAG AA, Light/Dark Mode, `⌘K` Command Palette) untuk proyek klien.
- **Pembelajar Keamanan Aplikasi Web** yang ingin mempelajari pola autentikasi tanpa ketergantungan pihak ketiga: *password hashing* `scrypt`, cookie HTTP-only bertanda tangan HMAC-SHA256, *hashing* API key SHA-256, pencegahan eskalasi hak akses, dan *audit trail* otomatis.

---

## 3. Fitur Utama per Modul

| Rute | Modul | Kemampuan Utama |
| --- | --- | --- |
| `/` | **Executive Overview** | Ringkasan MRR, ARR, NRR, organisasi aktif, *logo churn*, LTV/CAC, dan *payback months*; filter rentang waktu (`3M`, `6M`, `12M`) & tier paket (`Enterprise`, `Growth`, `Starter`); grafik tren MRR, dekomposisi pergerakan MRR (`New`, `Expansion`, `Contraction`, `Churn`), performa regional, daftar pantau akun *At-Risk* dengan *slide-over detail drawer*, status postur RBAC/audit, serta ekspor CSV terproteksi RBAC. |
| `/analytics` | **Revenue Intelligence & Cohorts** | Heatmap matriks retensi cohort 6 bulan, tabel atribusi kanal akuisisi (signups, konversi, CAC, MRR tambahan, ROI multiple), dan **Simulator Proyeksi ARR 12 Bulan** interaktif dengan slider pertumbuhan, ekspansi, dan *churn* (terproteksi izin `revenue:forecast`). |
| `/users` | **Team & User Directory** | Pencarian dan filter anggota berdasarkan peran & status (`active`, `invited`, `suspended`), undang anggota baru, ubah peran langsung (dengan proteksi anti-eskalasi agar non-Super Admin tidak dapat menetapkan atau mengubah `Super Admin`), toggle MFA, suspensi/reaktivasi akun (dengan larangan menonaktifkan akun sendiri), serta hapus anggota. |
| `/roles` | **Zero-Trust RBAC Matrix** | Matriks interaktif **4 peran × 16 hak akses** dalam 7 domain (`Analytics`, `Revenue`, `Users`, `Access Control`, `Billing`, `Audit`, `Settings`). Super Admin dapat menyalakan/mematikan izin secara langsung dan perubahannya langsung berlaku di server API maupun UI. |
| `/billing` | **Billing, Quotas & Invoices** | Pengukur kuota penggunaan terukur (API events, kursi tim/seats, penyimpanan data warehouse, retensi data), pergantian paket (`Starter Analytics`, `Growth Intelligence`, `Enterprise Scale`), toggle siklus penagihan (`monthly` / `annual`), ubah email penagihan, dan ekspor riwayat faktur ke CSV. |
| `/audit` | **Security & RBAC Audit Trail** | Aliran log kepatuhan yang dapat dicari dan difilter berdasarkan kategori (`auth`, `users`, `rbac`, `billing`, `security`, `analytics`) serta tingkat keparahan (`info`, `warning`, `critical`). Merekam login, logout, sesi impersonasi *View As*, perubahan RBAC, mutasi user, penerbitan/pencabutan API key, ekspor laporan, dan setiap akses yang ditolak (`403 Forbidden`), lengkap dengan ekspor CSV (`audit:export`). |
| `/settings` | **Settings, Feature Flags & API Keys** | Pengaturan *progressive rollout* feature flag (aktif/nonaktif + slider 0–100% untuk `production`/`staging`), penerbitan API key berskop (`nxa_live_...`, kunci rahasia hanya tampil sekali saat dibuat lalu disimpan sebagai hash SHA-256) & pencabutan key, serta kebijakan keamanan workspace (SSO, wajib MFA admin, IP allowlist CIDR, webhook signing, session timeout). |
| `/login` | **Workspace Authentication** | Login berbasis email & kata sandi (`scrypt`) serta opsi masuk cepat persona demo di lingkungan lokal. Dilengkapi fitur **View As** (impersonasi khusus Super Admin dengan *Sandbox Simulation Bar* & tombol *Revert*), **Command Palette (`⌘K` / `Ctrl+K`)**, popover **Live Workspace Signals**, dan **Light / Dark Mode**. |

---

## 4. Matriks Hak Akses Bawaan (4 Peran × 16 Izin)

| Domain | Kode Izin | Super Admin | Org Admin | Growth Analyst | Executive Viewer |
| --- | --- | :---: | :---: | :---: | :---: |
| **Analytics** | `analytics:read` | ✓ | ✓ | ✓ | ✓ |
| **Analytics** | `analytics:export` | ✓ | ✓ | ✓ | — |
| **Revenue** | `revenue:read` | ✓ | ✓ | ✓ | ✓ |
| **Revenue** | `revenue:forecast` | ✓ | ✓ | ✓ | — |
| **Users** | `users:read` | ✓ | ✓ | ✓ | — |
| **Users** | `users:invite` | ✓ | ✓ | — | — |
| **Users** | `users:manage` | ✓ | ✓ | — | — |
| **Users** | `users:delete` | ✓ | — | — | — |
| **Access Control** | `roles:read` | ✓ | ✓ | — | — |
| **Access Control** | `roles:manage` | ✓ | — | — | — |
| **Billing** | `billing:read` | ✓ | ✓ | — | — |
| **Billing** | `billing:manage` | ✓ | — | — | — |
| **Audit** | `audit:read` | ✓ | ✓ | — | — |
| **Audit** | `audit:export` | ✓ | — | — | — |
| **Settings** | `settings:read` | ✓ | ✓ | — | — |
| **Settings** | `settings:manage` | ✓ | ✓ | — | — |
| **Total Izin Bawaan** | | **16 / 16** | **12 / 16** | **5 / 16** | **2 / 16** |

> Semua izin di atas ditegakkan melalui helper `requirePermission()` di sisi server API (`src/lib/auth.ts`). Jika pengguna memanggil endpoint tanpa izin yang sesuai, server mengembalikan `HTTP 403 Forbidden` dan otomatis mencatat kejadian `rbac.access_denied` ke tabel `audit_logs`.

---

## 5. Arsitektur Teknis & Keamanan

### Tech Stack
- **Framework:** Next.js 16 (App Router), React 19, TypeScript 5.8
- **Antarmuka & Visualisasi:** Tailwind CSS v4, Recharts 3, Lucide Icons, tipografi `Manrope` + `JetBrains Mono`
- **Database & ORM:** PostgreSQL + Drizzle ORM (`15` tabel relasional dengan migrasi SQL di `drizzle/`)
- **Embedded Local DB:** `@electric-sql/pglite` (PostgreSQL tertanam untuk pengembangan lokal tanpa Docker)
- **Validasi & Pengujian:** Zod v4, Vitest (unit test RBAC + integration test seluruh API route)

### Model Keamanan Utama
- **Sesi Cookie Bertanda Tangan:** Cookie `HttpOnly` (`nexus_session`) ditandatangani dengan `HMAC-SHA256` dan diverifikasi memakai `crypto.timingSafeEqual`.
- **Password Hashing:** Setiap kata sandi di-hash menggunakan `crypto.scryptSync` dengan *salt* acak 16-byte per akun.
- **API Key Hashing:** Kunci API baru (`nxa_live_...`) hanya ditampilkan satu kali saat diterbitkan; database hanya menyimpan nilai hash `SHA-256`.
- **Zero-Trust Impersonation (*View As*):** Hanya `Super Admin` aktif yang diizinkan memakai `/api/auth/switch`. Token cookie menyimpan identitas ganda (`uid` target + `aid` aktor asli) yang diverifikasi ulang terhadap PostgreSQL di setiap request, dan seluruh aksi selama simulasi diberi penanda `[Impersonated by ...]` di audit log.
- **Pencegahan Eskalasi & Lockout:** Non-Super Admin diblokir saat mencoba mengundang, mengubah, atau menghapus `Super Admin`; izin `Super Admin` terkunci di server; pengguna tidak dapat menangguhkan atau menghapus akunnya sendiri.

### Struktur Direktori Ringkas

```text
NexusAdmin/
├── drizzle/               # Migrasi SQL PostgreSQL (15 tabel)
├── src/
│   ├── app/
│   │   ├── api/           # Route Handlers (analytics, auth, users, roles, billing, audit, settings, health)
│   │   ├── analytics/     # Halaman Revenue Intelligence, Cohorts, & ARR Forecaster
│   │   ├── audit/         # Halaman Security & RBAC Audit Trail
│   │   ├── billing/       # Halaman Billing, Quotas & Invoices
│   │   ├── login/         # Halaman Autentikasi Workspace
│   │   ├── roles/         # Halaman Matriks RBAC Interaktif
│   │   ├── settings/      # Halaman Feature Flags, API Keys & Security Policies
│   │   ├── users/         # Halaman Direktori & Manajemen Tim
│   │   └── page.tsx       # Halaman Executive Overview
│   ├── components/        # AppShell, CommandPalette, ChartTooltip, UI Primitives, NexusProvider
│   ├── db/                # Schema Drizzle, driver dual-mode (pg / PGlite), repository transaksi ACID, seeder
│   ├── lib/               # Auth, RBAC, scrypt password, seed dataset
│   └── types/             # Definisi tipe TypeScript domain NexusAdmin
├── tests/                 # Pengujian unit RBAC & integrasi API (Vitest)
├── docker-compose.yml     # Konfigurasi opsional PostgreSQL 16 Alpine
├── PRODUCT.md             # Spesifikasi produk & prinsip desain internal
└── DESIGN.md              # Dokumentasi sistem desain (Blue-Line Specification Sheet)
```

---

## 6. Panduan Instalasi & Menjalankan

### Prasyarat
- **Node.js** versi `>= 20`
- **npm** versi `>= 10`
- *(Opsional)* **Docker & Docker Compose** jika ingin memakai server PostgreSQL 16 eksternal

### Opsi A: Jalankan Cepat Secara Lokal (Tanpa Docker / Zero-Setup)

Secara bawaan, jika `DATABASE_URL` tidak diisi, NexusAdmin otomatis menjalankan PostgreSQL tertanam (**PGlite**) di direktori `.data/pgdata`, menjalankan migrasi, dan mengisi data demo secara otomatis saat pertama kali dibuka.

```bash
# 1. Clone repository
git clone https://github.com/alpha24-rz/nexusAdmin.git
cd nexusAdmin

# 2. Pasang dependensi
npm install

# 3. (Opsional) Salin konfigurasi lingkungan
cp .env.example .env.local

# 4. Jalankan server pengembangan
npm run dev
```

Buka **[http://localhost:3000](http://localhost:3000)** di browser.

### Opsi B: Jalankan dengan PostgreSQL 16 (Docker Compose / Produksi)

```bash
# 1. Jalankan container PostgreSQL 16
npm run db:up

# 2. Salin .env.example ke .env.local lalu aktifkan DATABASE_URL
# DATABASE_URL=postgresql://nexus:nexus@localhost:5432/nexusadmin

# 3. Jalankan migrasi & seed database (atau otomatis saat request pertama)
npm run db:migrate
npm run db:seed

# 4. Jalankan aplikasi
npm run dev
```

### Variabel Lingkungan Penting (`.env.local`)

| Variabel | Fungsi | Nilai Bawaan (Lokal) |
| --- | --- | --- |
| `DATABASE_URL` | Connection string PostgreSQL 16+ (Docker, Neon, Supabase, self-hosted). Kosongkan untuk memakai PGlite lokal. | *(kosong → PGlite `.data/pgdata`)* |
| `NEXUS_SESSION_SECRET` | Kunci rahasia HMAC-SHA256 untuk menandatangani cookie sesi. **Wajib diganti string acak ≥32 karakter di produksi.** | Secret dev bawaan |
| `NEXUS_DEMO_AUTO_LOGIN` | Masuk otomatis sebagai Super Admin pada kunjungan pertama tanpa sesi. Otomatis `false` saat `NODE_ENV=production`. | `true` (non-prod) |
| `NEXUS_ENABLE_DEMO_PERSONAS` | Menampilkan tombol login 1-klik akun demo di `/login`. Otomatis `false` saat `NODE_ENV=production`. | `true` (non-prod) |
| `NEXUS_DEMO_PASSWORD` | Kata sandi bawaan untuk akun-akun seed demo. | `nexus-demo-2026` |
| `NEXUS_PGLITE_DIR` | Direktori kustom penyimpanan lokal PGlite jika `DATABASE_URL` tidak diisi. | `.data/pgdata` |

---

## 7. Akun Demo & Cara Menguji RBAC

Semua akun demo di bawah menggunakan kata sandi bawaan **`nexus-demo-2026`** (dapat diubah via `NEXUS_DEMO_PASSWORD`):

| Nama | Email | Peran | Hak Akses |
| --- | --- | --- | --- |
| **Elena Vance** | `elena@nexusadmin.io` | Super Admin | 16 / 16 (Kontrol penuh + View As) |
| **Marcus Chen** | `marcus@nexusadmin.io` | Org Admin | 12 / 16 (Tim, flag, API key; baca-saja billing/role/audit) |
| **Priya Nair** | `priya@nexusadmin.io` | Growth Analyst | 5 / 16 (Analitik, ekspor CSV, forecasting, direktori tim) |
| **David Lindqvist** | `david@nexusadmin.io` | Executive Viewer | 2 / 16 (Baca-saja ringkasan eksekutif & pendapatan) |

### Skenario Cepat untuk Dicoba
1. **Simulasi Peran (*View As*):** Masuk sebagai Elena Vance (Super Admin), klik pemilih persona di pojok kanan atas (atau tekan `⌘K` / `Ctrl+K`), lalu pilih **Executive Viewer** atau **Growth Analyst**. Perhatikan munculnya *Sandbox Simulation Bar*, ikon gembok pada rute terbatas, serta halaman `Access Denied` saat mengakses `/roles` atau `/settings`.
2. **Edit RBAC Langsung:** Kembali ke **Super Admin** (klik *Revert*), buka `/roles`, aktifkan atau matikan salah satu izin untuk `Growth Analyst`, lalu uji kembali sebagai Priya Nair — izin berubah seketika di UI dan API.
3. **Verifikasi Jejak Audit:** Buka `/audit` untuk melihat seluruh aksi login, simulasi *View As*, perubahan kebijakan, ekspor CSV, hingga upaya akses ilegal (`403`) yang tercatat otomatis.

---

## 8. Daftar Perintah (`npm scripts`)

| Perintah | Deskripsi |
| --- | --- |
| `npm run dev` | Menjalankan server pengembangan Next.js (`http://localhost:3000`) |
| `npm run build` | Membangun bundle produksi Next.js |
| `npm run start` | Menjalankan server produksi hasil build |
| `npm run typecheck` | Memeriksa tipe TypeScript (`tsc --noEmit`) |
| `npm run lint` | Menjalankan pemeriksaan ESLint |
| `npm test` | Menjalankan rangkaian pengujian unit & integrasi RBAC (Vitest) |
| `npm run db:up` / `db:down` | Menyalakan / menghentikan container PostgreSQL Docker Compose |
| `npm run db:migrate` | Menjalankan migrasi SQL Drizzle ke database |
| `npm run db:seed` | Mengisi database dengan dataset demo awal (jika kosong) |
| `npm run db:reset` | Mereset seluruh 15 tabel dan mengisi ulang data demo awal |
| `npm run db:studio` | Membuka Drizzle Studio untuk inspeksi visual database |

---

## 9. Ringkasan Endpoint API

| Endpoint | Metode | Izin / Akses | Fungsi |
| --- | --- | --- | --- |
| `/api/health` | `GET` | Publik | Cek kesehatan layanan, koneksi driver database, & ringkasan jumlah record |
| `/api/auth/session` | `GET`, `POST`, `DELETE` | Publik / Sesi | Cek sesi & alert aktif, login email+password / demo persona, dan logout |
| `/api/auth/switch` | `POST` | Khusus `Super Admin` aktif | Memulai atau mengakhiri (*revert*) impersonasi **View As** |
| `/api/analytics` | `GET` | `analytics:read` | Mengambil KPI SaaS, tren MRR, cohort, kanal, regional, akun, & status RBAC |
| `/api/analytics/export` | `GET` | `analytics:export` | Mengunduh snapshot analitik berformat CSV + mencatat log ekspor |
| `/api/users` | `GET`, `POST` | `users:read` / `users:invite` | Daftar anggota tim (filter/cari) & undang anggota baru |
| `/api/users/[id]` | `PATCH`, `DELETE` | `users:manage` / `users:delete` | Ubah peran/status/MFA anggota & hapus anggota dengan proteksi anti-eskalasi |
| `/api/roles` | `GET`, `PATCH` | `roles:read` / `roles:manage` | Membaca matriks RBAC & memperbarui izin role secara langsung |
| `/api/billing` | `GET`, `PATCH` | `billing:read` / `billing:manage` | Membaca kuota/faktur & mengubah paket/siklus/email penagihan |
| `/api/audit` | `GET`, `POST` | `audit:read` / Sesi | Membaca log audit terfilter & mencatat event ekspor kustom |
| `/api/settings` | `GET`, `PATCH` | `settings:read` / `settings:manage` | Mengelola feature flags, kebijakan keamanan, serta membuat/mencabut API key |

---

## 10. Ruang Lingkup, Data Demo & Catatan Sebelum Produksi

Agar ekspektasi pengguna jelas dan transparan:

- **Dataset Demo Terstruktur:** Seluruh angka awal (12 snapshot bulanan MRR/ARR, 6 cohort retensi, 5 kanal akuisisi, 4 wilayah, 7 akun enterprise, 12 anggota tim, 5 invoice, 4 feature flag, dan 3 API key) merupakan *seed data* simulasi yang konsisten untuk evaluasi — bukan data pelanggan sungguhan.
- **Integrasi Eksternal Siap Sambung (Belum Terkoneksi):** Pengaturan SSO/IdP (Okta, Microsoft Entra ID), penegakan IP allowlist di lapisan edge/proxy, serta *payment gateway* nyata (mis. Stripe) belum dihubungkan ke penyedia pihak ketiga dan saat ini dimodelkan sebagai state internal siap integrasi.
- **Panduan Deploy Live Demo Publik (Vercel / VPS):**
  1. **Isolasi Database:** Gunakan database khusus demo yang terpisah dari aplikasi lain, atau kosongkan `DATABASE_URL` saat deploy ke *serverless* seperti Vercel agar otomatis memakai PGlite *in-memory* yang bersih berkala. Jika memakai PostgreSQL persisten, jadwalkan `npm run db:reset` harian.
  2. **Environment Demo Hosting:** Isi `NEXUS_SESSION_SECRET` dengan string acak ≥32 karakter (mis. `openssl rand -hex 32`). Atur `NEXUS_DEMO_AUTO_LOGIN=true` dan `NEXUS_ENABLE_DEMO_PERSONAS=true` **hanya** jika ingin pengunjung demo langsung mencoba tanpa mengetik email/password.
  3. **Proteksi Akses Super Admin:** API `/api/users/[id]` otomatis memblokir penurunan peran diri sendiri (*self-demotion*) maupun suspensi/penghapusan **Super Admin aktif terakhir**, sehingga pengunjung demo tidak bisa merusak akses admin utama.
- **Checklist Deploy Produksi Internal:**
  1. Hubungkan PostgreSQL terkelola melalui `DATABASE_URL` (jangan mengandalkan PGlite lokal pada lingkungan *serverless*).
  2. Tetapkan `NEXUS_SESSION_SECRET` dengan kunci acak minimal 32 karakter.
  3. Pastikan `NEXUS_DEMO_AUTO_LOGIN=false` dan `NEXUS_ENABLE_DEMO_PERSONAS=false` (keduanya sudah otomatis `false` saat `NODE_ENV=production`).
  4. Ganti data *seed* awal dengan tabel/sumber data operasional organisasi Anda.
