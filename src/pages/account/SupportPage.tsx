import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, LifeBuoy, MessageCircle, RefreshCw, Send, Ticket } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Panel } from '@/components/common/Panel';
import { Button } from '@/components/common/ConfirmButton';
import { ApiError, apiRequest } from '@/api/client';

type SupportMessage = {
  id: string;
  sender_id: string;
  body: string;
  is_admin_reply: boolean;
  created_at: string;
};
type SupportTicket = {
  id: string;
  user_id: string;
  requester_name: string;
  requester_email: string;
  subject: string;
  status: string;
  created_at: string;
  updated_at: string;
  closed_at?: string | null;
  messages: SupportMessage[];
};
type TicketListResponse = {
  tickets: SupportTicket[];
  page: number;
  per_page: number;
  total: number;
  total_pages: number;
};

function errorText(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}
function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}
function statusClass(status: string): string {
  return `support-status status-${status.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
}

export function SupportPage() {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selected, setSelected] = useState<SupportTicket | null>(null);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [reply, setReply] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [replying, setReplying] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadTickets = useCallback(async (quiet = false) => {
    if (!quiet) setRefreshing(true);
    setError('');
    try {
      const first = await apiRequest<TicketListResponse>('/api/v1/support/?page=1&per_page=100');
      const nextTickets = Array.isArray(first.tickets) ? [...first.tickets] : [];
      const lastPage = Math.max(1, first.total_pages || 1);
      for (let page = 2; page <= lastPage; page += 1) {
        const next = await apiRequest<TicketListResponse>(`/api/v1/support/?page=${page}&per_page=100`);
        if (Array.isArray(next.tickets)) nextTickets.push(...next.tickets);
      }
      setTickets(nextTickets);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { void loadTickets(); }, [loadTickets]);

  async function openTicket(ticket: SupportTicket) {
    setSelected(ticket);
    setError('');
    setSuccess('');
    try {
      const detail = await apiRequest<SupportTicket>(`/api/v1/support/${encodeURIComponent(ticket.id)}/`);
      setSelected((current) => current?.id === ticket.id ? detail : current);
    } catch (err) {
      setError(errorText(err));
    }
  }

  async function createTicket(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creating) return;
    setCreating(true);
    setError('');
    setSuccess('');
    try {
      const created = await apiRequest<SupportTicket>('/api/v1/support/', {
        method: 'POST',
        body: JSON.stringify({ subject: subject.trim(), message: message.trim() }),
      });
      setTickets((current) => [created, ...current.filter((ticket) => ticket.id !== created.id)]);
      setSelected(created);
      setSubject('');
      setMessage('');
      setSuccess('Your support ticket has been submitted.');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setCreating(false);
    }
  }

  async function sendReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || replying || !reply.trim()) return;
    setReplying(true);
    setError('');
    setSuccess('');
    try {
      const updated = await apiRequest<SupportTicket>(`/api/v1/support/${encodeURIComponent(selected.id)}/messages/`, {
        method: 'POST',
        body: JSON.stringify({ message: reply.trim() }),
      });
      setSelected(updated);
      setTickets((current) => current.map((ticket) => ticket.id === updated.id ? updated : ticket));
      setReply('');
      setSuccess('Your reply has been sent.');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setReplying(false);
    }
  }

  return <>
    <PageHeader title="Help & support" description="Create a support ticket and follow its replies from your account." />
    {error && <div className="form-error support-page-message" role="alert">{error}</div>}
    {success && <div className="form-success support-page-message" role="status">{success}</div>}

    {selected ? <Panel
      title="Support ticket"
      subtitle={`Ticket ${selected.id}`}
      action={<Button variant="secondary" onClick={() => { setSelected(null); setError(''); setSuccess(''); }}>
        <ArrowLeft size={14} /> Back to tickets
      </Button>}
    >
      <div className="support-ticket-heading">
        <div><h3>{selected.subject}</h3><small>Created {formatDate(selected.created_at)} · Updated {formatDate(selected.updated_at)}</small></div>
        <span className={statusClass(selected.status)}>{selected.status.replace(/[_-]/g, ' ')}</span>
      </div>
      <div className="support-conversation">
        {selected.messages.length === 0 ? <p className="support-empty">No messages are available for this ticket yet.</p>
          : selected.messages.map((entry) => <article className={`support-message ${entry.is_admin_reply ? 'from-support' : 'from-user'}`} key={entry.id}>
            <div className="support-message-meta">
              <b>{entry.is_admin_reply ? 'Aurex AI Support' : 'You'}</b>
              <time>{formatDate(entry.created_at)}</time>
            </div>
            <p>{entry.body}</p>
          </article>)}
      </div>
      <form className="stack-form support-reply-form" onSubmit={sendReply}>
        <label htmlFor="support-reply">Reply to this ticket</label>
        <textarea id="support-reply" rows={4} value={reply} onChange={(event) => setReply(event.target.value)} required maxLength={10000} placeholder="Write your reply…" />
        <Button type="submit" disabled={replying || !reply.trim()}><Send size={15} /> {replying ? 'Sending…' : 'Send reply'}</Button>
      </form>
    </Panel> : <div className="support-workspace">
      <Panel title="Create a support ticket" subtitle="Describe the issue and our support team can respond in this ticket.">
        <form className="stack-form" onSubmit={createTicket}>
          <label htmlFor="support-subject">Subject
            <input id="support-subject" value={subject} onChange={(event) => setSubject(event.target.value)} required maxLength={200} placeholder="What do you need help with?" />
          </label>
          <label htmlFor="support-message">Message
            <textarea id="support-message" rows={6} value={message} onChange={(event) => setMessage(event.target.value)} required maxLength={10000} placeholder="Describe the issue in detail…" />
          </label>
          <Button type="submit" disabled={creating || !subject.trim() || !message.trim()}>
            <Send size={15} /> {creating ? 'Submitting…' : 'Submit ticket'}
          </Button>
        </form>
      </Panel>

      <Panel title="Your support tickets" subtitle={`${tickets.length} ticket${tickets.length === 1 ? '' : 's'}`}
        action={<Button variant="secondary" disabled={refreshing} onClick={() => void loadTickets()}><RefreshCw size={14} /> {refreshing ? 'Refreshing…' : 'Refresh'}</Button>}
      >
        {loading ? <p className="support-empty">Loading your tickets…</p>
          : tickets.length === 0 ? <div className="support-empty-state"><LifeBuoy size={24} /><b>No support tickets yet</b><span>Tickets you submit will appear here so you can review the conversation.</span></div>
          : <div className="support-ticket-list">{tickets.map((ticket) => <button type="button" className="support-ticket-card" key={ticket.id} onClick={() => void openTicket(ticket)}>
            <span className="support-ticket-card-icon"><Ticket size={17} /></span>
            <span className="support-ticket-card-main"><b>{ticket.subject}</b><small>{ticket.messages.length} message{ticket.messages.length === 1 ? '' : 's'} · Updated {formatDate(ticket.updated_at)}</small></span>
            <span className={statusClass(ticket.status)}>{ticket.status.replace(/[_-]/g, ' ')}</span>
            <MessageCircle size={15} className="support-ticket-chevron" />
          </button>)}</div>}
      </Panel>
    </div>}
  </>;
}
