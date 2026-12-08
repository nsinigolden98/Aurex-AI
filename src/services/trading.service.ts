import { ApiError } from '@/api/client';
import type { TradingSignal } from '@/types';

/**
 * Signal endpoints are intentionally unavailable until they are included in
 * the backend OpenAPI contract. Never send data to undocumented routes.
 */
export const tradingService = {
  generateSignal: async (_payload: { pair: string; timeframe: string; strategy: string; context?: string }): Promise<TradingSignal> => {
    throw new ApiError('Signal generation is not available: the supplied backend API documentation does not define this endpoint.', 501);
  },
  listSignals: async (): Promise<TradingSignal[]> => {
    throw new ApiError('Signal listing is not available: the supplied backend API documentation does not define this endpoint.', 501);
  },
};
