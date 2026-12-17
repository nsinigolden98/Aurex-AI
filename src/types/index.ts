export interface UserProfile { id: string; name: string; email: string; timezone: string; joinedAt: string; }
export type SignalDirection = 'BUY' | 'SELL';
export type SignalStatus = 'ACTIVE' | 'HIT TP' | 'STOPPED' | 'EXPIRED';
export interface TradingSignal { id: string; pair: string; direction: SignalDirection; timeframe: string; entry: number; stopLoss: number; takeProfits: number[]; confidence: number; strategy: string; rationale: string; createdAt: string; status: SignalStatus; riskReward: string; }
export interface Strategy { id: string; name: string; description: string; category: string; enabled: boolean; }
export interface PriceAlert { id: string; pair: string; condition: 'above' | 'below'; price: number; enabled: boolean; }
export interface PriceAlertRecord {
  id: string;
  instrument: string;
  target_price: number;
  condition: 'price-rises-above' | 'price-falls-below';
  enable: boolean;
  triggered_at: string | null;
  created_at: string;
  updated_at: string;
}
export interface PriceAlertListResponse { items: PriceAlertRecord[]; total: number }
export interface RiskManagementSettings {
  risk_per_trade: number;
  daily_loss_limit: number;
  max_drawdown: number;
  max_open_trade: number;
}
export interface TradingJournalEntry {
  id: string;
  instrument: string;
  outcome: string;
  amount: string;
  currency: string;
  note?: string | null;
  created_at: string;
}
export interface TradingJournalListResponse {
  entries: TradingJournalEntry[];
  page: number;
  per_page: number;
  total: number;
  total_pages: number;
}
export interface EconomicCalendarEvent {
  event: string;
  country: string;
  time: string;
  impact: string;
  actual?: number | null;
  estimate?: number | null;
  prev?: number | null;
  unit?: string | null;
}
export interface EconomicCalendarResponse {
  from: string;
  to: string;
  events: EconomicCalendarEvent[];
  country_metadata?: {
    code2?: string | null;
    code3?: string | null;
    code_no?: string | null;
    country?: string | null;
    country_risk_premium?: number | null;
    currency?: string | null;
    currency_code?: string | null;
    default_spread?: number | null;
    equity_risk_premium?: number | null;
    logo?: string | null;
    rating?: string | null;
    region?: string | null;
    sub_region?: string | null;
  } | null;
}
export interface RiskSettings { riskPerTrade: number; dailyLossLimit: number; maxOpenTrades: number; maxDrawdown: number; paperTrading: boolean; }

export interface WorkspaceSignal {
  id: string;
  pair: string;
  direction: string;
  timeframe: string;
  entry: number;
  stopLoss: number;
  takeProfits: number[];
  confidence: number;
  strategy: string;
  rationale: string;
  status: string;
  riskReward: string;
  createdAt: string;
}
export interface WorkspaceStrategy { id: string; name: string; description: string; category: string; enabled: boolean; }
export interface AutomationSettings { enabled: boolean; run_time: string; timezone: string; frequency: string; mode: string; }
export interface WatchlistItem { symbol: string; created_at: string; }
export interface MarketQuote { pair: string; name: string; price: number; change: number; spread: string; }
export interface CandlePoint { time: string; price: number; }
export interface WorkspaceOverview {
  total_signals: number;
  active_signals: number;
  strategies: number;
  journal_entries: number;
  notifications: number;
  watchlist: number;
  risk_per_trade: number | null;
}

export interface InstrumentSearchItem { symbol: string; description: string; display_symbol: string; kind: string; }
export interface PriceUpdate { symbol: string; price: number; timestamp: string; }
