import { z } from 'zod';

export const MAX_TEXT_LENGTH = 8000;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_QUERIES = 3;
export const MAX_SOURCES = 10;

export const ALLOWED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export type AllowedImageType = (typeof ALLOWED_IMAGE_TYPES)[number];

export const VERDICTS = [
  'benar',
  'salah',
  'sebagian_benar',
  'menyesatkan',
  'belum_terverifikasi',
] as const;

export type Verdict = (typeof VERDICTS)[number];

export const VERDICT_LABELS: Record<Verdict, string> = {
  benar: 'BENAR',
  salah: 'SALAH',
  sebagian_benar: 'SEBAGIAN BENAR',
  menyesatkan: 'MENYESATKAN',
  belum_terverifikasi: 'BELUM TERVERIFIKASI',
};

export const CONFIDENCES = ['rendah', 'sedang', 'tinggi'] as const;
export type Confidence = (typeof CONFIDENCES)[number];

export const CONFIDENCE_LABELS: Record<Confidence, string> = {
  rendah: 'Rendah',
  sedang: 'Sedang',
  tinggi: 'Tinggi',
};

export const imageReferenceSchema = z.object({
  checkId: z.string().uuid(),
  pathname: z.string().min(1).max(200),
  token: z.string().min(16).max(512),
});

export type ImageReference = z.infer<typeof imageReferenceSchema>;

export const checkRequestSchema = z
  .object({
    text: z.string().trim().max(MAX_TEXT_LENGTH).optional().default(''),
    image: imageReferenceSchema.optional(),
  })
  .refine((value) => value.text.length > 0 || value.image !== undefined, {
    message: 'Masukkan teks atau unggah satu gambar terlebih dahulu.',
  });

export type CheckRequest = z.infer<typeof checkRequestSchema>;

export const uploadRequestSchema = z.object({
  contentType: z.enum(ALLOWED_IMAGE_TYPES),
  size: z.number().int().positive().max(MAX_IMAGE_BYTES),
});

export type UploadRequest = z.infer<typeof uploadRequestSchema>;

export const uploadAuthorizationSchema = z.object({
  checkId: z.string().uuid(),
  pathname: z.string(),
  uploadUrl: z.string().url(),
  token: z.string(),
  expiresAt: z.number().int(),
});

export type UploadAuthorization = z.infer<typeof uploadAuthorizationSchema>;

export const sourceSchema = z.object({
  title: z.string(),
  publisher: z.string().nullable(),
  domain: z.string().nullable(),
  url: z.string().url(),
  published_at: z.string().nullable(),
  relevance: z.string(),
});

export type SourceReference = z.infer<typeof sourceSchema>;

export const imageAnalysisSchema = z.object({
  detected_text: z.string().nullable(),
  visual_context: z.string().nullable(),
  limitations: z.string().nullable(),
});

export type ImageAnalysis = z.infer<typeof imageAnalysisSchema>;

export const factCheckResultSchema = z.object({
  status: z.literal('success'),
  claim: z.string(),
  verdict: z.enum(VERDICTS),
  verdict_label: z.string(),
  confidence: z.enum(CONFIDENCES),
  confidence_reason: z.string(),
  checked_at: z.string(),
  summary: z.string(),
  analysis: z.string(),
  supporting_evidence: z.array(z.string()),
  contradicting_evidence: z.array(z.string()),
  image_analysis: imageAnalysisSchema.nullable(),
  sources: z.array(sourceSchema),
  limitations: z.array(z.string()),
  search_summary: z.object({
    queries: z.array(z.string()),
    results_count: z.number().int().nonnegative(),
  }),
});

export type FactCheckResult = z.infer<typeof factCheckResultSchema>;

export const streamEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('stage'), stage: z.string(), message: z.string() }),
  z.object({ type: z.literal('result'), data: factCheckResultSchema }),
  z.object({ type: z.literal('error'), code: z.string(), message: z.string() }),
]);

export type StreamEvent = z.infer<typeof streamEventSchema>;

export const STAGE_LABELS: Record<string, string> = {
  understanding: 'Memahami informasi dan mengidentifikasi klaim',
  searching: 'Mencari referensi di web',
  comparing: 'Membandingkan bukti antar-sumber',
  preparing: 'Menyiapkan hasil pemeriksaan',
};
