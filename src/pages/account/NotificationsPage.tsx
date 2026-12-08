import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Panel } from '@/components/common/Panel';
import { Button } from '@/components/common/ConfirmButton';
import { ApiError, apiRequest, notificationsWebSocketUrl } from '@/api/client';

type NotificationItem = {
  id: string;
  title: string;
  message: string;
  kind: string;
  is_read: boolean;
  created_at: string;
};
type NotificationListResponse = {
  notifications: NotificationItem[];
  page: number;
  per_page: number;
  total: number;
  total_pages: number;
};

function isNotification(value: unknown): value is NotificationItem {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Record<string, unknown>;
  return typeof item.id === 'string' && typeof item.title === 'string' &&
    typeof item.message === 'string' && typeof item.kind === 'string' &&
    typeof item.is_read === 'boolean' && typeof item.created_at === 'string';
}

function readableError(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

export function NotificationsPage() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [connection, setConnection] = useState<'connecting' | 'live' | 'offline'>('connecting');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectAttempt = useRef(0);
  const mounted = useRef(true);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setRefreshing(true);
    setError('');
    try {
      const first = await apiRequest<NotificationListResponse>('/api/v1/notifications/?page=1&per_page=100');
      const collected = Array.isArray(first.notifications) ? [...first.notifications] : [];
      const lastPage = Math.max(1, first.total_pages || 1);
      for (let page = 2; page <= lastPage; page += 1) {
        const next = await apiRequest<NotificationListResponse>(`/api/v1/notifications/?page=${page}&per_page=100`);
        if (Array.isArray(next.notifications)) collected.push(...next.notifications);
      }
      if (mounted.current) setItems(collected);
    } catch (err) {
      if (mounted.current) setError(readableError(err));
    } finally {
      if (mounted.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void load();
    return () => { mounted.current = false; };
  }, [load]);

  useEffect(() => {
    let stopped = false;
    const connect = () => {
      if (stopped) return;
      setConnection('connecting');
      let socket: WebSocket;
      try {
        socket = new WebSocket(notificationsWebSocketUrl());
        socketRef.current = socket;
      } catch {
        setConnection('offline');
        scheduleReconnect();
        return;
      }

      socket.onopen = () => {
        reconnectAttempt.current = 0;
        if (!stopped) setConnection('live');
      };
      socket.onmessage = (event: MessageEvent<string>) => {
        try {
          const parsed: unknown = JSON.parse(event.data);
          if (!isNotification(parsed)) return;
          setItems((current) => {
            const exists = current.some((item) => item.id === parsed.id);
            if (exists) return current.map((item) => item.id === parsed.id ? parsed : item);
            return [parsed, ...current].slice(0, 100);
          });
        } catch {
          // Ignore malformed frames; the REST endpoint remains the source of truth.
        }
      };
      socket.onerror = () => socket.close();
      socket.onclose = () => {
        if (socketRef.current === socket) socketRef.current = null;
        if (!stopped) {
          setConnection('offline');
          scheduleReconnect();
        }
      };
    };

    const scheduleReconnect = () => {
      if (stopped || reconnectTimer.current) return;
      const delay = Math.min(30000, 1000 * (2 ** reconnectAttempt.current));
      reconnectAttempt.current += 1;
      reconnectTimer.current = setTimeout(() => {
        reconnectTimer.current = null;
        connect();
      }, delay);
    };

    connect();
    return () => {
      stopped = true;
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      reconnectTimer.current = null;
      socketRef.current?.close();
      socketRef.current = null;
    };
  }, []);

  // Keep the list reasonably fresh when the live socket is unavailable.
  useEffect(() => {
    if (connection === 'live') return;
    const timer = setInterval(() => { void load(true); }, 30000);
    return () => clearInterval(timer);
  }, [connection, load]);

  async function markRead(item: NotificationItem) {
    if (item.is_read || busyId) return;
    setBusyId(item.id);
    setError('');
    try {
      const updated = await apiRequest<NotificationItem>(`/api/v1/notifications/${encodeURIComponent(item.id)}/`, {
        method: 'PATCH',
        body: JSON.stringify({ is_read: true }),
      });
      if (!isNotification(updated)) throw new Error('The server returned an unexpected notification response.');
      setItems((current) => current.map((entry) => entry.id === item.id ? updated : entry));
    } catch (err) {
      setError(readableError(err));
    } finally {
      setBusyId(null);
    }
  }

  async function markAllRead() {
    if (markingAll || unreadCount === 0) return;
    setMarkingAll(true);
    setError('');
    try {
      await apiRequest<{ message: string }>('/api/v1/notifications/read-all/', { method: 'POST' });
      setItems((current) => current.map((item) => ({ ...item, is_read: true })));
    } catch (err) {
      setError(readableError(err));
    } finally {
      setMarkingAll(false);
    }
  }

  const unreadCount = items.filter((item) => !item.is_read).length;

  return <>
    <PageHeader title="Notifications" description="Updates and activity associated with your Aurex AI account." />
    <Panel
      title="Recent activity"
      subtitle={`${unreadCount} unread · ${items.length} shown`}
      action={<div className="notification-actions">
        <span className={`notification-connection ${connection}`}>
          {connection === 'live' ? <Wifi size={13} /> : <WifiOff size={13} />}
          {connection === 'live' ? 'Live' : connection === 'connecting' ? 'Connecting' : 'Reconnecting'}
        </span>
        <Button variant="secondary" disabled={refreshing} onClick={() => void load()}>
          <RefreshCw size={14} /> {refreshing ? 'Refreshing…' : 'Refresh'}
        </Button>
        <Button disabled={markingAll || unreadCount === 0} onClick={() => void markAllRead()}>
          <CheckCheck size={14} /> {markingAll ? 'Updating…' : 'Mark all read'}
        </Button>
      </div>}
    >
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="notification-list" aria-live="polite">
        {loading ? <p className="notification-state">Loading your notifications…</p>
          : items.length === 0 ? <p className="notification-state">You don't have any notifications yet.</p>
          : items.map((item) => <article className={`notification-row ${item.is_read ? 'is-read' : 'is-unread'}`} key={item.id}>
            <div className="notification-icon"><Bell size={18} /></div>
            <div className="notification-content">
              <div className="notification-title-line"><b>{item.title}</b><span className="notification-kind">{item.kind}</span></div>
              <p>{item.message}</p>
              <small>{Number.isNaN(Date.parse(item.created_at)) ? item.created_at : new Date(item.created_at).toLocaleString()}</small>
            </div>
            {!item.is_read && <Button variant="secondary" disabled={busyId !== null} onClick={() => void markRead(item)}>
              {busyId === item.id ? 'Saving…' : 'Mark read'}
            </Button>}
            <span className={item.is_read ? 'notification-read' : 'notification-unread'} aria-label={item.is_read ? 'Read' : 'Unread'} />
          </article>)}
      </div>
    </Panel>
  </>;
}
