import { useCallback, useEffect, useState } from 'react';
import { Search, Star } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Panel } from '@/components/common/Panel';
import { MarketTable } from '@/components/market/MarketTable';
import { workspaceService } from '@/services/workspace.service';
import type { MarketQuote } from '@/types';

export function MarketsPage() {
  const [quotes, setQuotes] = useState<MarketQuote[]>([]);
  const [watch, setWatch] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [quoteData, watchData] = await Promise.all([
        workspaceService.quotes(),
        workspaceService.listWatchlist(),
      ]);
      setQuotes(quoteData);
      setWatch(watchData.map((item) => item.symbol));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function toggleStar(symbol: string) {
    const wasWatched = watch.includes(symbol);
    setWatch((current) => (wasWatched ? current.filter((item) => item !== symbol) : [...current, symbol]));
    try {
      if (wasWatched) await workspaceService.removeWatchlist(symbol);
      else await workspaceService.addWatchlist(symbol);
    } catch {
      void load();
    }
  }

  const filtered = quotes.filter((item) => `${item.pair} ${item.name}`.toLowerCase().includes(query.toLowerCase()));

  return <>
    <PageHeader title="Market watch" description="Live prices where supported by the provider, with a backend fallback." />
    <Panel title="Instrument watchlist" subtitle="Live or fallback quotes. Starred instruments are saved to your account." action={<div className="search-field"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search instruments" /></div>}>
      {loading ? <p className="muted">Loading quotes…</p> : (
        <div className="market-watch-list">
          {filtered.map((item) => (
            <div className="market-watch-row" key={item.pair}>
              <button className={`watch-star ${watch.includes(item.pair) ? 'selected' : ''}`} onClick={() => void toggleStar(item.pair)}>
                <Star size={16} fill={watch.includes(item.pair) ? 'currentColor' : 'none'} />
              </button>
              <div className="market-name"><b>{item.pair}</b><small>{item.name}</small></div>
              <strong>{item.price.toLocaleString('en-US', { maximumFractionDigits: 5 })}</strong>
              <span className={item.change >= 0 ? 'positive' : 'negative'}>{item.change > 0 ? '+' : ''}{item.change.toFixed(2)}%</span>
              <span className="market-open"><i /> Open</span>
            </div>
          ))}
        </div>
      )}
    </Panel>
    <Panel title="Market snapshot" subtitle="Compact instrument overview">
      <MarketTable quotes={quotes} />
    </Panel>
  </>;
}
