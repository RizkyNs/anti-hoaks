'use client';

import { STAGE_LABELS } from '@/lib/contracts';

const ORDER = ['understanding', 'searching', 'comparing', 'preparing'];

interface LoadingStepsProps {
  currentStage: string;
  uploading?: boolean;
  uploadProgress?: number | null;
  elapsedSeconds: number;
  onCancel: () => void;
}

export function LoadingSteps({
  currentStage,
  uploading = false,
  uploadProgress = null,
  elapsedSeconds,
  onCancel,
}: LoadingStepsProps) {
  const activeIndex = ORDER.indexOf(currentStage);

  return (
    <div
      role="status"
      aria-live="polite"
      className="animate-fade-up rounded-2xl border border-line bg-surface p-5 shadow-sm sm:p-7"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="relative flex h-4 w-4 items-center justify-center">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent/40" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-accent" />
          </span>
          <div>
            <p className="text-sm font-semibold text-ink">
              {uploading
                ? 'Mengunggah foto ke penyimpanan privat'
                : STAGE_LABELS[currentStage] ?? 'Memproses pemeriksaan...'}
            </p>
            <p className="mt-0.5 text-xs text-muted">
              Berjalan {elapsedSeconds} detik
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-red-300 hover:text-red-700"
        >
          Hentikan
        </button>
      </div>

      {uploading ? (
        <div className="mt-5">
          <div className="h-2 w-full overflow-hidden rounded-full bg-paper">
            {uploadProgress !== null ? (
              <div
                className="h-full rounded-full bg-accent transition-all duration-200"
                style={{ width: `${Math.min(100, Math.max(0, uploadProgress))}%` }}
              />
            ) : (
              <div className="animate-pulse-bar h-full w-full rounded-full bg-accent/60" />
            )}
          </div>
          <p className="mt-2 text-xs text-muted">
            {uploadProgress !== null
              ? `${Math.round(uploadProgress)}% terunggah`
              : 'Foto sedang dikirim langsung ke penyimpanan...'}
          </p>
        </div>
      ) : null}

      <ol className="mt-5 space-y-3 border-l border-line pl-4">
        {ORDER.map((stage, index) => {
          const done = uploading ? false : activeIndex > index;
          const active = uploading ? index === 0 : activeIndex === index;
          return (
            <li
              key={stage}
              className={`flex items-center gap-2 text-sm transition-colors ${
                active
                  ? 'font-semibold text-accent'
                  : done
                    ? 'text-ink'
                    : 'text-muted/60'
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                  done
                    ? 'bg-accent text-white'
                    : active
                      ? 'bg-accent/15 text-accent'
                      : 'bg-paper text-muted/60'
                }`}
                aria-hidden="true"
              >
                {done ? '✓' : active ? '●' : index + 1}
              </span>
              <span>{STAGE_LABELS[stage]}</span>
              {active ? (
                <span className="text-[11px] font-medium text-accent">sedang berjalan</span>
              ) : null}
            </li>
          );
        })}
      </ol>

      <p className="mt-5 text-xs text-muted">
        Tahapan di atas mengikuti proses sebenarnya di server. Foto yang diunggah
        dihapus otomatis setelah pemeriksaan selesai atau dihentikan.
      </p>
    </div>
  );
}
