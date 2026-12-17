import { useEffect, useState, type FormEvent } from 'react';
import { Clock3, Power, ShieldCheck } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Panel } from '@/components/common/Panel';
import { Button } from '@/components/common/ConfirmButton';
import { workspaceService } from '@/services/workspace.service';
import type { AutomationSettings } from '@/types';

const DEFAULTS: AutomationSettings = {
  enabled: false,
  run_time: '08:00',
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  frequency: 'Daily',
  mode: 'Generate signals only',
};

export function AutomationPage() {
  const [settings, setSettings] = useState<AutomationSettings>(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    workspaceService.getAutomation()
      .then((data) => { if (active) setSettings(data); })
      .catch(() => { if (active) setError('Could not load automation settings.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaved(false);
    setError('');
    try {
      const updated = await workspaceService.updateAutomation(settings);
      setSettings(updated);
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2500);
    } catch {
      setError('Could not save automation settings.');
    }
  }

  return <>
    <PageHeader title="Automation centre" description="Schedule preferences saved to your account. No scheduler runs yet." />
    <div className="automation-status">
      <div className={`automation-live ${settings.enabled ? 'on' : ''}`}><Power size={16} /> {settings.enabled ? 'Enabled' : 'Paused'}</div>
      <span>Preferences are stored server-side; execution is not active in this release.</span>
    </div>
    <Panel title="Schedule" subtitle="Configure when research scans would run.">
      {loading ? <p className="muted">Loading settings…</p> : (
        <form className="stack-form" onSubmit={submit}>
          <div className="form-grid">
            <label>Run time<input type="time" value={settings.run_time} onChange={(event) => setSettings({ ...settings, run_time: event.target.value })} /></label>
            <label>Timezone<input value={settings.timezone} onChange={(event) => setSettings({ ...settings, timezone: event.target.value })} /></label>
            <label>Frequency<select value={settings.frequency} onChange={(event) => setSettings({ ...settings, frequency: event.target.value })}><option>Daily</option><option>Weekdays</option><option>Weekly</option></select></label>
            <label>Mode<select value={settings.mode} onChange={(event) => setSettings({ ...settings, mode: event.target.value })}><option>Generate signals only</option><option>Review watchlist</option></select></label>
          </div>
          <label className="switch-row"><span><b>Enable automation preferences</b><small>Saved to your account.</small></span><label className="switch"><input type="checkbox" checked={settings.enabled} onChange={(event) => setSettings({ ...settings, enabled: event.target.checked })} /><span /></label></label>
          {error && <div className="form-error">{error}</div>}
          <Button type="submit"><Clock3 size={15} /> Save preferences</Button>
          {saved && <div className="form-success">Automation preferences saved.</div>}
        </form>
      )}
    </Panel>
    <div className="info-banner"><ShieldCheck size={17} /> Automation settings are validated and stored by the backend. Scheduled execution will be added later.</div>
  </>;
}
