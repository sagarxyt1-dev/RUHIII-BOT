import { useState } from 'react';
import { Send } from 'lucide-react';
import type { AdminRole, SupportTicket, TicketStatus } from '../../lib/types';
import { formatTimestamp, LIMITS } from '../../lib/types';
import { updateSupportTicket } from '../../lib/storeService';
import { TicketStatusText } from '../ui/StatusText';

interface Props {
  tickets: SupportTicket[];
  actor: { uid: string; email: string; role: AdminRole };
  onToast: (kind: 'success' | 'error', msg: string) => void;
}

export function TicketsView({ tickets, actor, onToast }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(tickets[0]?.id || null);
  const [reply, setReply] = useState('');
  const [status, setStatus] = useState<TicketStatus>('resolved');
  const [busy, setBusy] = useState(false);

  const selected = tickets.find((t) => t.id === selectedId) || tickets[0] || null;

  async function handleReply() {
    if (!selected) return;
    setBusy(true);
    try {
      await updateSupportTicket(actor, selected, status, reply || selected.adminReply);
      setReply('');
      onToast('success', `Ticket updated to ${status}.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to update ticket.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6 animate-fenix-in">
      <div className="space-y-1">
        <h2 className="font-display text-2xl font-semibold text-white">Support Tickets</h2>
        <p className="text-sm text-[#a1a1aa]">
          Respond to Contact Admin and Help & Support requests submitted via Telegram or Bot Preview.
        </p>
      </div>

      {tickets.length === 0 ? (
        <div className="bg-[#111114] border border-[#232329] rounded-xl p-12 text-center text-sm text-[#a1a1aa]">
          No support tickets open right now.
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 bg-[#111114] border border-[#232329] rounded-xl divide-y divide-[#232329] overflow-hidden">
            {tickets.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSelectedId(t.id);
                  setStatus(t.status === 'open' ? 'resolved' : t.status);
                  setReply(t.adminReply || '');
                }}
                className={`w-full text-left p-4 transition-colors ${
                  selected?.id === t.id ? 'bg-[#17171b]' : 'hover:bg-[#17171b]/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-white truncate">{t.subject}</p>
                  <TicketStatusText status={t.status} />
                </div>
                <p className="text-xs text-[#71717a] mt-1 truncate">
                  {t.customerName} · {formatTimestamp(t.createdAt)}
                </p>
                <p className="text-xs text-[#a1a1aa] mt-1.5 line-clamp-2">{t.message}</p>
              </button>
            ))}
          </div>

          {selected && (
            <div className="lg:col-span-7 bg-[#111114] border border-[#232329] rounded-xl p-6 space-y-5">
              <div className="border-b border-[#232329] pb-4 space-y-1">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-display text-lg font-semibold text-white">
                    {selected.subject}
                  </h3>
                  <TicketStatusText status={selected.status} />
                </div>
                <p className="text-xs text-[#71717a]">
                  {selected.customerName} · {selected.customerEmail || 'No email'}
                  {selected.orderCode ? ` · Order ${selected.orderCode}` : ''}
                </p>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#71717a]">Customer Message</p>
                <p className="text-sm text-[#e4e4e7] leading-relaxed whitespace-pre-wrap">
                  {selected.message}
                </p>
              </div>

              <div className="space-y-3 pt-4 border-t border-[#232329]">
                <div className="flex items-center gap-3">
                  <label className="text-xs font-medium text-[#a1a1aa]" htmlFor="ticket-status">
                    Status
                  </label>
                  <select
                    id="ticket-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as TicketStatus)}
                    className="px-3 py-1.5 text-xs bg-[#09090b] border border-[#232329] rounded-lg text-white focus:outline-none focus:border-[#f97316]"
                  >
                    <option value="open">Open</option>
                    <option value="in_progress">In Progress</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </div>

                <textarea
                  rows={4}
                  maxLength={LIMITS.message}
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  placeholder="Write your reply to the customer (sent via Telegram when configured)…"
                  className="w-full px-3 py-2 text-sm bg-[#09090b] border border-[#232329] rounded-lg text-white placeholder-[#71717a] focus:outline-none focus:border-[#f97316]"
                />

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleReply}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#f97316] hover:bg-[#ea580c] disabled:opacity-60 text-[#09090b] rounded-lg transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {busy ? 'Sending…' : 'Save & Notify Customer'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
