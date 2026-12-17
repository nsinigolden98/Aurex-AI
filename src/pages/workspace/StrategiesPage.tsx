import { useTrading } from '@/context/TradingContext';
import { workspaceService } from '@/services/workspace.service';
import { PageHeader } from '@/components/common/PageHeader';
import { Panel } from '@/components/common/Panel';
import { ApiError } from '@/api/client';

export function StrategiesPage() {
  const { strategies, setStrategies, refreshStrategies } = useTrading();

  async function toggle(id: string, enabled: boolean) {
    setStrategies((current) => current.map((item) => (item.id === id ? { ...item, enabled } : item)));
    try {
      await workspaceService.updateStrategy(id, enabled);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Could not update strategy';
      window.alert(message);
      void refreshStrategies();
    }
  }

  return <>
    <PageHeader title="Strategy centre" description="Select the research frameworks available in your workspace." />
    <div className="strategy-grid">
      {strategies.map((strategy) => (
        <Panel key={strategy.id} title={strategy.name} subtitle={strategy.category}>
          <p className="strategy-description">{strategy.description}</p>
          <div className="strategy-footer">
            <span className={strategy.enabled ? 'enabled-label' : 'disabled-label'}>
              {strategy.enabled ? 'Available to assistant' : 'Disabled'}
            </span>
            <label className="switch">
              <input type="checkbox" checked={strategy.enabled} onChange={(event) => void toggle(strategy.id, event.target.checked)} />
              <span />
            </label>
          </div>
        </Panel>
      ))}
    </div>
    <div className="info-banner">Strategy preferences are saved to your account.</div>
  </>;
}
