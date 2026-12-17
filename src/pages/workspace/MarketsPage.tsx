import { useCallback, useEffect, useState } from 'react';
import { Search, Star } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Panel } from '@/components/common/Panel';
import { MarketTable } from '@/components/market/MarketTable';
import { workspaceService } from '@/services/workspace.service';
import type { InstrumentSearchItem, MarketQuote, PriceUpdate } from '@/types';

export function MarketsPage() {
  const [quotes, setQuotes] = useState<MarketQuote[]>([]);
  const [watch, setWatch] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<InstrumentSearchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [quoteData, watchData] = await Promise.all([
        workspaceService.quotes(),
        workspaceService.listWatchlist(),
      ]);
      setQuotes(quoteData);
      setWatch(watchData.map((item) => item.symbol));
    } catch {
      setError('Could not load market data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (query.trim().length < 1) {
      setResults([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      workspaceService.searchInstruments(query)
        .then((items) => { if (active) setResults(items); })
        .catch(() => { if (active) setResults([]); });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [query]);

  useEffect(() => {
    let socket: WebSocket;
    try {
      socket = new WebSocket(workspaceService.marketStreamUrl());
    } catch {
      return;
    }
    socket.onmessage = (event: MessageEvent<string>) => {
      try {
        const update = JSON.parse(event.data) as PriceUpdate;
        setQuotes((current) => {
          const index = current.findIndex((item) => item.pair === update.symbol);
          if (index === -1) {
            return [...current, { pair: update.symbol, name: update.symbol, price: update.price, change: 0, spread: '—' }];
          }
          const next = [...current];
          next[index] = { ...next[index], price: update.price };
          return next;
        });
      } catch {
        // ignore malformed frames
      }
    };
    return () => socket.close();
  }, []);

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

  async function addInstrument(item: InstrumentSearchItem) {
    if (!watch.includes(item.symbol)) await toggleStar(item.symbol);
    try {
      const quote = await workspaceService.quoteForSymbol(item.symbol);
      setQuotes((current) => {
        const next = current.filter((row) => row.pair !== quote.pair);
        return [{ ...quote, name: item.description || quote.name }, ...next];
      });
    } catch {
      setError('Live quote is unavailable for this instrument; it will update when the feed sends a price.');
    }
    setQuery('');
    setResults([]);
  }

  const filtered = quotes.filter((item) => `${item.pair} ${item.name}`.toLowerCase().includes(query.toLowerCase()));

  return <>
    <PageHeader title="Market watch" description="Search instruments and stream live prices from the backend." />
    {error && <div className="form-error">{error}</div>}
    <Panel title="Instrument search" subtitle="Search Finnhub instruments and add them to your watchlist.">
      <div className="search-field">
        <Search size={15} />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search symbol or company" />
      </div>
      {results.length > 0 && (
        <div className="search-results">
          {results.map((item) => (
            <button key={item.symbol} onClick={() => void addInstrument(item)}>
              <b>{item.display_symbol || item.symbol}</b>
              <small>{item.description}</small>
              <span>{item.kind}</span>
            </button>
          ))}
        </div>
      )}
    </Panel>
    <Panel title="Instrument watchlist" subtitle="Live or fallback quotes. Starred instruments are saved to your account." action={<div className="search-field"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter instruments" /></div>}>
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
              <span className="market-open"><i /> {watch.includes(item.pair) ? 'Watched' : 'Open'}</span>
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
