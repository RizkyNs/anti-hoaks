# Arsitektur AntiHoaks

## Ringkasan

AntiHoaks adalah aplikasi Next.js App Router yang berjalan sepenuhnya sebagai **Vercel Functions** (Node.js runtime). Tidak ada server Express, PM2, systemd, database, atau proses permanen. Satu permintaan pemeriksaan berjalan sebagai alur berurutan yang memancarkan event NDJSON ke browser.

```
Browser (React 19)
   │  POST /api/upload  { contentType, size }
   ▼
Vercel Function (/api/upload)
   │  issueSignedToken + presignUrl (Vercel Blob Private, TTL 1 hari)
   ▼
Browser ── PUT langsung ke presigned URL ──▶ Vercel Blob Private
   │
   │  POST /api/check  { text, image: { checkId, pathname, token } }
   ▼
Vercel Function (/api/check)
   ├─ Rate limit (Upstash Redis / dev memory)
   ├─ Validasi Zod
   ├─ Verifikasi HMAC + baca Blob privat (get, access: 'private')
   ├─ Stage 1: HY4.1 Flash multimodal → klaim + ≤3 query (+ image_analysis)
   ├─ Stage 2: Exa Search via AI Gateway → ≤10 bukti tervalidasi
   ├─ Stage 3: HY4.1 Flash → assessment dengan source_id
   ├─ Stage 4: Sanitasi + Zod → FactCheckResult
   └─ finally: del(pathname)
   │
   ▼  NDJSON stream (stage events + result / error)
Browser → ResultCard UI
```

## Modul

| Modul | Tanggung Jawab |
| --- | --- |
| `src/lib/config.ts` | Konstanta batas, deteksi kredensial runtime |
| `src/lib/contracts.ts` | Zod schema bersama client/server, enum verdict & confidence |
| `src/lib/errors.ts` | `AppError`, normalisasi error, pesan pengguna berbahasa Indonesia |
| `src/lib/security.ts` | HMAC upload binding, validasi URL HTTPS publik, sanitasi teks, IP klien |
| `src/lib/rate-limit.ts` | Upstash sliding window; fallback memory khusus development |
| `src/lib/image-validation.ts` | Validasi ukuran, MIME, dan magic bytes (client & server) |
| `src/lib/ai/provider.ts` | Instansiasi `createGateway`/`gateway`, model `tencent/hy4.1-flash`, opsi timeout & vision |
| `src/lib/ai/claim-extraction.ts` | Ekstraksi klaim, query, dan analisis gambar multimodal |
| `src/lib/search/provider.ts` | Eksekusi ≤3 query `gateway.tools.exaSearch()` |
| `src/lib/search/evidence.ts` | Parser hasil tool → `EvidenceItem` tervalidasi, deduplikasi, batas 10 |
| `src/lib/ai/evaluate.ts` | Evaluasi bukti + `buildFactCheckResult()` (sanitasi sumber) |
| `src/lib/blob/storage.ts` | Presigned upload privat, baca & hapus blob |
| `src/lib/fact-check/orchestrator.ts` | Generator tahapan nyata + pembersihan gambar |

## Alur Data & Jaminan Integritas

1. **Klaim & query** dihasilkan model dalam bentuk terstruktur (`Output.object` + Zod).
2. **Pencarian** dijalankan hanya melalui tool resmi AI Gateway (`exaSearch`). Backend membaca `result.steps[].toolResults`; tidak pernah mempercayai URL yang muncul di teks bebas model.
3. **Bukti** disaring: HTTPS publik, tanpa kredensial URL, tanpa port non-443, bukan IP privat/loopback/link-local, dideduplikasi, maksimum 10 item.
4. **Evaluasi** hanya menerima bukti bernomor (`source_id`) dari evidence bundle. Model mengembalikan `source_ids` + relevansi; server memetakan kembali ke judul, penerbit, domain, URL, dan tanggal yang **berasal dari hasil pencarian**, sehingga URL/tanggal rekaan mustahil masuk ke respons.
5. **Fallback jujur**: `!verifiable` atau tidak ada sumber valid → verdict dipaksa `belum_terverifikasi`. Kegagalan seluruh pencarian → error `SEARCH_FAILED` (502), bukan hasil palsu.
6. **Pembersihan**: `del(pathname)` di `finally` hanya untuk pathname yang otorisasi HMAC-nya lolos; `ttlDays: 1` menjadi backup bila penghapusan gagal.

## Keamanan

- Semua kredensial server-side; tidak ada variabel `NEXT_PUBLIC_` untuk API key/token.
- `has: ['vision']` pada AI Gateway bila input gambar agar hanya provider vision yang dipilih.
- Batas: teks 8.000 karakter, gambar 5 MB, 3 query, 3 hasil/query, 10 bukti, `maxOutputTokens` 1.400, timeout AI 45 dtk / search 20 dtk, body `/api/check` 16 KB.
- Prompt injection: teks pengguna dan konten web dibungkus penanda data dan dinyatakan tidak tepercaya; instruksi sistem memisahkan data dari perintah.
- Rate limit per IP untuk `/api/check` (5/menit) dan `/api/upload` (10/menit). Tanpa Upstash di production, bersifat fail-open dan wajib diaktifkan sebelum trafik ramai (atau aktifkan Vercel Firewall Rate Limiting).
- Header keamanan: `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY`.

## Deployment

Vercel → Next.js build (`next build`) → Vercel Functions + AI Gateway + Blob Private + (opsional) Upstash. Lihat `docs/DEPLOYMENT.md`.
