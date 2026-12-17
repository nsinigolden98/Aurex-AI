import { API_BASE, apiRequest } from '@/api/client';
import type {
  TradingSignal,
  AutomationSettings,
  CandlePoint,
  InstrumentSearchItem,
  MarketQuote,
  WatchlistItem,
  WorkspaceOverview,
  WorkspaceStrategy,
} from '@/types';

type SignalApi = {
  id: string;
  pair: string;
  direction: string;
  timeframe: string;
  entry: number;
  stop_loss: number;
  take_profits: number[];
  confidence: number;
  strategy: string;
  rationale: string;
  status: string;
  risk_reward: string;
  created_at: string;
};

function toSignal(item: SignalApi): TradingSignal {
  return {
    id: item.id,
    pair: item.pair,
    direction: item.direction as TradingSignal['direction'],
    timeframe: item.timeframe,
    entry: item.entry,
    stopLoss: item.stop_loss,
    takeProfits: item.take_profits ?? [],
    confidence: item.confidence,
    strategy: item.strategy,
    rationale: item.rationale,
    status: item.status as TradingSignal['status'],
    riskReward: item.risk_reward,
    createdAt: item.created_at,
  };
}

export const workspaceService = {
  async listSignals(): Promise<TradingSignal[]> {
    const rows = await apiRequest<SignalApi[]>('/api/v1/workspace/signals/');
    return rows.map(toSignal);
  },

  async updateSignalStatus(id: string, status: string): Promise<TradingSignal> {
    const row = await apiRequest<SignalApi>(`/api/v1/workspace/signals/${encodeURIComponent(id)}/`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    return toSignal(row);
  },

  async deleteSignal(id: string): Promise<void> {
    await apiRequest<void>(`/api/v1/workspace/signals/${encodeURIComponent(id)}/`, { method: 'DELETE' });
  },

  listStrategies: () => apiRequest<WorkspaceStrategy[]>('/api/v1/workspace/strategies/'),

  updateStrategy: (id: string, enabled: boolean) =>
    apiRequest<WorkspaceStrategy>(`/api/v1/workspace/strategies/${encodeURIComponent(id)}/`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    }),

  getAutomation: () => apiRequest<AutomationSettings>('/api/v1/workspace/automation/'),

  updateAutomation: (settings: AutomationSettings) =>
    apiRequest<AutomationSettings>('/api/v1/workspace/automation/', {
      method: 'PATCH',
      body: JSON.stringify(settings),
    }),

  listWatchlist: () => apiRequest<WatchlistItem[]>('/api/v1/workspace/watchlist/'),

  addWatchlist: (symbol: string) =>
    apiRequest<WatchlistItem>('/api/v1/workspace/watchlist/', {
      method: 'POST',
      body: JSON.stringify({ symbol }),
    }),

  removeWatchlist: (symbol: string) =>
    apiRequest<void>(`/api/v1/workspace/watchlist/${encodeURIComponent(symbol)}/`, { method: 'DELETE' }),

  quotes: () => apiRequest<MarketQuote[]>('/api/v1/workspace/markets/quotes/'),

  candles: (symbol: string) =>
    apiRequest<CandlePoint[]>(`/api/v1/workspace/markets/candles/?symbol=${encodeURIComponent(symbol)}`),

  overview: () => apiRequest<WorkspaceOverview>('/api/v1/workspace/overview/'),

  searchInstruments: (query: string) =>
    apiRequest<InstrumentSearchItem[]>(
      `/api/v1/workspace/markets/search/?q=${encodeURIComponent(query)}`,
    ),

  quoteForSymbol: (symbol: string) =>
    apiRequest<MarketQuote>(
      `/api/v1/workspace/markets/quote/?symbol=${encodeURIComponent(symbol)}`,
    ),

  marketStreamUrl: (): string => {
    if (!API_BASE) throw new Error('API is not configured.');
    const url = new URL('/api/v1/workspace/markets/stream/', API_BASE);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    return url.toString();
  },
};

export function formatPrice(value: number, maxDecimals = 5): string {
  return value
    .toFixed(maxDecimals)
    .replace(/(\.\d*?)0+$/, '$1')
    .replace(/\.$/, '');
}
