'use client';

import { useEffect, useRef, useState } from 'react';
import { formatBytes, validateImageFile } from '@/lib/image-validation';

export interface SelectedImage {
  file: File;
  previewUrl: string;
  sizeLabel: string;
}

interface ImageUploaderProps {
  image: SelectedImage | null;
  onChange: (image: SelectedImage | null) => void;
  disabled?: boolean;
  error?: string | null;
  onError: (message: string | null) => void;
}

export function ImageUploader({
  image,
  onChange,
  disabled = false,
  error,
  onError,
}: ImageUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    return () => {
      if (image?.previewUrl) URL.revokeObjectURL(image.previewUrl);
    };
  }, [image?.previewUrl]);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setChecking(true);
    onError(null);
    try {
      const validation = await validateImageFile(file);
      if (!validation.ok) {
        onError(validation.error);
        return;
      }
      if (image?.previewUrl) URL.revokeObjectURL(image.previewUrl);
      onChange({
        file,
        previewUrl: URL.createObjectURL(file),
        sizeLabel: formatBytes(file.size),
      });
    } catch {
      onError('Gagal membaca file gambar. Coba pilih gambar lain.');
    } finally {
      setChecking(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  function removeImage() {
    if (image?.previewUrl) URL.revokeObjectURL(image.previewUrl);
    onChange(null);
    onError(null);
  }

  return (
    <div className="space-y-2">
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        disabled={disabled}
        onChange={(event) => void handleFile(event.target.files?.[0])}
        aria-label="Unggah satu gambar"
      />

      {!image ? (
        <div
          onDragOver={(event) => {
            event.preventDefault();
            if (!disabled) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            if (!disabled) void handleFile(event.dataTransfer.files[0]);
          }}
          className={`flex flex-col items-center justify-center rounded-xl border border-dashed px-4 py-6 text-center transition-colors ${
            dragging
              ? 'border-accent bg-teal-50/60'
              : 'border-line bg-paper/60 hover:border-accent/50'
          }`}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="mb-2 h-6 w-6 text-muted"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <circle cx="8.5" cy="9.5" r="1.5" />
            <path d="m21 16-5-5L5 20" />
          </svg>
          <p className="text-sm text-muted">
            {checking ? 'Memvalidasi gambar...' : 'Tarik gambar ke sini atau'}
          </p>
          <button
            type="button"
            disabled={disabled || checking}
            onClick={() => inputRef.current?.click()}
            className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-dark disabled:opacity-50"
          >
            Pilih Foto
          </button>
          <p className="mt-2 text-xs text-muted/70">atau tarik &amp; lepas di sini</p>
          <p className="mt-2 text-xs text-muted/80">
            Maksimal 1 foto · JPG, JPEG, PNG, WebP · maks. 5 MB
          </p>
        </div>
      ) : (
        <div className="flex items-center gap-3 rounded-xl border border-line bg-paper/60 p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={image.previewUrl}
            alt="Pratinjau gambar yang akan diperiksa"
            className="h-16 w-16 shrink-0 rounded-lg object-cover border border-line"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-ink">{image.file.name}</p>
            <p className="mt-0.5 text-xs text-muted">
              1 dari 1 foto · {image.sizeLabel} · siap diperiksa
            </p>
            <div className="mt-2 flex flex-wrap gap-3 text-xs font-medium">
              <button
                type="button"
                disabled={disabled}
                onClick={() => inputRef.current?.click()}
                className="text-accent hover:text-accent-dark disabled:opacity-50"
              >
                Ganti gambar
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={removeImage}
                className="text-red-600 hover:text-red-700 disabled:opacity-50"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {error ? (
        <p role="alert" className="text-xs font-medium text-red-600">
          {error}
        </p>
      ) : (
        <p className="text-xs text-muted">
          Status: {image ? `1 foto terpilih (${image.sizeLabel})` : 'Belum ada foto'}
        </p>
      )}
    </div>
  );
}
