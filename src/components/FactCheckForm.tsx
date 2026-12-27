'use client';

import { useEffect, useRef, useState } from 'react';
import {
  factCheckResultSchema,
  streamEventSchema,
  uploadAuthorizationSchema,
  type FactCheckResult,
  type UploadAuthorization,
} from '@/lib/contracts';
import { ErrorBanner, type UiError } from './ErrorBanner';
import { ImageUploader, type SelectedImage } from './ImageUploader';
import { LoadingSteps } from './LoadingSteps';
import { ResultCard } from './ResultCard';
import { Stepper, type FlowStep } from './Stepper';

type Status = 'editing' | 'uploading' | 'checking' | 'result' | 'error';

const SAMPLE_CLAIMS = [
  {
    label: 'Klaim ilmiah',
    text: 'Benarkah air murni mendidih pada suhu sekitar 100 derajat Celsius pada tekanan 1 atmosfer di permukaan laut?',
  },
  {
    label: 'Info viral',
    text: 'Viral: "Minum kopi setiap hari pasti terkena kanker, kata dokter!" Benarkah?',
  },
  {
    label: 'Kebijakan',
    text: 'Benarkah pemerintah menghapus seluruh program beasiswa mahasiswa pada tahun 2027?',
  },
];

function errorMessageFrom(payload: unknown, fallback: string): string {
  if (
    typeof payload === 'object' &&
    payload !== null &&
    'message' in payload &&
    typeof payload.message === 'string'
  ) {
    return payload.message;
  }
  return fallback;
}

function errorCodeFrom(payload: unknown, fallback: string): string {
  if (
    typeof payload === 'object' &&
    payload !== null &&
    'code' in payload &&
    typeof payload.code === 'string'
  ) {
    return payload.code;
  }
  return fallback;
}

/** Upload presigned langsung dari browser dengan progres nyata + dukungan abort. */
function uploadDirect(
  authorization: UploadAuthorization,
  file: File,
  signal: AbortSignal,
  onProgress: (percent: number | null) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', authorization.uploadUrl);
    xhr.setRequestHeader('Content-Type', file.type);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress((event.loaded / event.total) * 100);
      } else {
        onProgress(null);
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error('Gagal mengunggah gambar ke penyimpanan. Coba lagi.'));
    };
    xhr.onerror = () =>
      reject(new Error('Koneksi upload terputus. Periksa jaringan lalu coba lagi.'));
    xhr.onabort = () => reject(new DOMException('Aborted', 'AbortError'));
    signal.addEventListener('abort', () => xhr.abort(), { once: true });
    xhr.send(file);
  });
}

export function FactCheckForm() {
  const [text, setText] = useState('');
  const [image, setImage] = useState<SelectedImage | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uiError, setUiError] = useState<UiError | null>(null);
  const [status, setStatus] = useState<Status>('editing');
  const [stage, setStage] = useState('understanding');
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [result, setResult] = useState<FactCheckResult | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const cancelledRef = useRef(false);
  const resultRef = useRef<HTMLDivElement>(null);

  const busy = status === 'uploading' || status === 'checking';
  const activeStep: FlowStep =
    status === 'result' ? 'result' : busy ? 'processing' : 'input';

  useEffect(() => {
    if (!busy) return;
    const timer = window.setInterval(() => setElapsedSeconds((prev) => prev + 1), 1000);
    return () => window.clearInterval(timer);
  }, [busy]);

  useEffect(() => {
    if (status === 'result') {
      resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [status]);

  async function uploadImage(
    selected: SelectedImage,
    signal: AbortSignal,
  ): Promise<UploadAuthorization> {
    const authResponse = await fetch('/api/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contentType: selected.file.type,
        size: selected.file.size,
      }),
      signal,
    });
    const authBody = (await authResponse.json().catch(() => null)) as unknown;
    if (!authResponse.ok) {
      throw new Error(
        errorMessageFrom(authBody, 'Layanan penyimpanan gambar belum tersedia.'),
      );
    }
    const parsedAuth = uploadAuthorizationSchema.safeParse(authBody);
    if (!parsedAuth.success) {
      throw new Error('Respons otorisasi upload tidak valid.');
    }
    await uploadDirect(parsedAuth.data, selected.file, signal, setUploadProgress);
    return parsedAuth.data;
  }

  async function runCheck() {
    setUiError(null);
    setUploadError(null);

    if (!text.trim() && !image) {
      setUiError({
        code: 'VALIDATION_ERROR',
        message: 'Masukkan teks atau unggah satu gambar terlebih dahulu.',
      });
      return;
    }
    if (text.trim().length > 8000) {
      setUiError({
        code: 'VALIDATION_ERROR',
        message: 'Teks terlalu panjang. Maksimal 8.000 karakter.',
      });
      return;
    }

    cancelledRef.current = false;
    setElapsedSeconds(0);
    const controller = new AbortController();
    abortRef.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 90000);

    try {
      let imageRef:
        | { checkId: string; pathname: string; token: string }
        | undefined;

      if (image) {
        setStatus('uploading');
        setUploadProgress(null);
        const auth = await uploadImage(image, controller.signal);
        imageRef = {
          checkId: auth.checkId,
          pathname: auth.pathname,
          token: auth.token,
        };
      }

      setStatus('checking');
      setStage('understanding');
      const response = await fetch('/api/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text.trim(), image: imageRef }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        const payload = (await response.json().catch(() => null)) as unknown;
        throw {
          code: errorCodeFrom(payload, 'INTERNAL_ERROR'),
          message: errorMessageFrom(payload, 'Pemeriksaan gagal. Silakan coba beberapa saat lagi.'),
        } satisfies UiError;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finalResult: FactCheckResult | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.trim()) continue;
          let raw: unknown;
          try {
            raw = JSON.parse(line);
          } catch {
            continue;
          }
          const event = streamEventSchema.safeParse(raw);
          if (!event.success) continue;
          if (event.data.type === 'stage') {
            setStage(event.data.stage);
          } else if (event.data.type === 'error') {
            throw { code: event.data.code, message: event.data.message } satisfies UiError;
          } else if (event.data.type === 'result') {
            finalResult = event.data.data;
          }
        }
      }

      if (!finalResult && buffer.trim()) {
        const validated = factCheckResultSchema.safeParse(JSON.parse(buffer));
        if (validated.success) finalResult = validated.data;
      }
      if (!finalResult) {
        throw {
          code: 'INVALID_RESPONSE',
          message: 'Hasil pemeriksaan tidak lengkap. Silakan coba lagi.',
        } satisfies UiError;
      }

      setResult(finalResult);
      setStatus('result');
    } catch (error) {
      if (cancelledRef.current || (error instanceof DOMException && error.name === 'AbortError')) {
        setStatus('editing');
        return;
      }
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        'message' in error &&
        typeof error.code === 'string' &&
        typeof error.message === 'string'
      ) {
        setUiError({ code: error.code, message: error.message });
      } else {
        setUiError({
          code: 'INTERNAL_ERROR',
          message: 'Terjadi kesalahan. Silakan coba lagi.',
        });
      }
      setStatus('error');
    } finally {
      window.clearTimeout(timeout);
      abortRef.current = null;
      setUploadProgress(null);
    }
  }

  function handleCancel() {
    cancelledRef.current = true;
    abortRef.current?.abort();
    setElapsedSeconds(0);
    setStatus('editing');
    setUiError(null);
  }

  function handleEditInput() {
    setStatus('editing');
    setUiError(null);
  }

  function handleReset() {
    cancelledRef.current = true;
    abortRef.current?.abort();
    if (image?.previewUrl) URL.revokeObjectURL(image.previewUrl);
    setText('');
    setImage(null);
    setUploadError(null);
    setUiError(null);
    setResult(null);
    setStatus('editing');
  }

  return (
    <div>
      <Stepper active={activeStep} />

      {busy ? (
        <LoadingSteps
          currentStage={stage}
          uploading={status === 'uploading'}
          uploadProgress={uploadProgress}
          elapsedSeconds={elapsedSeconds}
          onCancel={handleCancel}
        />
      ) : status === 'result' && result ? (
        <div ref={resultRef} className="animate-fade-up space-y-4">
          <details className="rounded-xl border border-line bg-surface px-4 py-3 text-sm">
            <summary className="cursor-pointer font-medium text-ink">
              Input yang diperiksa {image ? '(teks + 1 foto)' : '(teks)'}
              <span className="ml-2 text-xs font-normal text-accent">Ubah &amp; periksa lagi</span>
            </summary>
            <div className="mt-3 space-y-2 border-t border-line pt-3 text-xs text-muted">
              {text.trim() ? <p className="whitespace-pre-line text-ink">{text.trim()}</p> : null}
              {image ? (
                <div className="flex items-center gap-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={image.previewUrl}
                    alt="Foto yang diperiksa"
                    className="h-12 w-12 rounded-lg border border-line object-cover"
                  />
                  <span>
                    {image.file.name} · {image.sizeLabel}
                  </span>
                </div>
              ) : null}
              <button
                type="button"
                onClick={handleEditInput}
                className="font-semibold text-accent hover:text-accent-dark"
              >
                Buka form dengan input ini →
              </button>
            </div>
          </details>
          <ResultCard
            result={result}
            onEditInput={handleEditInput}
            onNewCheck={handleReset}
          />
        </div>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void runCheck();
          }}
          className="rounded-2xl border border-line bg-surface p-5 shadow-sm sm:p-8"
        >
          {uiError ? (
            <ErrorBanner
              error={uiError}
              onRetry={() => void runCheck()}
              onEdit={() => {
                setUiError(null);
                document.getElementById('check-input')?.focus();
              }}
            />
          ) : null}

          <div className="flex items-center justify-between gap-3">
            <label htmlFor="check-input" className="text-sm font-semibold text-ink">
              Informasi yang ingin diperiksa
            </label>
            <span className="text-xs text-muted">
              {text.length.toLocaleString('id-ID')} / 8.000
            </span>
          </div>
          <textarea
            id="check-input"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              if (uiError?.code === 'VALIDATION_ERROR') setUiError(null);
            }}
            rows={5}
            maxLength={8000}
            placeholder="Masukkan berita, klaim, atau informasi yang ingin kamu periksa..."
            className="mt-2.5 w-full resize-y rounded-xl border border-line bg-paper/50 p-4 text-[15px] leading-relaxed text-ink placeholder:text-muted/60 focus:border-accent focus:bg-surface focus:outline-none focus:ring-2 focus:ring-accent/15"
          />

          {!text.trim() && !image ? (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs text-muted">Coba contoh:</span>
              {SAMPLE_CLAIMS.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => {
                    setText(sample.text);
                    setUiError(null);
                    document.getElementById('check-input')?.focus();
                  }}
                  className="rounded-full border border-line bg-paper px-3 py-1 text-xs font-medium text-muted transition-colors hover:border-accent/50 hover:text-accent"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          ) : null}

          <div className="mt-5">
            <p className="mb-2 text-sm font-medium text-ink">
              Lampirkan gambar <span className="font-normal text-muted">(opsional)</span>
            </p>
            <ImageUploader
              image={image}
              onChange={setImage}
              error={uploadError}
              onError={setUploadError}
            />
          </div>

          <div className="sticky bottom-0 z-10 -mx-5 mt-6 flex flex-col gap-3 border-t border-line bg-surface/95 px-5 py-3 backdrop-blur-sm sm:static sm:mx-0 sm:flex-row sm:items-center sm:justify-between sm:border-0 sm:bg-transparent sm:p-0">
            <p className="text-xs text-muted">
              Teks saja, foto saja, atau keduanya · tanpa akun · foto dihapus setelah diperiksa
            </p>
            <button
              type="submit"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-accent px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-accent-dark focus:outline-none focus:ring-2 focus:ring-accent/40"
            >
              Periksa Fakta
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="h-4 w-4"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M5 12h14m-6-6 6 6-6 6" />
              </svg>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
