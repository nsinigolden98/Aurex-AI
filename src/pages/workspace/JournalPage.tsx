import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, RefreshCw, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Panel } from '@/components/common/Panel';
import { Button } from '@/components/common/ConfirmButton';
import { ApiError, apiRequest } from '@/api/client';
import type { TradingJournalEntry, TradingJournalListResponse } from '@/types';

const PAGE_SIZE = 20;

function errorText(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function outcomeClass(outcome: string): string {
  const normalized = outcome.toUpperCase();
  return `status-pill ${normalized === 'WIN' ? 'status-active' : 'status-muted'}`;
}

export function JournalPage() {
  const [entries, setEntries] = useState<TradingJournalEntry[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [instrument, setInstrument] = useState('EUR/USD');
  const [outcome, setOutcome] = useState('WIN');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('');
  const [note, setNote] = useState('');

  const loadEntries = useCallback(async (targetPage: number) => {
    setRefreshing(true);
    setError('');
    try {
      const result = await apiRequest<TradingJournalListResponse>(
        `/api/v1/analysis/trading-journal/?page=${targetPage}&per_page=${PAGE_SIZE}`,
      );
      setEntries(Array.isArray(result.entries) ? result.entries : []);
      setTotal(result.total);
      setTotalPages(Math.max(1, result.total_pages || 1));
      setPage(result.page || targetPage);
    } catch (err) {
      setError(errorText(err));
      setEntries([]);
      setTotal(0);
      setTotalPages(1);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadEntries(page);
  }, [loadEntries, page]);

  async function addEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const cleanInstrument = instrument.trim();
    const cleanAmount = amount.trim();
    if (!cleanInstrument || !cleanAmount) return;

    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const created = await apiRequest<TradingJournalEntry>('/api/v1/analysis/trading-journal/', {
        method: 'POST',
        body: JSON.stringify({
          instrument: cleanInstrument,
          outcome,
          amount: cleanAmount,
          currency: currency.trim() || null,
          note: note.trim() || null,
        }),
      });
      setOpen(false);
      setInstrument('EUR/USD');
      setOutcome('WIN');
      setAmount('');
      setCurrency('');
      setNote('');
      setSuccess('Your trading journal entry has been saved.');
      if (page === 1) {
        setEntries((current) => [created, ...current].slice(0, PAGE_SIZE));
        setTotal(total + 1);
        setTotalPages(Math.max(totalPages, Math.ceil((total + 1) / PAGE_SIZE)));
      } else {
        setPage(1);
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  async function deleteEntry(entry: TradingJournalEntry) {
    if (deletingId) return;
    if (!window.confirm('Delete this trading journal entry? This cannot be undone.')) return;
    setDeletingId(entry.id);
    setError('');
    setSuccess('');
    try {
      await apiRequest<void>(`/api/v1/analysis/trading-journal/${encodeURIComponent(entry.id)}/`, { method: 'DELETE' });
      setSuccess('Journal entry deleted.');
      if (entries.length === 1 && page > 1) {
        setPage((current) => current - 1);
      } else {
        await loadEntries(page);
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      setDeletingId(null);
    }
  }

  const wins = entries.filter((entry) => entry.outcome.toUpperCase() === 'WIN').length;
  const losses = entries.filter((entry) => entry.outcome.toUpperCase() === 'LOSS').length;
  const winRate = entries.length ? Math.round((wins / entries.length) * 100) : 0;

  return <>
    <PageHeader
      title="Trading journal"
      description="Record and review your trades using entries saved to your Aurex AI account."
      action={<Button onClick={() => setOpen((current) => !current)}><Plus size={16} /> {open ? 'Close form' : 'Add entry'}</Button>}
    />

    <div className="stats-grid three-cols">
      <div className="stat-card"><span>Total recorded entries</span><strong>{total}</strong><small>Saved to your account</small></div>
      <div className="stat-card"><span>Wins on this page</span><strong>{wins}</strong><small>{losses} losses on this page</small></div>
      <div className="stat-card"><span>Win rate on this page</span><strong>{winRate}%</strong><small>Based on the entries currently displayed</small></div>
    </div>

    {error && <div className="form-error" role="alert">{error}</div>}
    {success && <div className="form-success" role="status">{success}</div>}

    {open && <Panel title="New journal entry" subtitle="Only fields supported by the trading-journal API are submitted.">
      <form className="stack-form" onSubmit={addEntry}>
        <div className="form-grid">
          <label>Instrument
            <input value={instrument} onChange={(event) => setInstrument(event.target.value)} required placeholder="e.g. EUR/USD" />
          </label>
          <label>Outcome
            <select value={outcome} onChange={(event) => setOutcome(event.target.value)}>
              <option value="WIN">WIN</option>
              <option value="LOSS">LOSS</option>
              <option value="BREAKEVEN">BREAKEVEN</option>
            </select>
          </label>
          <label>Amount
            <input type="text" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} required placeholder="e.g. 125.50" />
          </label>
          <label>Currency (optional)
            <input value={currency} onChange={(event) => setCurrency(event.target.value)} placeholder="e.g. USD" />
          </label>
        </div>
        <label>Trade note (optional)
          <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} placeholder="Add a note about this trade…" />
        </label>
        <div className="button-row">
          <Button type="submit" disabled={saving || !instrument.trim() || !amount.trim()}>{saving ? 'Saving…' : 'Save entry'}</Button>
          <Button type="button" variant="secondary" onClick={() => setOpen(false)} disabled={saving}>Cancel</Button>
        </div>
      </form>
    </Panel>}

    <Panel
      title="Trade history"
      subtitle={`${total} saved entr${total === 1 ? 'y' : 'ies'} · Page ${page} of ${totalPages}`}
      action={<Button variant="secondary" disabled={refreshing} onClick={() => void loadEntries(page)}><RefreshCw size={14} /> {refreshing ? 'Refreshing…' : 'Refresh'}</Button>}
    >
      {loading ? <p className="notification-state">Loading your trading journal…</p>
        : entries.length === 0 ? <div className="empty-state"><Plus size={24} /><h3>No journal entries yet</h3><p>Add your first entry to start building your trading history.</p></div>
        : <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Instrument</th><th>Outcome</th><th>Amount</th><th>Note</th><th>Created</th><th /></tr></thead>
            <tbody>{entries.map((entry) => <tr key={entry.id}>
              <td><strong>{entry.instrument}</strong></td>
              <td><span className={outcomeClass(entry.outcome)}>{entry.outcome}</span></td>
              <td className="number-cell">{entry.amount} {entry.currency}</td>
              <td className="journal-note">{entry.note || '—'}</td>
              <td>{formatDate(entry.created_at)}</td>
              <td><button type="button" className="icon-button danger-icon" onClick={() => void deleteEntry(entry)} disabled={deletingId !== null} aria-label={`Delete ${entry.instrument} journal entry`}><Trash2 size={15} /></button></td>
            </tr>)}</tbody>
          </table>
        </div>}
      {totalPages > 1 && <div className="button-row journal-pagination">
        <Button variant="secondary" disabled={page <= 1 || refreshing} onClick={() => setPage((current) => Math.max(1, current - 1))}>Previous</Button>
        <span>Page {page} of {totalPages}</span>
        <Button variant="secondary" disabled={page >= totalPages || refreshing} onClick={() => setPage((current) => Math.min(totalPages, current + 1))}>Next</Button>
      </div>}
    </Panel>
  </>;
}
