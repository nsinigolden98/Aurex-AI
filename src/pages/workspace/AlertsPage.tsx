import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { BellRing, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Panel } from '@/components/common/Panel';
import { Button } from '@/components/common/ConfirmButton';
import { ApiError } from '@/api/client';
import { priceAlertService } from '@/services/analysis.service';
import type { PriceAlertRecord } from '@/types';

type Condition = 'above' | 'below';

function errorText(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

function conditionLabel(condition: PriceAlertRecord['condition']): string {
  return condition === 'price-rises-above' ? 'rises above' : 'falls below';
}

function formatDate(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export function AlertsPage() {
  const [alerts, setAlerts] = useState<PriceAlertRecord[]>([]);
  const [instrument, setInstrument] = useState('EUR/USD');
  const [condition, setCondition] = useState<Condition>('above');
  const [price, setPrice] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setRefreshing(true);
    setError('');
    try {
      const result = await priceAlertService.list();
      setAlerts(Array.isArray(result.items) ? result.items : []);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function add(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const created = await priceAlertService.create({
        instrument: instrument.trim(),
        target_price: Number(price),
        condition: condition === 'above' ? 'price-rises-above' : 'price-falls-below',
        enable: true,
      });
      setAlerts((current) => [created, ...current]);
      setPrice('');
      setSuccess('Price alert saved. You will be notified when the target is reached.');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  async function toggle(alert: PriceAlertRecord) {
    if (busyId) return;
    setBusyId(alert.id);
    setError('');
    try {
      const updated = await priceAlertService.setEnabled(alert.id, !alert.enable);
      setAlerts((current) => current.map((item) => (item.id === alert.id ? updated : item)));
      setSuccess(updated.enable ? 'Alert re-armed.' : 'Alert disabled.');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusyId(null);
    }
  }

  async function remove(alert: PriceAlertRecord) {
    if (busyId || !window.confirm('Delete this price alert?')) return;
    setBusyId(alert.id);
    setError('');
    try {
      await priceAlertService.remove(alert.id);
      setAlerts((current) => current.filter((item) => item.id !== alert.id));
      setSuccess('Price alert deleted.');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusyId(null);
    }
  }

  return <>
    <PageHeader
      title="Price alerts"
      description="Create server-side alerts. The backend watches Finnhub prices and notifies you when a target is reached."
      action={<Button variant="secondary" onClick={() => void load(true)} disabled={refreshing || loading}>
        <RefreshCw size={15} /> {refreshing ? 'Refreshing…' : 'Refresh'}
      </Button>}
    />
    {error && <div className="form-error">{error}</div>}
    {success && <div className="form-success">{success}</div>}

    <Panel title="Create an alert" subtitle="Use a Finnhub-compatible symbol, e.g. AAPL, OANDA:EUR_USD or BINANCE:BTCUSDT.">
      <form className="form-grid alert-create" onSubmit={add}>
        <label>Instrument
          <input value={instrument} onChange={(event) => setInstrument(event.target.value)} required placeholder="AAPL" />
        </label>
        <label>Condition
          <select value={condition} onChange={(event) => setCondition(event.target.value as Condition)}>
            <option value="above">Price rises above</option>
            <option value="below">Price falls below</option>
          </select>
        </label>
        <label>Target price
          <input type="number" step="any" min="0" value={price} onChange={(event) => setPrice(event.target.value)} required placeholder="250.50" />
        </label>
        <Button type="submit" disabled={saving}><Plus size={15} /> {saving ? 'Saving…' : 'Add alert'}</Button>
      </form>
    </Panel>

    <Panel title="Your alert rules" subtitle={`${alerts.length} configured alerts`}>
      {loading ? <p className="muted">Loading alerts…</p> : alerts.length === 0 ? (
        <div className="empty-state"><h3>No alerts yet</h3><p>Create an alert above to start monitoring a target price.</p></div>
      ) : (
        <div className="alert-list">
          {alerts.map((alert) => (
            <div className="alert-row" key={alert.id}>
              <div className="alert-symbol"><BellRing size={17} /></div>
              <div className="alert-info">
                <b>{alert.instrument}</b>
                <span>Price {conditionLabel(alert.condition)} {alert.target_price}</span>
                {alert.triggered_at && <small>Triggered {formatDate(alert.triggered_at)}</small>}
              </div>
              <span className={alert.enable ? 'enabled-label' : 'disabled-label'}>
                {alert.enable ? 'Enabled' : alert.triggered_at ? 'Triggered' : 'Paused'}
              </span>
              <label className="switch">
                <input
                  type="checkbox"
                  checked={alert.enable}
                  disabled={busyId === alert.id}
                  onChange={() => void toggle(alert)}
                />
                <span />
              </label>
              <button
                className="icon-button danger-icon"
                disabled={busyId === alert.id}
                onClick={() => void remove(alert)}
                aria-label="Delete alert"
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>
      )}
    </Panel>
  </>;
}
