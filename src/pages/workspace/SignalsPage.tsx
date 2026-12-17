import { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Panel } from '@/components/common/Panel';
import { Button } from '@/components/common/ConfirmButton';
import { SignalCard } from '@/components/signals/SignalCard';
import { SignalDetailModal } from '@/components/signals/SignalDetailModal';
import { useTrading } from '@/context/TradingContext';
import { workspaceService } from '@/services/workspace.service';
import type { TradingSignal } from '@/types';

export function SignalsPage() {
  const { signals, setSignals, refreshSignals } = useTrading();
  const [filter, setFilter] = useState('ALL');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<TradingSignal | null>(null);

  const filtered = useMemo(
    () => signals.filter((signal) => (filter === 'ALL' || signal.status === filter) && signal.pair.toLowerCase().includes(query.toLowerCase())),
    [signals, filter, query],
  );

  function exportSignals() {
    const blob = new Blob([JSON.stringify(signals, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'aurex-signals.json';
    link.click();
    URL.revokeObjectURL(url);
  }

  async function changeStatus(status: string) {
    if (!selected) return;
    try {
      const updated = await workspaceService.updateSignalStatus(selected.id, status);
      setSignals((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      setSelected(updated);
    } catch {
      void refreshSignals();
    }
  }

  return <>
    <PageHeader title="Trading signals" description="Review generated setups saved to your account." action={<Button variant="secondary" onClick={exportSignals}><Download size={15} /> Export signals</Button>} />
    <Panel title="Signal library" subtitle={`${filtered.length} signals in your workspace`} action={<div className="search-field"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a pair" /></div>}>
      <div className="filter-row">{['ALL', 'ACTIVE', 'HIT TP', 'STOPPED', 'EXPIRED'].map((item) => <button key={item} className={`filter-chip ${filter === item ? 'selected' : ''}`} onClick={() => setFilter(item)}>{item}</button>)}</div>
      {filtered.length ? (
        <div className="signal-grid">{filtered.map((signal) => <SignalCard key={signal.id} signal={signal} onOpen={() => setSelected(signal)} />)}</div>
      ) : (
        <div className="empty-state"><h3>No matching signals</h3><p>Generate a signal from the assistant or change the filters.</p></div>
      )}
    </Panel>
    <SignalDetailModal signal={selected} onClose={() => setSelected(null)} onStatusChange={(status) => void changeStatus(status)} />
  </>;
}
