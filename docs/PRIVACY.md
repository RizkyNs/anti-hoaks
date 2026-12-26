# Kebijakan Privasi & Perlindungan Data — AntiHoaks

## Prinsip

AntiHoaks tidak memerlukan akun, tidak memiliki database, dan tidak menyimpan riwayat pemeriksaan. Satu permintaan hanya diproses untuk menghasilkan satu hasil lalu selesai.

## Data yang diproses

| Data | Tujuan | Retensi |
| --- | --- | --- |
| Teks/input pengguna | Ekstraksi klaim, query pencarian, evaluasi bukti | Hanya dalam memori selama satu permintaan; tidak ditulis ke log |
| Satu gambar (opsional) | Analisis multimodal oleh SubQ Savant 1.5 | Blob privat sementara, dihapus di `finally`; TTL 1 hari sebagai backup |
| Alamat IP | Rate limiting per klien | Sementara di memory (dev) atau Upstash Redis window 1 menit (produksi) |

## Penyimpanan gambar

Gambar tidak melewati Vercel Function sebagai body 5 MB. Browser meminta URL `PUT` bertanda tangan dari `/api/upload`, lalu mengunggah langsung ke **Vercel Blob Private**. URL privat tidak dapat diakses publik; backend mengambil berkas dengan `get(pathname, { access: 'private' })`, memvalidasi HMAC, pathname, ukuran, MIME, dan magic bytes, lalu menghapusnya dengan `del(pathname)` setelah analisis (berhasil maupun gagal). TTL 1 hari melindungi bila penghapusan aktif gagal.

Tidak ada URL gambar arbitrer dari pengguna yang di-fetch oleh backend.

## Pemroses pihak ketiga

- **zrouter** — model multimodal `subq-savant-1.5`.
- **Parallel Search** — pencarian web aktual (tanpa API key pribadi).
- **Vercel Blob** — penyimpanan sementara privat.
- **Upstash Redis** (opsional) — rate limiter serverless; menerima IP untuk pembatasan laju.
- **Vercel Functions** — menjalankan kode backend di server-side.

Kredensial (`ZROUTER_API_KEY`, `BLOB_READ_WRITE_TOKEN`, `UPSTASH_*`, `UPLOAD_SIGNING_SECRET`) hanya berada di sisi server dan tidak pernah dikirim ke browser atau dicatat dalam respons API.

## Tidak dilakukan

- Tidak menyimpan teks, gambar, atau identitas pengguna secara permanen.
- Tidak membuat akun, profil, cookie pelacakan, atau riwayat.
- Tidak mencatat teks pengguna ke log secara default.
- Tidak mempublikasikan berkas hasil unggahan.

## Disclaimer AI

Hasil pemeriksaan dibuat oleh AI dari cuplikan hasil pencarian pada saat permintaan. Hasil dapat keliru, tidak lengkap, atau berubah seiring waktu. AntiHoaks bukan pengganti verifikasi sumber resmi dan bukan nasihat hukum, medis, atau finansial. Selalu periksa tautan sumber asli sebelum mengambil keputusan atau membagikan informasi.
