'use client';

import { useState } from 'react';
import {
  CONFIDENCE_LABELS,
  VERDICT_LABELS,
  type FactCheckResult,
  type SourceReference,
  type Verdict,
} from '@/lib/contracts';

const VERDICT_STYLES: Record<Verdict, { card: string; badge: string; icon: string }> = {
  benar: {
    card: 'border-emerald-200 bg-emerald-50/60',
    badge: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    icon: '✓',
  },
  salah: {
    card: 'border-red-200 bg-red-50/60',
    badge: 'bg-red-100 text-red-900 border-red-300',
    icon: '✕',
  },
  sebagian_benar: {
    card: 'border-amber-200 bg-amber-50/60',
    badge: 'bg-amber-100 text-amber-900 border-amber-300',
    icon: '◐',
  },
  menyesatkan: {
    card: 'border-orange-200 bg-orange-50/60',
    badge: 'bg-orange-100 text-orange-900 border-orange-300',
    icon: '!',
  },
  belum_terverifikasi: {
    card: 'border-slate-200 bg-slate-50/80',
    badge: 'bg-slate-100 text-slate-800 border-slate-300',
    icon: '?',
  },
};

const OFFICIAL_DOMAINS = ['.go.id', '.ac.id', '.sch.id', '.or.id', '.mil.id'];
const CREDIBLE_HINTS = ['cekfakta', 'turnbackhoax', 'mafindo', 'factcheck', 'reuters.com', 'apnews.com'];

function isOfficialSource(source: SourceReference): boolean {
  const domain = (source.domain ?? '').toLowerCase();
  return (
    OFFICIAL_DOMAINS.some((suffix) => domain.endsWith(suffix)) ||
    CREDIBLE_HINTS.some((hint) => domain.includes(hint))
  );
}

function sortSources(sources: readonly SourceReference[]): SourceReference[] {
  return [...sources].sort((a, b) => Number(isOfficialSource(b)) - Number(isOfficialSource(a)));
}

function formatTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Jakarta',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function Section({
  id,
  title,
  children,
  className = '',
}: {
  id: string;
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section id={id} className={`border-t border-line pt-5 ${className}`}>
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
        {title}
      </h3>
      <div className="mt-2.5 text-sm leading-relaxed text-ink">{children}</div>
    </section>
  );
}

function buildSummaryText(result: FactCheckResult): string {
  const lines = [
    `AntiHoaks — ${result.verdict_label || VERDICT_LABELS[result.verdict]}`,
    `Keyakinan: ${CONFIDENCE_LABELS[result.confidence]} (${result.confidence_reason})`,
    `Klaim: ${result.claim}`,
    `Kesimpulan: ${result.summary}`,
  ];
  if (result.sources.length) {
    lines.push('Sumber:');
    result.sources.forEach((source, index) => {
      lines.push(`${index + 1}. ${source.title} — ${source.url}`);
    });
  }
  lines.push(`Diperiksa: ${formatTime(result.checked_at)} WIB`);
  return lines.join('\n');
}

export function ResultCard({
  result,
  onEditInput,
  onNewCheck,
}: {
  result: FactCheckResult;
  onEditInput: () => void;
  onNewCheck: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const style = VERDICT_STYLES[result.verdict];
  const sortedSources = sortSources(result.sources);
  const officialCount = sortedSources.filter(isOfficialSource).length;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(buildSummaryText(result));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="animate-fade-up space-y-4">
      {/* Hero verdict */}
      <div className={`rounded-2xl border p-5 shadow-sm sm:p-7 ${style.card}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-muted">
              Hasil Pemeriksaan
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2.5">
              <span
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-base font-bold tracking-wide ${style.badge}`}
              >
                <span className="text-lg leading-none" aria-hidden="true">
                  {style.icon}
                </span>
                {result.verdict_label || VERDICT_LABELS[result.verdict]}
              </span>
              <span className="rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-muted">
                Keyakinan: {CONFIDENCE_LABELS[result.confidence]}
              </span>
            </div>
          </div>
          <p className="text-xs text-muted">{formatTime(result.checked_at)} WIB</p>
        </div>

        <p className="mt-4 text-[16px] font-medium leading-relaxed text-ink sm:text-lg">
          {result.summary}
        </p>
        <p className="mt-3 text-xs leading-relaxed text-muted">
          <span className="font-semibold text-ink">Alasan keyakinan:</span>{' '}
          {result.confidence_reason}
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-black/5 pt-4 text-xs text-muted">
          <span>
            <strong className="text-ink">{result.sources.length}</strong> sumber referensi
            {officialCount > 0 ? ` (${officialCount} resmi/terpercaya)` : ''}
          </span>
          <span>
            <strong className="text-ink">{result.search_summary.queries.length}</strong> pencarian web
          </span>
          <span>{result.image_analysis ? 'Dengan analisis gambar' : 'Input teks'}</span>
        </div>
      </div>

      {/* Navigasi cepat */}
      <div className="flex flex-wrap gap-2" aria-label="Navigasi bagian hasil">
        {[
          { href: '#result-claim', label: 'Klaim' },
          { href: '#result-analysis', label: 'Analisis' },
          { href: '#result-evidence', label: 'Bukti' },
          { href: '#result-sources', label: `Sumber (${result.sources.length})` },
          { href: '#result-limitations', label: 'Keterbatasan' },
        ].map((item) => (
          <a
            key={item.href}
            href={item.href}
            className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-accent/50 hover:text-accent"
          >
            {item.label}
          </a>
        ))}
      </div>

      {/* Detail */}
      <div className="space-y-5 rounded-2xl border border-line bg-surface p-5 shadow-sm sm:p-8">
        <Section id="result-claim" title="Klaim yang Diperiksa">
          <p className="font-medium">{result.claim}</p>
        </Section>

        <Section id="result-analysis" title="Analisis">
          <p className="whitespace-pre-line">{result.analysis}</p>
        </Section>

        <Section id="result-evidence" title="Bukti Pendukung & Bertentangan">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/40 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
                Bukti Pendukung
              </p>
              {result.supporting_evidence.length ? (
                <ul className="mt-2 list-disc space-y-1.5 pl-4 text-sm">
                  {result.supporting_evidence.map((item, index) => (
                    <li key={index}>{item}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-muted">Tidak ada bukti pendukung yang ditemukan.</p>
              )}
            </div>
            <div className="rounded-xl border border-orange-200/70 bg-orange-50/40 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-orange-800">
                Bukti Bertentangan / Koreksi Konteks
              </p>
              {result.contradicting_evidence.length ? (
                <ul className="mt-2 list-disc space-y-1.5 pl-4 text-sm">
                  {result.contradicting_evidence.map((item, index) => (
                    <li key={index}>{item}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-muted">Tidak ada bukti yang bertentangan.</p>
              )}
            </div>
          </div>
        </Section>

        {result.image_analysis ? (
          <Section id="result-image" title="Analisis Gambar (Multimodal)">
            {result.image_analysis.detected_text ? (
              <p className="mb-2">
                <span className="font-medium">Teks terbaca:</span>{' '}
                {result.image_analysis.detected_text}
              </p>
            ) : null}
            {result.image_analysis.visual_context ? (
              <p className="mb-2">
                <span className="font-medium">Konteks visual:</span>{' '}
                {result.image_analysis.visual_context}
              </p>
            ) : null}
            {result.image_analysis.limitations ? (
              <p className="text-muted">
                <span className="font-medium">Keterbatasan:</span>{' '}
                {result.image_analysis.limitations}
              </p>
            ) : null}
          </Section>
        ) : null}

        <Section id="result-sources" title="Sumber Referensi">
          {sortedSources.length === 0 ? (
            <p className="text-muted">
              Tidak ada sumber eksternal yang dapat diverifikasi untuk klaim ini.
            </p>
          ) : (
            <ol className="space-y-3">
              {sortedSources.map((source, index) => {
                const official = isOfficialSource(source);
                return (
                  <li
                    key={`${source.url}-${index}`}
                    className="rounded-xl border border-line bg-paper/60 p-3.5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      {official ? (
                        <span className="rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-teal-900">
                          Resmi / Terpercaya
                        </span>
                      ) : null}
                      <span className="text-[11px] font-medium text-muted">
                        {source.domain || 'sumber web'}
                      </span>
                    </div>
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="mt-1.5 block font-medium text-accent hover:text-accent-dark hover:underline break-words"
                    >
                      {index + 1}. {source.title}
                    </a>
                    <p className="mt-1 text-xs text-muted">
                      {[source.publisher, source.published_at].filter(Boolean).join(' · ') || 'Tanggal tidak tersedia'}
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted">
                      {source.relevance}
                    </p>
                  </li>
                );
              })}
            </ol>
          )}
        </Section>

        <Section id="result-limitations" title="Keterbatasan">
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

      {/* Aksi lanjutan */}
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs leading-relaxed text-muted">
          Hasil ini dibuat oleh AI berdasarkan sumber pencarian saat pemeriksaan. Tetap
          kritis dan buka tautan sumber asli sebelum menyebarkan informasi.
        </p>
        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="rounded-lg border border-line px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:border-accent/50 hover:text-accent"
          >
            {copied ? 'Ringkasan Tersalin ✓' : 'Salin Ringkasan'}
          </button>
          <button
            type="button"
            onClick={onEditInput}
            className="rounded-lg border border-line px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:border-accent/50 hover:text-accent"
          >
            Ubah Input
          </button>
          <button
            type="button"
            onClick={onNewCheck}
            className="rounded-lg bg-ink px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-ink/85"
          >
            Pemeriksaan Baru
          </button>
        </div>
      </div>
    </div>
  );
}
