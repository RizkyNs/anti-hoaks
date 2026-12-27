'use client';

export interface UiError {
  code: string;
  message: string;
}

interface CategorizedError {
  title: string;
  hint: string;
  action: 'retry' | 'wait' | 'edit';
}

function categorize(code: string): CategorizedError {
  switch (code) {
    case 'VALIDATION_ERROR':
      return {
        title: 'Input perlu diperbaiki',
        hint: 'Pastikan ada teks atau satu gambar JPG/PNG/WebP berukuran maksimal 5 MB.',
        action: 'edit',
      };
    case 'RATE_LIMITED':
      return {
        title: 'Terlalu banyak permintaan',
        hint: 'Tunggu sekitar 1 menit sebelum mencoba kembali.',
        action: 'wait',
      };
    case 'SERVICE_NOT_CONFIGURED':
      return {
        title: 'Layanan belum siap',
        hint: 'Kredensial layanan AI atau penyimpanan belum tersedia pada deployment ini.',
        action: 'wait',
      };
    case 'AI_PROVIDER_ERROR':
      return {
        title: 'Layanan AI tidak dapat memproses',
        hint: 'Penyedia AI sedang sibuk atau saldo layanan habis. Coba beberapa saat lagi.',
        action: 'wait',
      };
    case 'SEARCH_FAILED':
      return {
        title: 'Pencarian web gagal',
        hint: 'Kami tidak menampilkan kesimpulan tanpa bukti aktual. Silakan coba lagi.',
        action: 'retry',
      };
    case 'IMAGE_ERROR':
      return {
        title: 'Gambar tidak dapat diproses',
        hint: 'Coba ganti gambar atau hapus lampiran lalu periksa kembali.',
        action: 'edit',
      };
    case 'TIMEOUT':
      return {
        title: 'Waktu pemeriksaan habis',
        hint: 'Coba dengan teks yang lebih singkat atau ulangi beberapa saat lagi.',
        action: 'retry',
      };
    default:
      return {
        title: 'Pemeriksaan belum berhasil',
        hint: 'Terjadi kendala sementara. Input kamu tetap aman, silakan coba lagi.',
        action: 'retry',
      };
  }
}

export function ErrorBanner({
  error,
  onRetry,
  onEdit,
}: {
  error: UiError;
  onRetry: () => void;
  onEdit: () => void;
}) {
  const info = categorize(error.code);

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="animate-fade-up mb-5 rounded-xl border border-red-200 bg-red-50/80 p-4"
    >
      <div className="flex items-start gap-3">
        <span
          className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-100 text-sm font-bold text-red-700"
          aria-hidden="true"
        >
          !
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-red-900">{info.title}</p>
          <p className="mt-1 text-sm leading-relaxed text-red-800">{error.message}</p>
          <p className="mt-1 text-xs text-red-700/80">{info.hint}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {info.action !== 'edit' ? (
              <button
                type="button"
                onClick={onRetry}
                className="rounded-lg bg-red-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-800"
              >
                {info.action === 'wait' ? 'Coba Lagi' : 'Ulangi Pemeriksaan'}
              </button>
            ) : null}
            {info.action !== 'wait' ? (
              <button
                type="button"
                onClick={onEdit}
                className="rounded-lg border border-red-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-50"
              >
                Perbaiki Input
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
