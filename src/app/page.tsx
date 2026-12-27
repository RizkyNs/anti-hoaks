import { FactCheckForm } from '@/components/FactCheckForm';

const STEPS = [
  {
    number: '01',
    title: 'Masukkan informasi',
    description:
      'Tempel klaim, berita, atau percakapan; bisa juga tambahkan satu foto. Tidak perlu akun.',
  },
  {
    number: '02',
    title: 'AI mencari bukti',
    description:
      'Model AI mengidentifikasi klaim lalu menjalankan pencarian web aktual dari sumber publik.',
  },
  {
    number: '03',
    title: 'Baca hasilnya',
    description:
      'Lihat verdict, keyakinan, analisis, bukti pendukung, bukti bertentangan, dan sumber yang dapat diklik.',
  },
];

export default function HomePage() {
  return (
    <>
      <section className="mx-auto max-w-3xl px-4 pt-12 pb-10 sm:px-6 sm:pt-20 sm:pb-14">
        <div className="text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-muted">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            AI Fact Checker · Bahasa Indonesia
          </span>
          <h1 className="mt-6 text-3xl font-bold tracking-tight text-ink sm:text-5xl sm:leading-[1.12]">
            Jangan langsung percaya.
            <br />
            <span className="text-accent">Periksa dulu.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
            Periksa klaim, berita, dan informasi viral dengan bantuan AI dan
            sumber terpercaya.
          </p>
        </div>

        <div id="periksa" className="mt-10">
          <FactCheckForm />
        </div>
      </section>

      <section
        id="cara-kerja"
        className="border-t border-line bg-surface py-14 sm:py-20"
      >
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <p className="text-xs font-semibold uppercase tracking-widest text-accent">
            Cara Kerja
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Tiga langkah menuju informasi yang lebih jelas
          </h2>
          <div className="mt-8 grid gap-5 sm:grid-cols-3">
            {STEPS.map((step) => (
              <div
                key={step.number}
                className="rounded-2xl border border-line bg-paper/50 p-5"
              >
                <span className="text-xs font-bold text-accent">{step.number}</span>
                <h3 className="mt-3 text-base font-semibold text-ink">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  {step.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="tentang" className="mx-auto max-w-5xl px-4 py-14 sm:px-6 sm:py-20">
        <div className="grid gap-8 md:grid-cols-2 md:items-start">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-accent">
              Tentang AntiHoaks
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              Bukan penghakiman, melainkan jejak bukti
            </h2>
          </div>
          <div className="space-y-3 text-sm leading-relaxed text-muted">
            <p>
              AntiHoaks memadukan model AI multimodal (SubQ Savant 1.5 via
              zrouter) dengan pencarian web aktual (Parallel Search). Setiap
              verdict disusun dari sumber yang benar-benar ditemukan saat
              pemeriksaan — bukan dari ingatan model atau tautan rekaan.
            </p>
            <p>
              Hasil dibagi menjadi lima kategori: Benar, Salah, Sebagian Benar,
              Menyesatkan, dan Belum Terverifikasi. Bila bukti belum cukup,
              sistem akan mengatakan demikian, bukan memaksakan kesimpulan.
            </p>
            <p>
              Kami tidak menyimpan riwayat pemeriksaan, tidak meminta akun, dan
              menghapus gambar sementara setelah proses selesai. Baca{' '}
              <a href="/privacy" className="font-medium text-accent hover:underline">
                kebijakan privasi
              </a>{' '}
              untuk detailnya.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
