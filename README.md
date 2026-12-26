# AntiHoaks — AI-Powered Fact Checker

Website pemeriksaan fakta berbahasa Indonesia tanpa akun. Pengguna memasukkan klaim, berita, pertanyaan, teks media sosial, dan/atau **satu gambar** (maks. 5 MB), lalu AntiHoaks menjalankan ekstraksi klaim, pencarian web aktual, dan evaluasi bukti menggunakan **Tencent HY4.1 Flash** melalui **Vercel AI Gateway**.

> VPS hanya dipakai sebagai workspace development. Production dijalankan di Vercel.

## Fitur

- Satu kolom pemeriksaan untuk teks, klaim, berita, kutipan, dan info viral.
- Upload satu gambar (JPG/JPEG/PNG/WebP, maks. 5 MB) dengan drag & drop, preview, ganti, hapus, validasi MIME + magic bytes.
- Analisis gambar **multimodal asli** (bukan OCR saja) oleh HY4.1 Flash.
- Web search aktual via `gateway.tools.exaSearch()` (maks. 3 query, maks. 10 sumber).
- Lima verdict: `BENAR`, `SALAH`, `SEBAGIAN BENAR`, `MENYESATKAN`, `BELUM TERVERIFIKASI`.
- Tingkat keyakinan (Rendah / Sedang / Tinggi) disertai alasan, bukan persentase palsu.
- Sumber referensi hanya dari hasil pencarian terverifikasi — tidak ada URL rekaan.
- Loading state berbasis tahapan nyata yang dipancarkan backend (NDJSON).
- Tanpa login, tanpa database, tanpa riwayat; gambar privat dihapus setelah diproses + TTL.
- Halaman kebijakan privasi & disclaimer AI (`/privacy`).

## Teknologi

| Komponen | Versi / Pilihan |
| --- | --- |
| Next.js App Router | 16.5.3 |
| React | 19.3.1 |
| TypeScript | 5.9.3 |
| Tailwind CSS | 4.3.5 |
| Vercel AI SDK | `ai` 7.1.20 |
| Model | `tencent/hy4.1-flash` via Vercel AI Gateway |
| Web Search | `gateway.tools.exaSearch()` (Exa via AI Gateway) |
| Vercel Blob | `@vercel/blob` 3.0.1 (Private Store, presigned direct upload) |
| Zod | 4.6.7 |
| Rate limit | `@upstash/ratelimit` + `@upstash/redis` |
| Test | Vitest 5.1.2 |

## Instalasi & Development

Butuh **Node.js ≥ 22**.

```bash
npm install
cp .env.example .env.local   # isi kredensial untuk development (opsional untuk UI)
npm run dev
```

Buka `http://localhost:3000`.

### Perintah

```bash
npm run dev        # development server sementara
npm run lint       # ESLint
npm run typecheck  # TypeScript strict check
npm test           # unit tests (Vitest)
npm run build      # production build
npm run start      # menjalankan hasil build (lokal, bukan production deployment)
```

## Konfigurasi Environment

Salin `.env.example` ke `.env.local` untuk lokal, atau isi di **Vercel Dashboard → Settings → Environment Variables** untuk production.

| Variabel | Wajib | Keterangan |
| --- | --- | --- |
| `AI_GATEWAY_API_KEY` | Ya (kecuali OIDC Vercel aktif) | Kunci AI Gateway untuk `tencent/hy4.1-flash` dan Exa Search. Server-side. |
| `BLOB_READ_WRITE_TOKEN` | Ya untuk upload lokal / fallback | Token read-write Blob Private. Di Vercel, OIDC (`BLOB_STORE_ID` + `VERCEL_OIDC_TOKEN`) ditambahkan otomatis saat store dihubungkan. |
| `UPLOAD_SIGNING_SECRET` | Opsional, disarankan | Rahasia HMAC pengikat upload→check. Tanpa ini, diturunkan dari kredensial server. |
| `UPSTASH_REDIS_REST_URL` | Opsional, disarankan produksi | Rate limiter serverless bersama. |
| `UPSTASH_REDIS_REST_TOKEN` | Opsional, disarankan produksi | Token Upstash Redis. |
| `NEXT_PUBLIC_SITE_URL` | Opsional | URL publik untuk metadata. |

Jangan pernah membuat atau meng-commit `.env.local`. Semua file `.env*` dikecualikan `.gitignore` kecuali `.env.example`.

## Deployment Vercel

1. Buat repository GitHub baru (kosong), lalu:
   ```bash
   git remote add origin https://github.com/USERNAME/REPOSITORY.git
   git push -u origin main
   ```
2. Di Vercel: **Add New → Project → Import** repository tersebut.
3. Buat **Vercel Blob Private Store** (Storage → Create Storage → Blob → Access: Private), hubungkan ke proyek, dan aktifkan read-write token untuk keperluan presigned upload.
4. Isi environment variables sesuai tabel di atas (min. `AI_GATEWAY_API_KEY`; Blob otomatis lewat OIDC atau `BLOB_READ_WRITE_TOKEN`).
5. Deploy. Vercel menjalankan `npm run build` dan `next start` otomatis sebagai Vercel Functions.

Panduan lengkap: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md), [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/API.md`](docs/API.md), [`docs/PRIVACY.md`](docs/PRIVACY.md), [`PLAN.md`](PLAN.md).
