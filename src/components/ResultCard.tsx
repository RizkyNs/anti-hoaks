'use client';

import {
  CONFIDENCE_LABELS,
  VERDICT_LABELS,
  type FactCheckResult,
  type Verdict,
} from '@/lib/contracts';

const VERDICT_STYLES: Record<Verdict, string> = {
  benar: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  salah: 'bg-red-50 text-red-800 border-red-200',
  sebagian_benar: 'bg-amber-50 text-amber-800 border-amber-200',
  menyesatkan: 'bg-orange-50 text-orange-800 border-orange-200',
  belum_terverifikasi: 'bg-slate-100 text-slate-700 border-slate-300',
};

function formatTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      dateStyle: 'long',
      timeStyle: 'short',
      timeZone: 'Asia/Jakarta',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="border-t border-line pt-5">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
        {title}
      </h3>
      <div className="mt-2.5 text-sm leading-relaxed text-ink">{children}</div>
    </section>
  );
}

export function ResultCard({
  result,
  onReset,
}: {
  result: FactCheckResult;
  onReset: () => void;
}) {
  return (
    <div className="animate-fade-up space-y-5">
      <div className="rounded-2xl border border-line bg-surface p-5 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-muted">
              Hasil Pemeriksaan
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2.5">
              <span
                className={`inline-flex rounded-full border px-3.5 py-1 text-sm font-bold tracking-wide ${
                  VERDICT_STYLES[result.verdict]
                }`}
              >
                {result.verdict_label || VERDICT_LABELS[result.verdict]}
              </span>
              <span className="rounded-full bg-paper px-3 py-1 text-xs font-medium text-muted border border-line">
                Keyakinan: {CONFIDENCE_LABELS[result.confidence]}
              </span>
            </div>
          </div>
          <p className="text-xs text-muted">
            Diperiksa {formatTime(result.checked_at)} WIB
          </p>
        </div>

        <p className="mt-4 text-xs text-muted">
          <span className="font-medium text-ink">Alasan keyakinan:</span>{' '}
          {result.confidence_reason}
        </p>

        <div className="mt-6 space-y-5">
          <Section title="Klaim yang Diperiksa">
            <p className="font-medium">{result.claim}</p>
          </Section>

          <Section title="Kesimpulan">
            <p className="text-[15px] font-medium leading-relaxed text-ink">
              {result.summary}
            </p>
          </Section>

          <Section title="Analisis">
            <p className="whitespace-pre-line">{result.analysis}</p>
          </Section>

          {result.supporting_evidence.length > 0 && (
            <Section title="Bukti Pendukung">
              <ul className="list-disc space-y-1.5 pl-5">
                {result.supporting_evidence.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            </Section>
          )}

          {result.contradicting_evidence.length > 0 && (
            <Section title="Bukti Bertentangan / Koreksi Konteks">
              <ul className="list-disc space-y-1.5 pl-5">
                {result.contradicting_evidence.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            </Section>
          )}

          {result.image_analysis && (
            <Section title="Analisis Gambar (Multimodal)">
              {result.image_analysis.detected_text && (
                <p className="mb-2">
                  <span className="font-medium">Teks terbaca:</span>{' '}
                  {result.image_analysis.detected_text}
                </p>
              )}
              {result.image_analysis.visual_context && (
                <p className="mb-2">
                  <span className="font-medium">Konteks visual:</span>{' '}
                  {result.image_analysis.visual_context}
                </p>
              )}
              {result.image_analysis.limitations && (
                <p className="text-muted">
                  <span className="font-medium">Keterbatasan:</span>{' '}
                  {result.image_analysis.limitations}
                </p>
              )}
            </Section>
          )}

          <Section title="Sumber Referensi">
            {result.sources.length === 0 ? (
              <p className="text-muted">
                Tidak ada sumber eksternal yang dapat diverifikasi untuk klaim ini.
              </p>
            ) : (
              <ol className="space-y-3">
                {result.sources.map((source, index) => (
                  <li
                    key={`${source.url}-${index}`}
                    className="rounded-xl border border-line bg-paper/60 p-3.5"
                  >
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="font-medium text-accent hover:text-accent-dark hover:underline break-words"
                    >
                      {index + 1}. {source.title}
                    </a>
                    <p className="mt-1 text-xs text-muted">
                      {[source.publisher, source.domain, source.published_at]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted">
                      {source.relevance}
                    </p>
                  </li>
                ))}
              </ol>
            )}
            <p className="mt-3 text-xs text-muted">
              {result.search_summary.results_count} hasil dari{' '}
              {result.search_summary.queries.length} pencarian web aktual.
            </p>
          </Section>

          <Section title="Keterbatasan">
            {result.limitations.length === 0 ? (
              <p className="text-muted">Tidak ada catatan keterbatasan tambahan.</p>
            ) : (
              <ul className="list-disc space-y-1.5 pl-5 text-muted">
                {result.limitations.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-5 py-4">
        <p className="text-xs text-muted">
          Hasil ini dibuat oleh AI berdasarkan sumber pencarian saat pemeriksaan.
          Tetap kritis dan cek sumber resmi untuk keputusan penting.
        </p>
        <button
          type="button"
          onClick={onReset}
          className="shrink-0 rounded-lg bg-ink px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-ink/85"
        >
          Periksa informasi baru
        </button>
      </div>
    </div>
  );
}
