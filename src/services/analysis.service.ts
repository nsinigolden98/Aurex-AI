import { apiRequest } from '@/api/client';
import type {
  PriceAlertListResponse,
  PriceAlertRecord,
  RiskManagementSettings,
} from '@/types';

export interface CreatePriceAlertPayload {
  instrument: string;
  target_price: number;
  condition: PriceAlertRecord['condition'];
  enable: boolean;
}

export const priceAlertService = {
  list: () => apiRequest<PriceAlertListResponse>('/api/v1/analysis/price-alert/'),

  create: (payload: CreatePriceAlertPayload) =>
    apiRequest<PriceAlertRecord>('/api/v1/analysis/price-alert/', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  setEnabled: (id: string, enable: boolean) =>
    apiRequest<PriceAlertRecord>(`/api/v1/analysis/price-alert/${encodeURIComponent(id)}/`, {
      method: 'PATCH',
      body: JSON.stringify({ enable }),
    }),

  remove: (id: string) =>
    apiRequest<void>(`/api/v1/analysis/price-alert/${encodeURIComponent(id)}/`, {
      method: 'DELETE',
    }),
};

export const riskService = {
  get: () => apiRequest<RiskManagementSettings>('/api/v1/analysis/risk-management/'),

  save: async (settings: RiskManagementSettings): Promise<RiskManagementSettings> => {
    try {
      return await apiRequest<RiskManagementSettings>('/api/v1/analysis/risk-management/', {
        method: 'PATCH',
        body: JSON.stringify(settings),
      });
    } catch (error) {
      // The backend returns 404 when the singleton does not exist yet.
      if (error instanceof Error && 'status' in error && (error as { status?: number }).status === 404) {
        return apiRequest<RiskManagementSettings>('/api/v1/analysis/risk-management/', {
          method: 'POST',
          body: JSON.stringify(settings),
        });
      }
      throw error;
    }
  },
};
