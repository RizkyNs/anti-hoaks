import { createGateway, gateway } from 'ai';
import { AI_MODEL, LIMITS, hasAiGatewayCredential } from '@/lib/config';
import { AppError, ERROR_MESSAGES } from '@/lib/errors';

/**
 * Pratinstansi gateway hanya bila API key tersedia. Saat berjalan di Vercel
 * tanpa API key, SDK memakai OIDC otomatis dari `gateway` bawaan.
 */
export const aiGateway = process.env.AI_GATEWAY_API_KEY
  ? createGateway({ apiKey: process.env.AI_GATEWAY_API_KEY })
  : gateway;

export function assertAiConfigured(): void {
  if (!hasAiGatewayCredential()) {
    throw new AppError(
      'SERVICE_NOT_CONFIGURED',
      503,
      ERROR_MESSAGES.SERVICE_NOT_CONFIGURED,
    );
  }
}

export function modelOptions(requiresVision: boolean) {
  return {
    abortSignal: AbortSignal.timeout(LIMITS.aiTimeoutMs),
    maxOutputTokens: LIMITS.maxOutputTokens,
    ...(requiresVision
      ? { providerOptions: { gateway: { has: ['vision'] } } }
      : {}),
  };
}

export { AI_MODEL };
