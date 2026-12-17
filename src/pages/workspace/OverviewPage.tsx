import { useEffect, useState } from 'react';
import { Activity, ArrowRight, BrainCircuit, CircleDollarSign, ShieldCheck, Target, TrendingUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/common/PageHeader';
import { Panel } from '@/components/common/Panel';
import { StatCard } from '@/components/common/StatCard';
import { MarketLineChart } from '@/components/charts/MarketLineChart';
import { MarketTable } from '@/components/market/MarketTable';
import { SignalCard } from '@/components/signals/SignalCard';
import { useTrading } from '@/context/TradingContext';
import { workspaceService } from '@/services/workspace.service';
import type { CandlePoint, MarketQuote, PriceUpdate, WorkspaceOverview } from '@/types';

export function OverviewPage() {
  const { signals } = useTrading();
  const [summary, setSummary] = useState<WorkspaceOverview | null>(null);
  const [quotes, setQuotes] = useState<MarketQuote[]>([]);
  const [candles, setCandles] = useState<CandlePoint[]>([]);

  useEffect(() => {
    let active = true;
    Promise.all([
      workspaceService.overview(),
      workspaceService.quotes(),
      workspaceService.candles('EUR/USD'),
    ])
      .then(([overview, marketQuotes, candleData]) => {
        if (!active) return;
        setSummary(overview);
        setQuotes(marketQuotes);
        setCandles(candleData);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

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
        setQuotes((current) => current.map((item) => (item.pair === update.symbol ? { ...item, price: update.price } : item)));
      } catch {
        // ignore malformed frames
      }
    };
    return () => socket.close();
  }, []);

  const mainQuote = quotes.find((item) => item.pair === 'EUR/USD');

  return <>
    <PageHeader title="Market overview" description="Your trading research workspace at a glance." action={<Link className="button button-primary" to="/app/assistant"><BrainCircuit size={16} /> Generate analysis</Link>} />
    <div className="stats-grid">
      <StatCard label="Signals generated" value={String(summary?.total_signals ?? signals.length)} change="Saved to your account" icon={Target} />
      <StatCard label="Active signals" value={String(summary?.active_signals ?? 0)} change="Across your workspace" icon={Activity} />
      <StatCard label="Watchlist instruments" value={String(summary?.watchlist ?? 0)} change="Tracked instruments" icon={TrendingUp} />
      <StatCard label="Risk mode" value="Paper trading" change="Live execution disabled" icon={ShieldCheck} />
    </div>
    <div className="overview-grid">
      <Panel title="EUR/USD market view" subtitle="Indicative price series" action={<span className="live-tag"><i /> BACKEND DATA</span>}>
        <div className="chart-summary"><strong>{mainQuote?.price.toFixed(5) ?? '—'}</strong><span className="positive">+{mainQuote?.change.toFixed(2) ?? '0.00'}% <small>24h</small></span></div>
        <MarketLineChart data={candles} />
      </Panel>
      <Panel title="Research snapshot" subtitle="Current workspace status">
        <div className="snapshot-list">
          <div><span><CircleDollarSign /> Trading mode</span><b>Paper only</b></div>
          <div><span><ShieldCheck /> Risk per trade</span><b>{summary?.risk_per_trade != null ? `${summary.risk_per_trade}%` : 'Not set'}</b></div>
          <div><span><Activity /> Connected broker</span><b className="muted-value">Not connected</b></div>
          <div><span><Target /> Strategy profiles</span><b>{summary?.strategies ?? 0} configured</b></div>
        </div>
        <Link className="text-link" to="/app/risk">Review risk settings <ArrowRight size={14} /></Link>
      </Panel>
    </div>
    <Panel title="Watchlist" subtitle="Market quotes from the backend" action={<Link className="text-link" to="/app/markets">View markets <ArrowRight size={14} /></Link>}>
      <MarketTable quotes={quotes} />
    </Panel>
    <Panel title="Latest signals" subtitle="Open a signal to review its reasoning" action={<Link className="text-link" to="/app/signals">All signals <ArrowRight size={14} /></Link>}>
      <div className="signal-grid">{signals.slice(0, 2).map((signal) => <SignalCard key={signal.id} signal={signal} onOpen={() => window.location.assign('/app/signals')} />)}</div>
    </Panel>
  </>;
}
