import { useMemo, useState, type FormEvent } from 'react';
import { Plus, Eye, EyeOff, Trash2, Ban } from 'lucide-react';
import type { AdminRole, Product, Voucher, VoucherStatus } from '../../lib/types';
import { formatTimestamp, LIMITS } from '../../lib/types';
import {
  addVoucher,
  removeVoucher,
  updateVoucherStatus,
} from '../../lib/storeService';
import { VoucherStatusText } from '../ui/StatusText';

interface Props {
  vouchers: Voucher[];
  products: Product[];
  actor: { uid: string; email: string; role: AdminRole };
  onToast: (kind: 'success' | 'error', msg: string) => void;
}

export function VouchersView({ vouchers, products, actor, onToast }: Props) {
  const [productId, setProductId] = useState(products[0]?.id || '');
  const [codesInput, setCodesInput] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [statusFilter, setStatusFilter] = useState<'all' | VoucherStatus>('all');

  const isSuper = actor.role === 'super_admin';

  const filtered = useMemo(() => {
    return vouchers.filter((v) => statusFilter === 'all' || v.status === statusFilter);
  }, [vouchers, statusFilter]);

  function toggleReveal(id: string) {
    setRevealed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function maskCode(code: string): string {
    if (code.length <= 6) return '••••••';
    return `${code.slice(0, 4)}••••${code.slice(-3)}`;
  }

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    const targetProduct = products.find((p) => p.id === (productId || products[0]?.id));
    if (!targetProduct) {
      onToast('error', 'Create a product first before adding vouchers.');
      return;
    }
    const lines = codesInput
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length >= 4);
    if (lines.length === 0) {
      onToast('error', 'Enter at least one authorized voucher code (min 4 characters).');
      return;
    }

    setBusy(true);
    try {
      for (const code of lines.slice(0, 25)) {
        await addVoucher(actor, targetProduct, code, notes);
      }
      setCodesInput('');
      setNotes('');
      onToast('success', `Added ${Math.min(lines.length, 25)} authorized voucher(s).`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to add vouchers.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6 animate-fenix-in">
      <div className="space-y-1">
        <h2 className="font-display text-2xl font-semibold text-white">Authorized Voucher Inventory</h2>
        <p className="text-sm text-[#a1a1aa]">
          Stored strictly behind administrator Firestore rules. Only distribute officially authorized distributor codes.
        </p>
      </div>

      {/* Add / Bulk Import Form */}
      <form
        onSubmit={handleAdd}
        className="bg-[#111114] border border-[#232329] rounded-xl p-6 space-y-4"
      >
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#d4d4d8]" htmlFor="vch-product">
              Product
            </label>
            <select
              id="vch-product"
              value={productId || products[0]?.id || ''}
              onChange={(e) => setProductId(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#09090b] border border-[#232329] rounded-lg text-white focus:outline-none focus:border-[#f97316]"
            >
              {products.length === 0 ? (
                <option value="">No products available</option>
              ) : (
                products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#d4d4d8]" htmlFor="vch-notes">
              Batch Note (optional)
            </label>
            <input
              id="vch-notes"
              maxLength={LIMITS.voucherNotes}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Vendor batch ID or expiry note"
              className="w-full px-3 py-2 text-sm bg-[#09090b] border border-[#232329] rounded-lg text-white placeholder-[#71717a] focus:outline-none focus:border-[#f97316]"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label className="text-xs font-medium text-[#d4d4d8]" htmlFor="vch-codes">
              Authorized Voucher Codes (one per line, up to 25 per batch)
            </label>
            <textarea
              id="vch-codes"
              rows={3}
              required
              value={codesInput}
              onChange={(e) => setCodesInput(e.target.value)}
              placeholder="AUTH-2026-XXXX-0001&#10;AUTH-2026-XXXX-0002"
              className="w-full px-3 py-2 font-mono text-xs bg-[#09090b] border border-[#232329] rounded-lg text-white placeholder-[#71717a] focus:outline-none focus:border-[#f97316]"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={busy || products.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#f97316] hover:bg-[#ea580c] disabled:opacity-50 text-[#09090b] rounded-lg transition-colors"
          >
            <Plus className="w-4 h-4" />
            {busy ? 'Saving…' : 'Add to Inventory'}
          </button>
        </div>
      </form>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#111114] border border-[#232329] rounded-lg w-fit">
        {(['all', 'available', 'assigned', 'redeemed', 'revoked'] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
              statusFilter === s
                ? 'bg-[#f97316] text-[#09090b]'
                : 'text-[#a1a1aa] hover:text-white'
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {/* Voucher Table */}
      <div className="bg-[#111114] border border-[#232329] rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#a1a1aa]">
            No vouchers found in this state.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#232329] text-xs font-medium text-[#71717a]">
                  <th className="py-3 px-5">Code</th>
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Notes</th>
                  <th className="py-3 px-4">Added</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#232329] text-sm">
                {filtered.map((v) => {
                  const isOpen = revealed.has(v.id);
                  return (
                    <tr key={v.id} className="hover:bg-[#17171b]/70 transition-colors">
                      <td className="py-3 px-5 font-mono text-xs text-white whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <span>{isOpen ? v.code : maskCode(v.code)}</span>
                          <button
                            type="button"
                            onClick={() => toggleReveal(v.id)}
                            className="text-[#71717a] hover:text-white"
                            aria-label={isOpen ? 'Hide voucher code' : 'Reveal voucher code'}
                          >
                            {isOpen ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[#d4d4d8] truncate max-w-[200px]">
                        {v.productName}
                      </td>
                      <td className="py-3 px-4">
                        <VoucherStatusText status={v.status} />
                      </td>
                      <td className="py-3 px-4 text-xs text-[#71717a] truncate max-w-[200px]">
                        {v.notes || '—'}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#71717a] whitespace-nowrap">
                        {formatTimestamp(v.createdAt)}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {v.status === 'available' && (
                            <button
                              type="button"
                              onClick={() =>
                                updateVoucherStatus(actor, v, 'revoked')
                                  .then(() => onToast('success', 'Voucher revoked.'))
                                  .catch((e) => onToast('error', e.message))
                              }
                              className="p-1.5 text-[#a1a1aa] hover:text-amber-400 border border-[#232329] rounded-md"
                              title="Revoke voucher"
                              aria-label="Revoke voucher"
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {isSuper && (
                            <button
                              type="button"
                              onClick={() =>
                                removeVoucher(actor, v)
                                  .then(() => onToast('success', 'Voucher deleted.'))
                                  .catch((e) => onToast('error', e.message))
                              }
                              className="p-1.5 text-[#a1a1aa] hover:text-rose-400 border border-[#232329] rounded-md"
                              title="Delete voucher"
                              aria-label="Delete voucher"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
