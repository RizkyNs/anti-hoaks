# Dokumentasi API AntiHoaks

Semua endpoint berjalan di Node.js runtime sebagai Vercel Functions. Tidak ada credential yang dikembalikan dalam respons.

## `GET /api/health`

Memeriksa ketersediaan API dan status konfigurasi layanan tanpa membocorkan nilai kredensial.

**Respons 200**
```json
{
  "status": "ok",
  "timestamp": "2026-12-26T07:00:00.000Z",
  "services": {
    "aiProvider": true,
    "webSearch": true,
    "blob": true,
    "rateLimit": false
  },
  "rateLimitMode": "disabled"
}
```

`rateLimitMode`: `upstash` | `memory-dev` | `disabled`.

---

## `POST /api/upload`

Menerbitkan URL `PUT` bertanda tangan untuk **direct client upload** ke Vercel Blob Private (tanpa mengirim file 5 MB melalui Vercel Function).

**Request**
```json
{
  "contentType": "image/png",
  "size": 1048576
}
```

| Field | Aturan |
| --- | --- |
| `contentType` | `image/jpeg` \| `image/png` \| `image/webp` |
| `size` | Integer > 0 dan ≤ 5.242.880 byte |

**Respons 200**
```json
{
  "checkId": "11111111-1111-4111-8111-111111111111",
  "pathname": "checks/11111111-1111-4111-8111-111111111111.png",
  "uploadUrl": "https://.../?vercel-blob-delegation=...",
  "token": "1798264800000.<hmac-sha256>",
  "expiresAt": 1798264800000
}
```

Browser lalu melakukan `PUT` langsung ke `uploadUrl` dengan header `Content-Type` sesuai file. URL berlaku 5 menit; blob diberi TTL 1 hari sebagai backup penghapusan.

**Error**
- `400 VALIDATION_ERROR` — MIME/ukuran tidak valid.
- `429 RATE_LIMITED` — melebihi 10 permintaan/menit per IP.
- `503 SERVICE_NOT_CONFIGURED` — Blob Private belum dikonfigurasi.

---

## `POST /api/check`

Menjalankan pemeriksaan faktual. Respons berupa **NDJSON stream** (`application/x-ndjson`) dengan event tahapan nyata diikuti satu event `result` atau `error`.

**Request**
```json
{
  "text": "Benarkah pemerintah menghapus seluruh beasiswa pada tahun 2027?",
  "image": {
    "checkId": "11111111-1111-4111-8111-111111111111",
    "pathname": "checks/11111111-1111-4111-8111-111111111111.png",
    "token": "1798264800000.<hmac-sha256>"
  }
}
```

`text` maks. 8.000 karakter; `image` opsional; minimal salah satu harus ada. `image` wajib berasal dari `/api/upload` pada deployment yang sama (diverifikasi HMAC + prefix `checks/<uuid>.<ext>` + kedaluwarsa).

**Event stream**
```json
{"type":"stage","stage":"understanding","message":"Memahami informasi dan mengidentifikasi klaim"}
{"type":"stage","stage":"searching","message":"Mencari referensi di web"}
{"type":"stage","stage":"comparing","message":"Membandingkan bukti antar-sumber"}
{"type":"stage","stage":"preparing","message":"Menyiapkan hasil pemeriksaan"}
{"type":"result","data":{ ... }}
```

Atau:

```json
{"type":"error","code":"SEARCH_FAILED","message":"Pencarian web gagal dilakukan..."}
```

**Skema `data` pada event `result`**
```json
{
  "status": "success",
  "claim": "Klaim yang diperiksa",
  "verdict": "sebagian_benar",
  "verdict_label": "SEBAGIAN BENAR",
  "confidence": "sedang",
  "confidence_reason": "Alasan tingkat keyakinan",
  "checked_at": "2026-12-26T07:00:00.000Z",
  "summary": "Kesimpulan singkat",
  "analysis": "Penjelasan lengkap",
  "supporting_evidence": ["..."],
  "contradicting_evidence": ["..."],
  "image_analysis": {
    "detected_text": "Teks pada gambar atau null",
    "visual_context": "Konteks visual atau null",
    "limitations": "Keterbatasan atau null"
  },
  "sources": [
    {
      "title": "Judul sumber",
      "publisher": "Nama penerbit atau null",
      "domain": "kemdikbud.go.id",
      "url": "https://...",
      "published_at": "2026-10-01",
      "relevance": "Alasan relevansi"
    }
  ],
  "limitations": ["Bagian yang belum terverifikasi"],
  "search_summary": {
    "queries": ["query 1"],
    "results_count": 4
  }
}
```

| Field | Nilai |
| --- | --- |
| `verdict` | `benar` \| `salah` \| `sebagian_benar` \| `menyesatkan` \| `belum_terverifikasi` |
| `confidence` | `rendah` \| `sedang` \| `tinggi` |
| `image_analysis` | Objek bila ada gambar, `null` bila tanpa gambar |
| `sources[]` | Hanya URL HTTPS publik dari hasil `web_search` Parallel Search MCP; maks. 10 |

**Error HTTP sebelum stream**
- `400 VALIDATION_ERROR`, `413` (body > 16 KB)
- `429 RATE_LIMITED` — melebihi 5 permintaan/menit per IP
- `503 SERVICE_NOT_CONFIGURED` — `ZROUTER_API_KEY` / Blob belum dikonfigurasi

**Error dalam stream**
- `AI_PROVIDER_ERROR` (termasuk saldo zrouter habis / model tidak tersedia), `SEARCH_FAILED`, `INVALID_RESPONSE`, `IMAGE_ERROR`, `TIMEOUT`, `INTERNAL_ERROR`.

Bila pencarian gagal, endpoint **tidak** mengembalikan verdict palsu.
