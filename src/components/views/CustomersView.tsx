import { useMemo, useState } from 'react';
import { Search, ShieldBan, ShieldCheck, X } from 'lucide-react';
import type { AdminRole, Customer, Order } from '../../lib/types';
import { formatInr, formatTimestamp } from '../../lib/types';
import { toggleCustomerBlock } from '../../lib/storeService';
import { OrderStatusText } from '../ui/StatusText';

interface Props {
  customers: Customer[];
  orders: Order[];
  actor: { uid: string; email: string; role: AdminRole };
  onToast: (kind: 'success' | 'error', msg: string) => void;
}

export function CustomersView({ customers, orders, actor, onToast }: Props) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Customer | null>(null);
  const [blockReason, setBlockReason] = useState('');
  const [busy, setBusy] = useState(false);

  const canManage = actor.role === 'super_admin' || actor.role === 'manager';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (!q) return true;
      return (
        c.displayName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.customerCode.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q) ||
        c.telegramId.toLowerCase().includes(q)
      );
    });
  }, [customers, search]);

  const customerOrders = useMemo(() => {
    if (!selected) return [];
    return orders.filter((o) => o.customerId === selected.id);
  }, [selected, orders]);

  async function handleToggleBlock(c: Customer) {
    setBusy(true);
    try {
      await toggleCustomerBlock(
        actor,
        c.id,
        c.displayName,
        !c.blocked,
        !c.blocked ? blockReason || 'Policy violation' : '',
      );
      setBlockReason('');
      setSelected({ ...c, blocked: !c.blocked, blockReason: !c.blocked ? blockReason : '' });
      onToast('success', c.blocked ? 'Customer unblocked.' : 'Customer blocked.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to update customer status.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6 animate-fenix-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-semibold text-white">Customers</h2>
          <p className="text-sm text-[#a1a1aa]">
            Search registered Telegram and web customers, inspect order history, and moderate access.
          </p>
        </div>
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-[#71717a] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID, name, email, @handle…"
            className="w-full pl-9 pr-3 py-2 text-sm bg-[#111114] border border-[#232329] rounded-lg text-white placeholder-[#71717a] focus:outline-none focus:border-[#f97316]"
          />
        </div>
      </div>

      <div className="bg-[#111114] border border-[#232329] rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-[#a1a1aa]">
            No customers found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#232329] text-xs font-medium text-[#71717a]">
                  <th className="py-3 px-5">Customer ID</th>
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Telegram</th>
                  <th className="py-3 px-4 text-right">Orders</th>
                  <th className="py-3 px-4 text-right">Verified Spend</th>
                  <th className="py-3 px-4">Access</th>
                  <th className="py-3 px-5 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#232329] text-sm">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-[#17171b]/70 transition-colors">
                    <td className="py-3 px-5 font-mono text-xs text-white whitespace-nowrap">
                      {c.customerCode}
                    </td>
                    <td className="py-3 px-4 text-[#f4f4f5] whitespace-nowrap">
                      {c.displayName}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#a1a1aa] truncate max-w-[200px]">
                      {c.email || 'Not set'}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#71717a] whitespace-nowrap">
                      {c.username ? `@${c.username}` : c.telegramId || '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-[#d4d4d8] tabular-nums">
                      {c.totalOrders}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-white tabular-nums whitespace-nowrap">
                      {formatInr(c.totalSpentInr)}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-xs font-medium ${
                          c.blocked ? 'text-rose-400' : 'text-emerald-400'
                        }`}
                      >
                        {c.blocked ? 'Blocked' : 'Active'}
                      </span>
                    </td>
                    <td className="py-3 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelected(c);
                          setBlockReason(c.blockReason || '');
                        }}
                        className="px-3 py-1.5 text-xs font-medium bg-[#17171b] hover:bg-[#232329] text-white rounded-md"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Customer Detail Drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-end bg-black/75 p-0 sm:p-4">
          <div className="w-full max-w-md h-full sm:h-auto sm:max-h-[92vh] overflow-y-auto bg-[#111114] border border-[#232329] sm:rounded-xl p-6 space-y-5 animate-fenix-in">
            <div className="flex items-start justify-between gap-4 border-b border-[#232329] pb-4">
              <div>
                <p className="font-mono text-xs text-[#f97316]">{selected.customerCode}</p>
                <h3 className="font-display text-lg font-semibold text-white">
                  {selected.displayName}
                </h3>
                <p className="text-xs text-[#71717a]">{selected.email || 'No email saved'}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="text-[#71717a] hover:text-white"
                aria-label="Close customer drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {canManage && (
              <div className="space-y-3 pb-4 border-b border-[#232329]">
                {!selected.blocked && (
                  <input
                    value={blockReason}
                    onChange={(e) => setBlockReason(e.target.value)}
                    placeholder="Reason for blocking (optional)"
                    className="w-full px-3 py-2 text-sm bg-[#09090b] border border-[#232329] rounded-lg text-white placeholder-[#71717a] focus:outline-none focus:border-[#f97316]"
                  />
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleToggleBlock(selected)}
                  className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
                    selected.blocked
                      ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30'
                      : 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30'
                  }`}
                >
                  {selected.blocked ? (
                    <>
                      <ShieldCheck className="w-4 h-4" /> Unblock Customer
                    </>
                  ) : (
                    <>
                      <ShieldBan className="w-4 h-4" /> Block Customer
                    </>
                  )}
                </button>
              </div>
            )}

            <div className="space-y-3">
              <h4 className="text-xs font-medium text-[#71717a]">
                Order History ({customerOrders.length})
              </h4>
              {customerOrders.length === 0 ? (
                <p className="text-xs text-[#71717a]">No orders placed yet.</p>
              ) : (
                <div className="divide-y divide-[#232329]">
                  {customerOrders.map((o) => (
                    <div key={o.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <p className="font-mono text-white">{o.orderCode}</p>
                        <p className="text-[#71717a]">
                          {o.productName} · {formatTimestamp(o.createdAt)}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono text-white tabular-nums">{formatInr(o.amountInr)}</p>
                        <OrderStatusText status={o.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
