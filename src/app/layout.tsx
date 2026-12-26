import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://antihoaks.vercel.app';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: 'AntiHoaks — Periksa Fakta dengan AI dan Sumber Terpercaya',
  description:
    'Periksa klaim, berita, dan informasi viral dengan bantuan AI dan pencarian web aktual. Gratis, tanpa akun.',
  openGraph: {
    title: 'AntiHoaks — Jangan langsung percaya. Periksa dulu.',
    description:
      'Periksa klaim, berita, dan informasi viral dengan bantuan AI dan sumber terpercaya.',
    type: 'website',
    locale: 'id_ID',
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body className="min-h-screen flex flex-col">
        <header className="border-b border-line bg-paper/90 backdrop-blur-sm sticky top-0 z-20">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
            <Link
              href="/"
              className="flex items-center gap-2.5 font-semibold tracking-tight text-ink"
              aria-label="AntiHoaks — beranda"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-white shadow-sm">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  className="h-5 w-5"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 3l7 3v5c0 4.4-2.9 8.3-7 10-4.1-1.7-7-5.6-7-10V6l7-3z" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
              </span>
              <span className="text-lg">AntiHoaks</span>
            </Link>
            <nav className="flex items-center gap-5 text-sm text-muted">
              <a href="#cara-kerja" className="hover:text-ink transition-colors">
                Cara Kerja
              </a>
              <a href="#tentang" className="hidden sm:inline hover:text-ink transition-colors">
                Tentang
              </a>
              <Link href="/privacy" className="hover:text-ink transition-colors">
                Privasi
              </Link>
            </nav>
          </div>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="border-t border-line bg-surface">
          <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-semibold text-ink">AntiHoaks</p>
                <p className="mt-1 text-xs text-muted">
                  Pemeriksaan berbantuan AI. Selalu verifikasi sumber resmi sebelum menyebarkan informasi.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
                <Link href="/privacy" className="hover:text-ink transition-colors">
                  Kebijakan Privasi &amp; Disclaimer
                </Link>
                <span>© {new Date().getFullYear()} AntiHoaks</span>
              </div>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
