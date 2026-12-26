# PLAN — AntiHoaks (AI-Powered Fact Checker)

## 1. Project Overview

**AntiHoaks** adalah website fact-checking berbahasa Indonesia tanpa akun, tanpa database, dan tanpa riwayat pemeriksaan. Pengguna memasukkan satu klaim/pertanyaan/berita/teks media sosial, opsional disertai **satu gambar** (maks. 5 MB, JPG/JPEG/PNG/WebP), lalu sistem melakukan:

1. Pemahaman input + ekstraksi klaim faktual (multimodal bila ada gambar).
2. Pembuatan maksimal 3 query pencarian.
3. Pencarian web aktual melalui **Parallel Search MCP** (gratis, tanpa API key).
4. Pengumpulan bukti hanya dari hasil pencarian asli (URL, judul, domain, tanggal, cuplikan).
5. Evaluasi bukti oleh **SubQ Savant 1.5** (via **zrouter**) dengan prompt anti-prompt-injection.
6. Validasi output dengan Zod + sanitasi sumber agar tidak ada URL karangan.
7. Penampilan hasil dalam UI editorial yang rapi.

**Arsitektur deployment:** VPS (development only) → Git lokal → GitHub (`RizkyNs/anti-hoaks`) → Vercel (production). Tidak ada server permanen di VPS.

## 2. Stack Final

| Layer | Pilihan | Alasan |
| --- | --- | --- |
| Framework | Next.js 16.5.3 (App Router) | Native Vercel Functions, tidak butuh server permanen |
| UI | React 19 + TypeScript + Tailwind CSS 4 | Mobile-first, ringan |
| AI Runtime | `subq-savant-1.5` via zrouter (`https://api.zrouter.dev/v1/chat/completions`) | Satu API key `zr_`, mendukung multimodal vision, `response_format: json_schema`, tool calling; harga jauh lebih murah & tanpa kartu Vercel AI Gateway |
| Web Search | Parallel Search MCP (`https://search.parallel.ai/mcp`, protokol `2024-11-05`) | Web search aktual tanpa API key, hasil berisi URL/title/publish_date/excerpts |
| Storage | `@vercel/blob` v3 — **Private Store**, presigned direct client upload (`issueSignedToken` + `presignUrl`) | Upload 5 MB melewati batas body 4,5 MB Vercel Functions; file privat; TTL 1 hari + `del()` setelah diproses |
| Validasi | Zod 4 (`z.toJSONSchema`, `safeParse`) | Input, metadata file, skema JSONAI, output AI, response API |
| Rate limit | `@upstash/ratelimit` + `@upstash/redis` (opsional) | Serverless-safe; fail-open + dokumentasi jika belum dikonfigurasi |
| Testing | Vitest 5.1.2 + TypeScript + ESLint + `next build` | Unit tests, mock provider, production build |

> Perubahan dari rancangan awal: sumber AI dipindah dari Vercel AI Gateway + `tencent/hy4.1-flash` + Exa Search ke **zrouter (`subq-savant-1.5`) + Parallel Search MCP** karena Vercel AI Gateway mensyaratkan kartu/kredit. `hy4.1-flash` yang tersedia di zrouter **menolak input gambar** pada uji langsung, sehingga model utama dipilih `subq-savant-1.5` yang terverifikasi menerima gambar.

## 3. Struktur Direktori

```
src/app/
  layout.tsx, page.tsx, globals.css, privacy/page.tsx
  api/health/route.ts       GET  — status layanan tanpa credential
  api/upload/route.ts       POST — presigned client upload ke Blob Private
  api/check/route.ts        POST — orkestrasi fact check (NDJSON stream)
src/components/             FactCheckForm, ImageUploader, LoadingSteps, ResultCard
src/lib/
  config.ts, contracts.ts, errors.ts, security.ts, rate-limit.ts, image-validation.ts
  ai/provider.ts            klien zrouter + structured JSON + pemetaan error
  ai/claim-extraction.ts    ekstraksi klaim, query, analisis gambar multimodal
  ai/evaluate.ts            evaluasi bukti + buildFactCheckResult (sanitasi sumber)
  search/provider.ts        klien Parallel Search MCP (Streamable HTTP)
  search/evidence.ts        parser + validasi bukti
  blob/storage.ts           presigned upload privat, baca & hapus blob
  fact-check/orchestrator.ts generator tahapan nyata + pembersihan gambar
docs/                       ARCHITECTURE.md, API.md, PRIVACY.md, DEPLOYMENT.md
__tests__/                  Unit tests (9 file)
```

## 4. Flow AI (`subq-savant-1.5` via zrouter)

Semua pemanggilan AI berada di server-side Route Handlers, memakai `ZROUTER_API_KEY` (server-side). Tidak ada credential OpenCode yang disalin ke proyek.

- **Stage A — Claim Extraction** (`ai/claim-extraction.ts`)
  - Input: teks + opsional `image_url` data URI (`data:<mime>;base64,...`) → multimodal vision asli, bukan OCR.
  - `structuredChat()` mengirim `response_format: { type: 'json_schema', json_schema: { strict: true, schema } }` dari `z.toJSONSchema(claimExtractionSchema)` + retry 1x bila JSON tidak valid.
  - Batas `max_tokens: 2048`, timeout 45 dtk.
- **Stage B/C — Search Execution** (`search/provider.ts`)
  - `initialize` → `notifications/initialized` → `tools/call` `web_search` dengan `{ objective, search_queries (≤3), session_id, model_name }`.
  - Mendukung respons `application/json` dan `text/event-stream` (SSE), menyimpan `mcp-session-id`, timeout 20 dtk.
- **Stage D — Evidence Collection** (`search/evidence.ts`)
  - Dari `results[]`: `title`, `url`, `publish_date`, `excerpts[]` → `EvidenceItem` (maks. 10), deduplikasi, validasi HTTPS publik (tolak IP privat/loopback/link-local, port non-443, kredensial URL).
  - URL hanya berasal dari tool search, bukan dari teks bebas model.
- **Stage E/F — Evaluation & Verdict** (`ai/evaluate.ts`)
  - Model menerima klaim + evidence bernomor (`source_id`) + instruksi ketat: konten web = data tidak tepercaya, dilarang mengarang URL/tanggal/sumber, verdict `belum_terverifikasi` bila bukti tidak cukup, confidence wajib beralasan, Bahasa Indonesia.
  - `max_tokens: 4096`, `structuredChat()` + Zod.
  - `buildFactCheckResult()` memetakan `source_ids` ke evidence bundle, membuang ID rekaan, memaksa `belum_terverifikasi` bila tidak ada sumber valid atau input non-faktual, mengosongkan `image_analysis` bila tanpa gambar.

## 5. Flow Web Search

```
Input → Claim Extraction → ≤3 query → Parallel Search MCP (1 panggilan, ≤10 hasil)
→ Validasi URL + deduplikasi → Evidence bundle → Evaluasi SubQ Savant 1.5 → Zod + sanitasi → UI
```

Kegagalan pencarian = error `SEARCH_FAILED` (502), tidak mengarang hasil. Pencarian berhasil namun 0 sumber valid juga `SEARCH_FAILED`.

## 6. Flow Upload Gambar (Blob Private)

Tidak berubah dari rancangan awal:
1. Browser validasi: tepat 1 file, ≤5 MB, MIME `image/jpeg|image/png|image/webp`, magic bytes.
2. `POST /api/upload` → rate limit → cek kredensial Blob → `pathname = checks/<uuid>.<ext>` → `issueSignedToken` + `presignUrl` (`access: 'private'`, `ttlDays: 1`, `validUntil` 5 menit).
3. Backend mengembalikan `{ checkId, pathname, uploadUrl, token, expiresAt }`; `token` = `${expiresAt}.${HMAC_SHA256(checkId:pathname:expiresAt)}`.
4. Browser `PUT` langsung ke `uploadUrl`.
5. `POST /api/check` verifikasi HMAC + prefix + kedaluwarsa → `get(pathname, { access: 'private' })` → cek ulang ukuran/MIME/magic bytes → kirim `Uint8Array` ke model.
6. `finally`: `del(pathname)`; `ttlDays: 1` sebagai backup bila penghapusan gagal.

## 7. Keamanan & Privasi

- API key hanya server-side; tidak ada `NEXT_PUBLIC_` untuk credential.
- Validasi Zod semua input/output; batas teks 8.000 karakter, gambar 5 MB, 3 query, 10 sumber, `max_tokens` 2048/4096, timeout AI 45 dtk / search 20 dtk, body `/api/check` 16 KB.
- Rate limit Upstash per IP: `/api/check` 5/menit, `/api/upload` 10/menit; fallback memory khusus development, fail-open di production bila Upstash belum ada.
- Prompt injection defense + sanitasi teks + validasi URL.
- Error zrouter dipetakan ke kode internal tanpa membocorkan message/credential upstream.
- Tidak menyimpan history, tidak log teks pengguna, tidak menyimpan foto permanen.
- Halaman `/privacy` + disclaimer AI di UI.

## 8. Environment Variables

| Var | Wajib | Fungsi |
| --- | --- | --- |
| `ZROUTER_API_KEY` | Ya | Kunci API `zr_...` untuk model `subq-savant-1.5` |
| `ZROUTER_BASE_URL`, `ZROUTER_MODEL` | Opsional | Default `https://api.zrouter.dev/v1`, `subq-savant-1.5` |
| `PARALLEL_MCP_URL`, `PARALLEL_MODEL_NAME` | Opsional | Default `https://search.parallel.ai/mcp`, `subq-savant-1.5` |
| `BLOB_READ_WRITE_TOKEN` | Ya untuk foto | Token Blob Private (atau OIDC: `BLOB_STORE_ID` + `VERCEL_OIDC_TOKEN`) |
| `UPLOAD_SIGNING_SECRET` | Opsional (disarankan) | Rahasia HMAC binding upload→check |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Opsional (disarankan produksi) | Rate limiter serverless |
| `NEXT_PUBLIC_SITE_URL` | Opsional | URL publik untuk metadata |

## 9. Deployment

Vercel import `RizkyNs/anti-hoaks` → isi env di Dashboard → `npm run build` otomatis → Vercel Functions + zrouter + Parallel Search + Blob Private + (opsional) Upstash. Tidak ada PM2/systemd/Nginx/reverse proxy untuk website ini.

## 10. Potensi Risiko & Mitigasi

- **Non-determinisme model & reasoning token:** `subq-savant-1.5` melakukan reasoning internal yang memakan `max_tokens`; mitigasi `max_tokens` 2048/4096 + retry 1x + `INVALID_RESPONSE` jujur bila `finish_reason: length`.
- **Saldo zrouter habis (402):** dipetakan ke pesan jelas tanpa detail internal.
- **Kualitas verdict:** bergantung pada hasil Parallel Search; selalu tampilkan keterbatasan & sumber, bukan klaim kepastian absolut.
- **TTL Blob 1 hari (pembulatan UTC midnight):** hapus aktif di `finally` tetap menjadi mekanisme utama.
- **Rate limit tanpa Upstash:** tidak ada jaminan bersama antar instance serverless; aktifkan Upstash sebelum produksi ramai.
