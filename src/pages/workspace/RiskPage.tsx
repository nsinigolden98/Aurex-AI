import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, ShieldCheck } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Panel } from '@/components/common/Panel';
import { Button } from '@/components/common/ConfirmButton';
import { ApiError } from '@/api/client';
import { riskService } from '@/services/analysis.service';
import type { RiskManagementSettings } from '@/types';

const DEFAULT_SETTINGS: RiskManagementSettings = {
  risk_per_trade: 1,
  daily_loss_limit: 3,
  max_drawdown: 8,
  max_open_trade: 3,
};

function errorText(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

export function RiskPage() {
  const [settings, setSettings] = useState<RiskManagementSettings>(DEFAULT_SETTINGS);
  const [paperTrading, setPaperTrading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let active = true;
    riskService.get()
      .then((data) => { if (active) { setSettings(data); setConfigured(true); } })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 404) {
          setConfigured(false);
          setError('No server-side risk settings yet. Save the form to create them.');
        } else {
          setError(errorText(err));
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const saved = await riskService.save(settings);
      setSettings(saved);
      setConfigured(true);
      setSuccess('Risk settings saved to your account.');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  return <>
    <PageHeader title="Risk management" description="Server-side boundaries stored on your Aurex AI account." />
    <div className="risk-banner">
      <ShieldCheck size={21} />
      <div>
        <b>{configured ? 'Risk settings are stored server-side' : 'Default values shown'}</b>
        <span>{configured ? 'Saved to your account and applied by the backend.' : 'Save the form to create your server-side settings.'}</span>
      </div>
      <span className="status-pill status-active">Protected mode</span>
    </div>
    {error && <div className="form-error">{error}</div>}
    {success && <div className="form-success">{success}</div>}
    <Panel title="Risk parameters" subtitle="Percentages are stored as NUMERIC values by the backend.">
      {loading ? <p className="muted">Loading risk settings…</p> : (
        <form className="stack-form" onSubmit={submit}>
          <div className="risk-settings-grid">
            <label>Risk per trade (%)
              <input
                type="number"
                min="0.1"
                max="100"
                step="0.1"
                value={settings.risk_per_trade}
                onChange={(event) => setSettings({ ...settings, risk_per_trade: Number(event.target.value) })}
              />
              <small>Portfolio risk allowed on a single trade.</small>
            </label>
            <label>Daily loss limit (%)
              <input
                type="number"
                min="0.1"
                max="100"
                step="0.1"
                value={settings.daily_loss_limit}
                onChange={(event) => setSettings({ ...settings, daily_loss_limit: Number(event.target.value) })}
              />
              <small>Daily loss threshold.</small>
            </label>
            <label>Maximum open trades
              <input
                type="number"
                min="0"
                step="1"
                value={settings.max_open_trade}
                onChange={(event) => setSettings({ ...settings, max_open_trade: Number(event.target.value) })}
              />
              <small>Maximum simultaneous positions.</small>
            </label>
            <label>Maximum drawdown (%)
              <input
                type="number"
                min="0.1"
                max="100"
                step="0.1"
                value={settings.max_drawdown}
                onChange={(event) => setSettings({ ...settings, max_drawdown: Number(event.target.value) })}
              />
              <small>Workspace drawdown threshold.</small>
            </label>
          </div>
          <label className="switch-row">
            <span>
              <b>Paper trading mode</b>
              <small>Local display preference only; not sent to the backend.</small>
            </span>
            <label className="switch">
              <input type="checkbox" checked={paperTrading} onChange={(event) => setPaperTrading(event.target.checked)} />
              <span />
            </label>
          </label>
          <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save risk settings'}</Button>
        </form>
      )}
    </Panel>
    <div className="risk-warning">
      <AlertTriangle size={18} />
      <p>Risk controls are validated and stored by the backend. Browser-only settings cannot protect a brokerage account.</p>
    </div>
  </>;
}
