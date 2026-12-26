'use client';

import { STAGE_LABELS } from '@/lib/contracts';

const ORDER = ['understanding', 'searching', 'comparing', 'preparing'];

interface LoadingStepsProps {
  currentStage: string;
}

export function LoadingSteps({ currentStage }: LoadingStepsProps) {
  const activeIndex = ORDER.indexOf(currentStage);

  return (
    <div
      role="status"
      aria-live="polite"
      className="animate-fade-up rounded-2xl border border-line bg-surface p-5 shadow-sm sm:p-7"
    >
      <div className="flex items-center gap-3">
        <span className="relative flex h-4 w-4 items-center justify-center">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent/40" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-accent" />
        </span>
        <p className="text-sm font-semibold text-ink">
          {STAGE_LABELS[currentStage] ?? 'Memproses pemeriksaan...'}
        </p>
      </div>
      <ol className="mt-5 space-y-2.5 border-l border-line pl-4">
        {ORDER.map((stage, index) => {
          const done = activeIndex > index;
          const active = activeIndex === index;
          return (
            <li
              key={stage}
              className={`text-sm transition-colors ${
                active
                  ? 'font-medium text-accent'
                  : done
                    ? 'text-ink'
                    : 'text-muted/60'
              }`}
            >
              <span className="mr-2" aria-hidden="true">
                {done ? '✓' : active ? '•' : '○'}
              </span>
              {STAGE_LABELS[stage]}
            </li>
          );
        })}
      </ol>
      <p className="mt-4 text-xs text-muted">
        Proses ini menggunakan pencarian web aktual dan dapat memakan waktu beberapa detik.
      </p>
    </div>
  );
}
