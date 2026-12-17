import { X, ShieldAlert } from 'lucide-react';
import type { TradingSignal } from '@/types';

type Props = {
  signal: TradingSignal | null;
  onClose: () => void;
  onStatusChange?: (status: string) => void;
};

export function SignalDetailModal({ signal, onClose, onStatusChange }: Props) {
  if (!signal) return null;
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <section className="modal-card" onMouseDown={(event) => event.stopPropagation()}>
        <div className="modal-heading">
          <div>
            <div className="eyebrow">SIGNAL DETAILS · {signal.id}</div>
            <h2>{signal.pair} {signal.direction}</h2>
          </div>
          <button className="icon-button" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="detail-grid">
          <div><small>ENTRY</small><strong>{signal.entry}</strong></div>
          <div><small>STOP LOSS</small><strong>{signal.stopLoss}</strong></div>
          <div><small>TAKE PROFIT 1</small><strong>{signal.takeProfits[0]}</strong></div>
          <div><small>RISK / REWARD</small><strong>{signal.riskReward}</strong></div>
        </div>
        <div className="confidence-block">
          <span>Model confidence score</span>
          <strong>{signal.confidence}%</strong>
          <div className="progress-track"><i style={{ width: `${signal.confidence}%` }} /></div>
        </div>
        <h3>Market reasoning</h3>
        <p className="modal-copy">{signal.rationale}</p>
        {onStatusChange && (
          <label className="stack-form">
            Status
            <select value={signal.status} onChange={(event) => onStatusChange(event.target.value)}>
              {['ACTIVE', 'HIT TP', 'STOPPED', 'EXPIRED'].map((status) => (
                <option key={status} value={status}>{status}</option>
              ))}
            </select>
          </label>
        )}
        <div className="risk-disclaimer">
          <ShieldAlert size={17} />
          <span>This is a demonstration signal, not a recommendation or guarantee. Verify market conditions and risk before trading.</span>
        </div>
      </section>
    </div>
  );
}
