# Panduan Deployment AntiHoaks ke Vercel

VPS hanya untuk development. Production berjalan di Vercel.

## 1. Membuat repository GitHub baru

1. Buka https://github.com/new
2. Isi nama repository (mis. `antihoaks`), pilih **Private** atau **Public**, **jangan** centang README/license/.gitignore karena proyek sudah memilikinya.
3. Klik **Create repository**. Salin URL HTTPS (`https://github.com/USERNAME/REPOSITORY.git`).

## 2. Push source code dari VPS

Di `/website-antihoaks`:

```bash
git remote add origin https://github.com/USERNAME/REPOSITORY.git
git branch -M main
git push -u origin main
```

Pastikan tidak ada file `.env`, `.env.local`, token, atau kredensial yang ter-commit (`git status`, `git ls-files`).

## 3. Import project ke Vercel

1. Buka https://vercel.com/new
2. Pilih **Import Git Repository** → pilih repository `antihoaks`.
3. Framework Preset terdeteksi sebagai **Next.js**; biarkan Build Command `npm run build` dan Output Path default.
4. **Jangan deploy dulu** sebelum menyiapkan storage & environment variables.

## 4. Membuat Vercel Blob Private Store

1. Di dashboard Vercel, buka proyek → tab **Storage** → **Create Storage** → **Blob** → **Continue**.
2. Set **Access: Private**.
3. Beri nama (mis. `antihoaks-private`).
4. Centang **Add a read-write token env var to this connection** (dibutuhkan untuk `issueSignedToken` / presigned upload bila OIDC tidak dipakai).
5. Klik **Create**, lalu pastikan store terhubung ke environment **Production** (dan **Preview** bila diinginkan).
6. Vercel otomatis menambahkan `BLOB_STORE_ID`, `VERCEL_OIDC_TOKEN`, `BLOB_WEBHOOK_PUBLIC_KEY`, dan/atau `BLOB_READ_WRITE_TOKEN` sesuai opsi connection.

Alternatif CLI dari folder proyek yang sudah di-link:
```bash
vercel blob create-store antihoaks-private --access private --yes
```

## 5. Mengatur Environment Variables

**Settings → Environment Variables**, tambahkan (lihat `.env.example`):

| Variabel | Wajib | Nilai / Catatan |
| --- | --- | --- |
| `ZROUTER_API_KEY` | Ya | Kunci `zr_...` dari dashboard zrouter untuk model `subq-savant-1.5`. |
| `BLOB_READ_WRITE_TOKEN` | Ya untuk upload | Otomatis dari langkah 4 bila mencentang read-write token; atau gunakan OIDC (`BLOB_STORE_ID` + `VERCEL_OIDC_TOKEN`). |
| `ZROUTER_BASE_URL`, `ZROUTER_MODEL`, `PARALLEL_MCP_URL`, `PARALLEL_MODEL_NAME` | Opsional | Default sudah benar: `https://api.zrouter.dev/v1`, `subq-savant-1.5`, `https://search.parallel.ai/mcp`, `subq-savant-1.5`. Tidak perlu diisi kecuali ingin override. |
| `UPLOAD_SIGNING_SECRET` | Opsional | String acak ≥16 karakter untuk HMAC binding upload→check. Tanpa ini, kunci diturunkan dari kredensial server. |
| `UPSTASH_REDIS_REST_URL` | Disarankan | URL REST Upstash Redis untuk rate limit serverless. |
| `UPSTASH_REDIS_REST_TOKEN` | Disarankan | Token REST Upstash Redis. |
| `NEXT_PUBLIC_SITE_URL` | Opsional | URL produksi, mis. `https://antihoaks.vercel.app`. |

> Jangan mengisi credential dengan nilai palsu. Jangan menaruh kunci di variabel `NEXT_PUBLIC_`.

## 6. Mengatur Rate Limiter (disarankan)

Tanpa Upstash, rate limiter production berstatus **fail-open** (tidak ada jaminan konsisten antar instance serverless). Untuk mengaktifkan:

1. Buat database Upstash Redis (https://console.upstash.com).
2. Salin `UPSTASH_REDIS_REST_URL` dan `UPSTASH_REDIS_REST_TOKEN` ke Vercel Environment Variables.
3. Alternatif tambahan: aktifkan **Vercel Firewall → Rate Limiting** pada proyek untuk proteksi di edge.

Batas bawaan aplikasi: `/api/check` 5 req/menit/IP, `/api/upload` 10 req/menit/IP.

## 7. Melakukan deployment

Klik **Deploy** di Vercel (atau `git push` ke `main` setelah import). Tunggu build selesai. Pastikan tidak ada error pada Build Logs dan Function Logs.

## 8. Menguji deployment production

1. `GET https://<domain>/api/health` → `status: "ok"`, `services.aiProvider: true`, `services.webSearch: true`, `services.blob: true`.
2. Buka homepage, coba klaim faktual teks saja → pastikan muncul verdict, analisis, dan tautan sumber yang dapat diklik.
3. Coba upload 1 gambar JPG/PNG/WebP ≤5 MB (termasuk drag & drop, ganti, hapus) lalu periksa teks + gambar → pastikan bagian "Analisis Gambar (Multimodal)" terisi dan blob terhapus (cek di Storage → Browser tidak ada file tersisa).
4. Coba input non-klaim / opini → harus menghasilkan `BELUM TERVERIFIKASI`.
5. Coba file >5 MB, MIME palsu, dan file non-gambar → harus ditolak dengan pesan jelas.
6. Cek `/privacy` dan tampilan mobile/tablet/desktop (tidak ada horizontal overflow).
7. Pantau pemakaian & saldo zrouter, serta Blob/rate limit di Dashboard Vercel.

## Catatan Penting

- Jangan menjalankan PM2/systemd/Nginx/reverse proxy untuk website ini di VPS.
- Jangan melakukan `git push` sebelum repository URL diberikan pengguna.
- File `.env.local` tidak pernah di-commit; gunakan Vercel Dashboard untuk kredensial production.
