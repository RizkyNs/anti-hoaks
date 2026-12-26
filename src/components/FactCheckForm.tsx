'use client';

import { useRef, useState } from 'react';
import {
  factCheckResultSchema,
  streamEventSchema,
  uploadAuthorizationSchema,
  type FactCheckResult,
} from '@/lib/contracts';
import { ImageUploader, type SelectedImage } from './ImageUploader';
import { LoadingSteps } from './LoadingSteps';
import { ResultCard } from './ResultCard';

type Status = 'idle' | 'uploading' | 'checking' | 'done';

export function FactCheckForm() {
  const [text, setText] = useState('');
  const [image, setImage] = useState<SelectedImage | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>('idle');
  const [stage, setStage] = useState('understanding');
  const [result, setResult] = useState<FactCheckResult | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const busy = status === 'uploading' || status === 'checking';

  async function uploadImage(selected: SelectedImage) {
    const authResponse = await fetch('/api/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contentType: selected.file.type,
        size: selected.file.size,
      }),
    });
    const authBody = (await authResponse.json().catch(() => null)) as unknown;
    if (!authResponse.ok) {
      const message =
        typeof authBody === 'object' &&
        authBody !== null &&
        'message' in authBody &&
        typeof authBody.message === 'string'
          ? authBody.message
          : 'Layanan penyimpanan gambar belum tersedia.';
      throw new Error(message);
    }

    const parsedAuth = uploadAuthorizationSchema.safeParse(authBody);
    if (!parsedAuth.success) {
      throw new Error('Respons otorisasi upload tidak valid.');
    }

    const putResponse = await fetch(parsedAuth.data.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': selected.file.type },
      body: selected.file,
    });
    if (!putResponse.ok) {
      throw new Error('Gagal mengunggah gambar ke penyimpanan. Coba lagi.');
    }
    return parsedAuth.data;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    if (!text.trim() && !image) {
      setFormError('Masukkan teks atau unggah satu gambar terlebih dahulu.');
      return;
    }
    if (text.trim().length > 8000) {
      setFormError('Teks terlalu panjang. Maksimal 8.000 karakter.');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 90000);

    try {
      let imageRef:
        | { checkId: string; pathname: string; token: string }
        | undefined;

      if (image) {
        setStatus('uploading');
        const auth = await uploadImage(image);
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
        const message =
          typeof payload === 'object' &&
          payload !== null &&
          'message' in payload &&
          typeof payload.message === 'string'
            ? payload.message
            : 'Pemeriksaan gagal. Silakan coba beberapa saat lagi.';
        throw new Error(message);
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
            throw new Error(event.data.message);
          } else if (event.data.type === 'result') {
            finalResult = event.data.data;
          }
        }
      }

      if (!finalResult) {
        const validated = factCheckResultSchema.safeParse(
          buffer.trim() ? JSON.parse(buffer) : null,
        );
        if (validated.success) finalResult = validated.data;
      }

      if (!finalResult) {
        throw new Error('Hasil pemeriksaan tidak lengkap. Silakan coba lagi.');
      }

      setResult(finalResult);
      setStatus('done');
    } catch (error) {
      const message =
        error instanceof DOMException && error.name === 'AbortError'
          ? 'Waktu pemeriksaan habis. Coba dengan input yang lebih singkat.'
          : error instanceof Error
            ? error.message
            : 'Terjadi kesalahan. Silakan coba lagi.';
      setFormError(message);
      setStatus('idle');
    } finally {
      window.clearTimeout(timeout);
      abortRef.current = null;
    }
  }

  function handleReset() {
    abortRef.current?.abort();
    setText('');
    setImage(null);
    setUploadError(null);
    setFormError(null);
    setResult(null);
    setStatus('idle');
  }

  return (
    <div>
      {status === 'checking' ? (
        <LoadingSteps currentStage={stage} />
      ) : result && status === 'done' ? (
        <ResultCard result={result} onReset={handleReset} />
      ) : (
        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="rounded-2xl border border-line bg-surface p-5 shadow-sm sm:p-8"
        >
          <div className="flex items-center justify-between gap-3">
            <label
              htmlFor="check-input"
              className="text-sm font-semibold text-ink"
            >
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
              if (formError) setFormError(null);
            }}
            disabled={busy}
            rows={5}
            maxLength={8000}
            placeholder="Masukkan berita, klaim, atau informasi yang ingin kamu periksa..."
            className="mt-2.5 w-full resize-y rounded-xl border border-line bg-paper/50 p-4 text-[15px] leading-relaxed text-ink placeholder:text-muted/60 focus:border-accent focus:bg-surface focus:outline-none focus:ring-2 focus:ring-accent/15 disabled:opacity-60"
          />

          <div className="mt-5">
            <p className="mb-2 text-sm font-medium text-ink">
              Lampirkan gambar <span className="font-normal text-muted">(opsional)</span>
            </p>
            <ImageUploader
              image={image}
              onChange={setImage}
              disabled={busy}
              error={uploadError}
              onError={setUploadError}
            />
          </div>

          {formError ? (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              {formError}
            </div>
          ) : null}

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-muted">
              Tanpa akun · tanpa riwayat · foto dihapus setelah diperiksa
            </p>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-accent-dark focus:outline-none focus:ring-2 focus:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {status === 'uploading'
                ? 'Mengunggah gambar...'
                : 'Periksa Fakta'}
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
