import { useState, type FormEvent } from 'react';
import { Send } from 'lucide-react';
import type { AdminRole, Announcement, Customer } from '../../lib/types';
import { formatTimestamp, LIMITS } from '../../lib/types';
import { sendAnnouncement } from '../../lib/storeService';

interface Props {
  announcements: Announcement[];
  customers: Customer[];
  actor: { uid: string; email: string; role: AdminRole };
  onToast: (kind: 'success' | 'error', msg: string) => void;
}

export function BroadcastView({ announcements, customers, actor, onToast }: Props) {
  const canBroadcast = actor.role === 'super_admin' || actor.role === 'manager';
  const [targetType, setTargetType] = useState<'broadcast' | 'individual'>(
    canBroadcast ? 'broadcast' : 'individual',
  );
  const [targetCustomerId, setTargetCustomerId] = useState(customers[0]?.id || '');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const targetCustomer =
      targetType === 'individual'
        ? customers.find((c) => c.id === targetCustomerId)
        : undefined;

    if (targetType === 'individual' && !targetCustomer) {
      onToast('error', 'Select a recipient customer.');
      return;
    }

    setBusy(true);
    try {
      const chatIds = customers
        .filter((c) => !c.blocked && /^\d+$/.test(c.telegramId))
        .map((c) => c.telegramId);
      const res = await sendAnnouncement(
        actor,
        {
          targetType,
          targetCustomerId: targetCustomer?.id || '',
          targetTelegramId: targetCustomer?.telegramId || '',
          title,
          message,
        },
        chatIds,
      );
      setTitle('');
      setMessage('');
      onToast(
        'success',
        res.status === 'sent'
          ? `Delivered to ${res.sentCount} Telegram recipient(s).`
          : 'Queued in Firestore for your Python Telegram bot watcher.',
      );
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6 animate-fenix-in">
      <div className="space-y-1">
        <h2 className="font-display text-2xl font-semibold text-white">Announcements & Messages</h2>
        <p className="text-sm text-[#a1a1aa]">
          Dispatch store-wide broadcasts or direct messages synchronized with your Telegram bot.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-[#111114] border border-[#232329] rounded-xl p-6 space-y-4"
      >
        <div className="flex items-center gap-1 p-1 bg-[#09090b] border border-[#232329] rounded-lg w-fit">
          {canBroadcast && (
            <button
              type="button"
              onClick={() => setTargetType('broadcast')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                targetType === 'broadcast'
                  ? 'bg-[#f97316] text-[#09090b]'
                  : 'text-[#a1a1aa] hover:text-white'
              }`}
            >
              Broadcast All
            </button>
          )}
          <button
            type="button"
            onClick={() => setTargetType('individual')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              targetType === 'individual'
                ? 'bg-[#f97316] text-[#09090b]'
                : 'text-[#a1a1aa] hover:text-white'
            }`}
          >
            Direct Message
          </button>
        </div>

        {targetType === 'individual' && (
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#d4d4d8]">Recipient Customer</label>
            <select
              value={targetCustomerId}
              onChange={(e) => setTargetCustomerId(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#09090b] border border-[#232329] rounded-lg text-white focus:outline-none focus:border-[#f97316]"
            >
              <option value="">Select customer…</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.displayName} ({c.customerCode})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[#d4d4d8]">Subject / Title</label>
          <input
            required
            maxLength={LIMITS.announcementTitle}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Weekend restock or order update"
            className="w-full px-3 py-2 text-sm bg-[#09090b] border border-[#232329] rounded-lg text-white placeholder-[#71717a] focus:outline-none focus:border-[#f97316]"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[#d4d4d8]">Message</label>
          <textarea
            rows={4}
            required
            maxLength={LIMITS.announcementMessage}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Write your Telegram announcement…"
            className="w-full px-3 py-2 text-sm bg-[#09090b] border border-[#232329] rounded-lg text-white placeholder-[#71717a] focus:outline-none focus:border-[#f97316]"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#f97316] hover:bg-[#ea580c] disabled:opacity-60 text-[#09090b] rounded-lg transition-colors"
          >
            <Send className="w-3.5 h-3.5" />
            {busy ? 'Dispatching…' : targetType === 'broadcast' ? 'Queue Broadcast' : 'Send Direct Message'}
          </button>
        </div>
      </form>

      <div className="bg-[#111114] border border-[#232329] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#232329]">
          <h3 className="font-display text-base font-semibold text-white">Dispatch History</h3>
        </div>
        {announcements.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#a1a1aa]">No announcements sent yet.</div>
        ) : (
          <div className="divide-y divide-[#232329]">
            {announcements.map((a) => (
              <div key={a.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 text-xs text-[#71717a]">
                    <span className="capitalize text-[#f97316] font-medium">{a.targetType}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatTimestamp(a.createdAt)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{a.createdBy}</span>
                  </div>
                  <p className="text-sm font-medium text-white">{a.title}</p>
                  <p className="text-xs text-[#a1a1aa] line-clamp-2">{a.message}</p>
                </div>
                <div className="text-right shrink-0 text-xs">
                  <p className={a.status === 'sent' ? 'text-emerald-400 font-medium' : 'text-amber-400 font-medium'}>
                    {a.status === 'sent' ? `Sent (${a.sentCount})` : 'Queued for Bot'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
