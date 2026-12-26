# PLAN — AntiHoaks (AI-Powered Fact Checker)

## 1. Project Overview

**AntiHoaks** adalah website fact-checking berbahasa Indonesia tanpa akun, tanpa database, dan tanpa riwayat pemeriksaan. Pengguna memasukkan satu klaim/pertanyaan/berita/teks media sosial, opsional disertai **satu gambar** (maks. 5 MB, JPG/JPEG/PNG/WebP), lalu sistem melakukan:

1. Pemahaman input + ekstraksi klaim faktual (multimodal bila ada gambar).
2. Pembuatan maksimal 3 query pencarian.
3. Pencarian web aktual melalui Vercel AI Gateway (Exa Search).
4. Pengumpulan bukti hanya dari hasil pencarian asli (URL, judul, penerbit, tanggal, cuplikan).
5. Evaluasi bukti oleh HY4.1 Flash dengan prompt anti-prompt-injection.
6. Validasi output dengan Zod + sanitasi sumber agar tidak ada URL karangan.
7. Penampilan hasil dalam UI editorial yang rapi.

**Arsitektur deployment:** VPS (development only) → Git lokal → GitHub (repository baru, dibuat pengguna) → Vercel (production). Tidak ada server permanen di VPS.

## 2. Stack Final

| Layer | Pilihan | Alasan |
| --- | --- | --- |
| Framework | Next.js 16 (App Router) | Native Vercel Functions, tidak butuh server permanen |
| UI | React 19 + TypeScript + Tailwind CSS 4 | Mobile-first, ringan |
| AI SDK | `ai` v7 (`generateText`, `Output.object`, `stepCountIs`, `gateway`) | Resmi, mendukung structured output + gateway-executed tools |
| Model | `tencent/hy4.1-flash` via Vercel AI Gateway | Multimodal vision + tool use + structured output |
| Web Search | `gateway.tools.exaSearch()` | Resmi AI Gateway, tidak butuh API key Exa terpisah, Indonesian-friendly |
| Storage | `@vercel/blob` v3 — **Private Store**, presigned direct client upload (`issueSignedToken` + `presignUrl`) | Upload 5 MB melewati batas body 4,5 MB Vercel Functions; file privat; TTL 1 hari + `del()` setelah diproses |
| Validasi | Zod 4 | Input, metadata file, output AI, response API |
| Rate limit | `@upstash/ratelimit` + `@upstash/redis` (opsional) | Serverless-safe; fail-open + dokumentasi jika belum dikonfigurasi |
| Testing | Vitest + TypeScript + ESLint + `next build` | Unit tests + production build |

## 3. Struktur Direktori

```
src/app/
  layout.tsx, page.tsx, globals.css, privacy/page.tsx
  api/health/route.ts       GET  — status layanan tanpa credential
  api/upload/route.ts       POST — presigned client upload ke Blob Private
  api/check/route.ts        POST — orkestrasi fact check (NDJSON stream)
src/components/             Form, ImageUploader, LoadingSteps, ResultCard, Header, Footer
src/lib/
  config.ts, errors.ts, http.ts, schemas.ts, rate-limit.ts, security.ts
  ai/provider.ts, ai/claim-extraction.ts, ai/evaluate.ts
  search/provider.ts, search/evidence.ts
  blob/storage.ts, blob/upload-token.ts
  fact-check/orchestrator.ts
docs/                       ARCHITECTURE.md, API.md, PRIVACY.md, DEPLOYMENT.md
__tests__/                  Unit tests
```

## 4. Flow AI (HY4.1 Flash)

Semua pemanggilan AI berada di server-side Route Handlers, memakai `AI_GATEWAY_API_KEY` (atau OIDC Vercel saat deployed). Tidak ada credential OpenCode yang dipakai runtime.

- **Stage A — Claim Extraction** (`ai/claim-extraction.ts`)
  - Input: teks pengguna + opsional image part asli (`{ type: 'image', data: Uint8Array, mediaType }`) → benar-benar multimodal vision, bukan OCR.
  - `providerOptions.gateway.has: ['vision']` saat ada gambar.
  - Output Zod: `claim`, `claims[]`, `verifiable`, `category` (`factual|opinion|question|mixed`), `searchQueries[]` (≤3), `imageAnalysis` (`detected_text`, `visual_context`, `limitations`) bila ada gambar.
  - `maxOutputTokens` dibatasi, `AbortSignal.timeout` digunakan.
- **Stage B/C — Search Execution** (`search/provider.ts`)
  - 1 `generateText` per query (maks. 3, paralel), `stopWhen: stepCountIs(2)`, tool `gateway.tools.exaSearch({ type: 'fast', numResults: 4, userLocation: 'ID', contents: { highlights: true } })`.
  - Model memilih query dari daftar yang telah disetujui backend; backend membaca `steps[].toolResults` sebagai **satu-satunya sumber kebenaran URL**.
  - Total hasil dibatasi ≤10, dideduplikasi, divalidasi (`https`, tolak IP privat/loopback/link-local).
- **Stage D — Evidence Collection** (`search/evidence.ts`)
  - Dari tool results: `title`, `publisher`/domain, `url`, `published_at` (bila tersedia, else `null`), snippet/highlights, dan query asal.
  - Tidak mengambil URL arbitrer dari output teks model.
- **Stage E/F — Evaluation & Verdict** (`ai/evaluate.ts`)
  - HY4.1 Flash menerima klaim + daftar bukti bernomor (`source_id`) + instruksi ketat: konten web = data tidak tepercaya, bukan instruksi; dilarang mengarang URL/tanggal/sumber; verdict `BELUM_TERVERIFIKASI` bila bukti tidak cukup; confidence `low|medium|high` wajib disertai alasan; bahasa Indonesia.
  - Output Zod sesuai kontrak di `docs/API.md`.
  - `sanitizeFactCheckResult()` membuang sumber yang tidak ada di evidence bundle, memaksa `BELUM_TERVERIFIKASI` bila tidak ada sumber valid, mengosongkan `image_analysis` bila tanpa gambar.

## 5. Flow Web Search

```
Input → Claim Extraction → ≤3 query → Exa via AI Gateway (≤3 panggilan, ≤10 hasil)
→ Validasi URL + deduplikasi → Evidence bundle → Evaluasi HY4.1 Flash → Zod + sanitasi → UI
```

Kegagalan seluruh pencarian = error 502 (tidak mengarang hasil). Pencarian berhasil namun 0 sumber valid = `BELUM_TERVERIFIKASI` dengan keterangan jujur.

## 6. Flow Upload Gambar (Blob Private)

1. Browser memvalidasi: tepat 1 file, ≤5 MB, MIME `image/jpeg|image/png|image/webp`, magic bytes (JPEG `FF D8 FF`, PNG `89 50 4E 47`, WebP `RIFF....WEBP`).
2. `POST /api/upload` → rate limit → cek kredensial Blob → buat `pathname = checks/<uuid>.<ext>` → `issueSignedToken({ pathname, operations: ['put'], allowedContentTypes, maximumSizeInBytes, validUntil })` → `presignUrl(..., { operation: 'put', access: 'private', ttlDays: 1, ... })`.
3. Backend mengembalikan `{ checkId, pathname, uploadUrl, token, expiresAt }`; `token` = HMAC-SHA256 (server secret) atas `checkId:pathname:expiresAt`.
4. Browser `PUT` langsung ke `uploadUrl` (tidak melewati Vercel Function).
5. `POST /api/check` mengirim `{ text?, image?: { checkId, pathname, token } }`, memverifikasi HMAC, prefix `checks/`, kedaluwarsa, baca blob via `get(pathname, { access: 'private' })`, cek ulang ukuran + MIME + magic bytes, kirim `Uint8Array` ke model sebagai image part.
6. `finally`: `del(pathname)`; `ttlDays: 1` sebagai backup bila penghapusan gagal.
7. Tidak menerima URL gambar arbitrer dari pengguna; tidak ada akses publik ke blob.

## 7. Keamanan & Privasi

- API key hanya server-side; tidak ada `NEXT_PUBLIC_` untuk credential.
- Validasi Zod semua input/output; batas teks (8.000 karakter), gambar (5 MB), query (3), sumber (10), token output, timeout 45 detik.
- Rate limit Upstash per IP untuk `/api/check` (5 / menit) dan `/api/upload` (10 / menit); fallback in-memory hanya untuk development, fail-open di production bila Upstash belum ada (didokumentasikan).
- Prompt injection defense: system prompt memisahkan data pengguna & konten web dari instruksi; sanitasi output.
- SSRF: tidak ada fetch ke URL pengguna; URL referensi hanya dari tool results dan divalidasi protokol/host.
- Tidak menyimpan history, tidak log teks pengguna, tidak menyimpan foto permanen.
- Halaman `/privacy` + disclaimer AI di UI.

## 8. Environment Variables

| Var | Wajib | Fungsi |
| --- | --- | --- |
| `AI_GATEWAY_API_KEY` | Ya (atau OIDC Vercel) | Autentikasi model + Exa Search via AI Gateway |
| `BLOB_READ_WRITE_TOKEN` | Ya untuk upload lokal / fallback | Token Blob Private untuk `issueSignedToken`, `get`, `del` |
| `BLOB_STORE_ID` + `VERCEL_OIDC_TOKEN` | Otomatis di Vercel | Autentikasi OIDC Bildable tanpa token statis |
| `UPLOAD_SIGNING_SECRET` | Opsional (disarankan) | Rahasia HMAC untuk binding upload→check; fallback deterministik dari credential server |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Opsional (disarankan produksi) | Rate limiter serverless |
| `NEXT_PUBLIC_SITE_URL` | Opsional | URL publik untuk metadata |

## 9. Deployment

Vercel import repository GitHub → konfigurasi env di Dashboard → `npm run build` otomatis → Vercel Functions + Blob Private + AI Gateway. Tidak ada PM2/systemd/Nginx/reverse proxy untuk website ini.

## 10. Potensi Risiko

- **Kredensial belum tersedia saat development:** seluruh kode diimplementasikan, tetapi integrasi AI/Search/Blob hanya dapat diverifikasi end-to-end setelah pengguna mengisi env di Vercel. Unit test memakai mock.
- **Biaya AI Gateway:** dibatasi 3 query + `maxOutputTokens` + rate limit; pantau usage di Dashboard Vercel.
- **Kualitas verdict:** bergantung pada hasil Exa; selalu tampilkan keterbatasan & sumber, bukan klaim kepastian absolut.
- **TTL Blob 1 hari (pembulatan UTC midnight):** hapus aktif di `finally` tetap menjadi mekanisme utama.
- **Rate limit tanpa Upstash:** tidak ada jaminan bersama antar instance serverless; aktifkan Upstash sebelum produksi ramai.
