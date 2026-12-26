import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Kebijakan Privasi & Disclaimer — AntiHoaks',
  description:
    'Bagaimana AntiHoaks memproses teks dan gambar, serta batasan penggunaan hasil pemeriksaan AI.',
};

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
      <Link
        href="/"
        className="text-sm font-medium text-accent hover:text-accent-dark"
      >
        ← Kembali ke beranda
      </Link>
      <h1 className="mt-6 text-3xl font-bold tracking-tight text-ink">
        Kebijakan Privasi &amp; Disclaimer
      </h1>
      <p className="mt-3 text-sm text-muted">
        AntiHoaks dirancang untuk pemeriksaan informasi tanpa akun dan tanpa
        penyimpanan riwayat.
      </p>

      <div className="mt-10 space-y-8 text-sm leading-relaxed text-ink">
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Data yang diproses</h2>
          <p className="text-muted">
            Saat kamu menggunakan kolom pemeriksaan, teks dan (jika dilampirkan)
            satu gambar dikirim ke backend untuk dianalisis oleh model AI SubQ
            Savant 1.5 melalui zrouter dan dibandingkan dengan hasil pencarian
            web aktual (Parallel Search). Alamat IP digunakan semata-mata untuk
            pembatasan laju permintaan (rate limiting).
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Apa yang tidak kami simpan</h2>
          <ul className="list-disc space-y-1.5 pl-5 text-muted">
            <li>Tidak ada akun, registrasi, atau profil pengguna.</li>
            <li>Tidak ada database riwayat pemeriksaan.</li>
            <li>Tidak ada pencatatan teks pengguna dalam log secara default.</li>
            <li>Gambar tidak dipublikasikan dan tidak disimpan permanen.</li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Penyimpanan gambar sementara</h2>
          <p className="text-muted">
            Gambar diunggah langsung dari browser ke Vercel Blob Private
            menggunakan URL bertanda tangan yang berlaku singkat. Backend
            mengambil berkas tersebut dengan autentikasi, menganalisisnya secara
            multimodal, lalu menghapusnya segera setelah proses selesai. Sebagai
            perlindungan tambahan apabila penghapusan gagal, berkas diberi masa
            kedaluwarsa otomatis (TTL).
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Pihak ketiga</h2>
          <p className="text-muted">
            Pemrosesan model dijalankan melalui zrouter, pencarian web melalui
            Parallel Search, dan penyimpanan sementara memakai Vercel Blob. Jika rate
            limiting eksternal diaktifkan, Upstash menerima IP untuk keperluan
            pembatasan permintaan. Kredensial layanan ini hanya berada di sisi
            server.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Disclaimer penggunaan AI</h2>
          <p className="text-muted">
            Hasil AntiHoaks dibuat oleh AI berdasarkan cuplikan sumber pencarian
            pada saat pemeriksaan dan dapat keliru atau ketinggalan zaman.
            Verdict, tingkat keyakinan, dan daftar sumber bersifat pembantu,
            bukan keputusan final atau nasihat hukum, medis, maupun finansial.
            Selalu buka tautan sumber asli dan periksa dokumen resmi sebelum
            mengambil tindakan atau menyebarkan kembali suatu informasi.
          </p>
        </section>
      </div>
    </div>
  );
}
