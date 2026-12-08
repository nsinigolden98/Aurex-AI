import { useCallback, useEffect, useRef, useState } from 'react';
import { CalendarDays, Clock3, RefreshCw, Search } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Panel } from '@/components/common/Panel';
import { Button } from '@/components/common/ConfirmButton';
import { ApiError, apiRequest } from '@/api/client';
import type { EconomicCalendarEvent, EconomicCalendarResponse } from '@/types';

function errorText(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return error instanceof Error ? error.message : 'Unable to load the economic calendar. Please try again.';
}

function displayTime(value: string): { date: string; time: string } {
  // The API returns the provider's release timestamp as a string without
  // documenting a timezone. Preserve it rather than silently converting it.
  const normalized = value.replace('T', ' ');
  const [date = value, time = ''] = normalized.split(' ');
  return { date, time };
}

function formatValue(value: number | null | undefined, unit: string | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return `${value}${unit ? ` ${unit}` : ''}`;
}

function impactClass(impact: string): string {
  const safeImpact = impact.toLowerCase().replace(/[^a-z0-9-]/g, '');
  return `impact-pill impact-${safeImpact}`;
}

export function CalendarPage() {
  const [events, setEvents] = useState<EconomicCalendarEvent[]>([]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [country, setCountry] = useState('');
  const [eventQuery, setEventQuery] = useState('');
  const [impact, setImpact] = useState('');
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const requestId = useRef(0);

  const loadEvents = useCallback(async (filters: {
    from?: string;
    to?: string;
    country?: string;
    event?: string;
    impact?: string;
  } = {}) => {
    const currentRequest = ++requestId.current;
    setRefreshing(true);
    setError('');
    const params = new URLSearchParams();
    if (filters.from) params.set('from', filters.from);
    if (filters.to) params.set('to', filters.to);
    if (filters.country?.trim()) params.set('country', filters.country.trim().toUpperCase());
    if (filters.event?.trim()) params.set('event', filters.event.trim());
    if (filters.impact) params.set('impact', filters.impact);

    const query = params.toString();
    try {
      const result = await apiRequest<EconomicCalendarResponse>(
        `/api/v1/economic-calendar/${query ? `?${query}` : ''}`,
      );
      if (currentRequest !== requestId.current) return;
      setEvents(Array.isArray(result.events) ? result.events : []);
      setRange({ from: result.from, to: result.to });
    } catch (err) {
      if (currentRequest !== requestId.current) return;
      setError(errorText(err));
      setEvents([]);
      setRange(null);
    } finally {
      if (currentRequest === requestId.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  return <>
    <PageHeader
      title="Economic calendar"
      description="Review scheduled economic releases supplied by the Aurex AI backend."
      action={<span className="live-tag"><i /> BACKEND DATA</span>}
    />

    <Panel title="Calendar filters" subtitle="Filters are applied by the documented economic-calendar endpoint.">
      <form className="stack-form" onSubmit={(formEvent) => {
        formEvent.preventDefault();
        void loadEvents({ from, to, country, event: eventQuery, impact });
      }}>
        <div className="form-grid">
          <label>From date
            <input type="date" value={from} onChange={(formEvent) => setFrom(formEvent.target.value)} />
          </label>
          <label>To date
            <input type="date" value={to} min={from || undefined} onChange={(formEvent) => setTo(formEvent.target.value)} />
          </label>
          <label>Country code
            <input value={country} onChange={(formEvent) => setCountry(formEvent.target.value.toUpperCase().slice(0, 2))} maxLength={2} placeholder="e.g. US" />
          </label>
          <label>Event name
            <input value={eventQuery} onChange={(formEvent) => setEventQuery(formEvent.target.value)} placeholder="e.g. CPI" />
          </label>
          <label>Impact
            <select value={impact} onChange={(formEvent) => setImpact(formEvent.target.value)}>
              <option value="">All impact levels</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </label>
        </div>
        <div className="button-row">
          <Button type="submit" disabled={refreshing}><Search size={14} /> Apply filters</Button>
          <Button type="button" variant="secondary" disabled={refreshing} onClick={() => {
            setFrom('');
            setTo('');
            setCountry('');
            setEventQuery('');
            setImpact('');
            void loadEvents();
          }}>Clear filters</Button>
          <Button type="button" variant="secondary" disabled={refreshing} onClick={() => void loadEvents({ from, to, country, event: eventQuery, impact })}>
            <RefreshCw size={14} /> {refreshing ? 'Refreshing…' : 'Refresh'}
          </Button>
        </div>
      </form>
    </Panel>

    <Panel
      title="Economic events"
      subtitle={range ? `${range.from} to ${range.to} · ${events.length} events returned` : 'Events returned by the backend'}
    >
      {error && <div className="form-error" role="alert">{error}</div>}
      {loading ? <p className="notification-state">Loading economic events…</p>
        : events.length === 0 ? <div className="empty-state"><CalendarDays size={24} /><h3>No economic events found</h3><p>Try a wider date range or remove one of the filters.</p></div>
        : <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Release time</th><th>Country</th><th>Event</th><th>Impact</th><th>Actual</th><th>Estimate</th><th>Previous</th></tr></thead>
            <tbody>{events.map((item, index) => {
              const timestamp = displayTime(item.time);
              return <tr key={`${item.time}-${item.country}-${item.event}-${index}`}>
                <td><strong>{timestamp.date}</strong><small><Clock3 size={11} /> {timestamp.time || 'Time not supplied'}</small></td>
                <td>{item.country}</td>
                <td><strong>{item.event}</strong></td>
                <td><span className={impactClass(item.impact)}>{item.impact}</span></td>
                <td className="number-cell">{formatValue(item.actual, item.unit)}</td>
                <td className="number-cell">{formatValue(item.estimate, item.unit)}</td>
                <td className="number-cell">{formatValue(item.prev, item.unit)}</td>
              </tr>;
            })}</tbody>
          </table>
        </div>}
    </Panel>

    <div className="info-banner">Economic releases can increase volatility, spreads and slippage. Confirm release times and market conditions before making trading decisions.</div>
  </>;
}
