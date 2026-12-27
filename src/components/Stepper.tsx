'use client';

export type FlowStep = 'input' | 'processing' | 'result';

const STEPS: Array<{ id: FlowStep; label: string }> = [
  { id: 'input', label: 'Masukkan informasi' },
  { id: 'processing', label: 'Pemeriksaan' },
  { id: 'result', label: 'Hasil & bukti' },
];

export function Stepper({ active }: { active: FlowStep }) {
  const activeIndex = STEPS.findIndex((step) => step.id === active);

  return (
    <nav aria-label="Tahapan pemeriksaan" className="mb-4">
      <ol className="flex items-center gap-1.5 sm:gap-3">
        {STEPS.map((step, index) => {
          const done = index < activeIndex;
          const current = index === activeIndex;
          return (
            <li key={step.id} className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-3">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors ${
                    done
                      ? 'bg-accent text-white'
                      : current
                        ? 'bg-accent text-white ring-4 ring-accent/15'
                        : 'border border-line bg-surface text-muted/70'
                  }`}
                  aria-current={current ? 'step' : undefined}
                >
                  {done ? '✓' : index + 1}
                </span>
                <span
                  className={`truncate text-xs font-medium sm:text-sm ${
                    current ? 'text-ink' : done ? 'text-muted' : 'text-muted/60'
                  }`}
                >
                  {step.label}
                </span>
              </div>
              {index < STEPS.length - 1 ? (
                <span
                  className={`h-px flex-1 ${done ? 'bg-accent/60' : 'bg-line'}`}
                  aria-hidden="true"
                />
              ) : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
