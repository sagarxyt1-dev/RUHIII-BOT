import { useMemo, useState } from 'react';
import {
  Search,
  Download,
  QrCode,
  X,
  CheckCircle2,
  XCircle,
  Send,
} from 'lucide-react';
import type {
  AdminRole,
  Order,
  OrderStatus,
  StoreSettings,
  Voucher,
} from '../../lib/types';
import { exportToCsv, formatInr, formatTimestamp } from '../../lib/types';
import {
  addOrderNote,
  fetchUpiQr,
  verifyAndUpdateOrder,
} from '../../lib/storeService';
import { OrderStatusText, PaymentStatusText } from '../ui/StatusText';

interface Props {
  orders: Order[];
  vouchers: Voucher[];
  settings: StoreSettings;
  actor: { uid: string; email: string; role: AdminRole };
  onToast: (kind: 'success' | 'error', msg: string) => void;
}

const FILTER_TABS: { value: 'all' | OrderStatus; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'completed', label: 'Completed' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'cancelled', label: 'Cancelled' },
];

export function OrdersView({ orders, vouchers, settings, actor, onToast }: Props) {
  const [filter, setFilter] = useState<'all' | OrderStatus>('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Order | null>(null);
  const [selectedVoucherId, setSelectedVoucherId] = useState('');
  const [adminNote, setAdminNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [qrModal, setQrModal] = useState<{ order: Order; url: string; uri: string } | null>(null);

  const canManage = actor.role === 'super_admin' || actor.role === 'manager';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (filter !== 'all' && o.status !== filter) return false;
      if (!q) return true;
      return (
        o.orderCode.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerEmail.toLowerCase().includes(q) ||
        o.productName.toLowerCase().includes(q) ||
        o.paymentReference.toLowerCase().includes(q)
      );
    });
  }, [orders, filter, search]);

  const matchingVouchers = useMemo(() => {
    if (!selected) return [];
    return vouchers.filter(
      (v) => v.productId === selected.productId && v.status === 'available',
    );
  }, [selected, vouchers]);

  function openOrder(order: Order) {
    setSelected(order);
    setAdminNote(order.adminNote || '');
    setSelectedVoucherId(order.assignedVoucherId || '');
  }

  async function handleAction(opts: {
    status: OrderStatus;
    verifyPayment?: boolean;
    rejectPayment?: boolean;
  }) {
    if (!selected) return;
    setBusy(true);
    try {
      const voucher =
        vouchers.find((v) => v.id === selectedVoucherId) || null;
      const res = await verifyAndUpdateOrder(actor, selected, {
        status: opts.status,
        verifyPayment: opts.verifyPayment,
        rejectPayment: opts.rejectPayment,
        voucher,
        adminNote,
      });
      onToast(
        'success',
        `Order ${selected.orderCode} updated to ${opts.status}${res.telegramDelivered ? ' and customer notified on Telegram.' : '.'}`,
      );
      setSelected(null);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to update order.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveNote() {
    if (!selected) return;
    setBusy(true);
    try {
      await addOrderNote(actor, selected, adminNote);
      onToast('success', 'Internal note saved.');
      setSelected({ ...selected, adminNote });
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to save note.');
    } finally {
      setBusy(false);
    }
  }

  async function handleShowQr(order: Order) {
    try {
      const res = await fetchUpiQr({
        upiId: settings.upiId,
        payeeName: settings.upiPayeeName,
        amountInr: order.amountInr,
        orderCode: order.orderCode,
      });
      setQrModal({ order, url: res.qrDataUrl, uri: res.upiUri });
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Configure a valid UPI ID in Settings first.');
    }
  }

  function handleExportCsv() {
    exportToCsv(
      `fenix-orders-${filter}-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Order Code',
        'Customer Name',
        'Email',
        'Telegram ID',
        'Product',
        'Duration',
        'Amount (INR)',
        'Payment Method',
        'UTR Reference',
        'Payment Status',
        'Order Status',
        'Created At',
      ],
      filtered.map((o) => [
        o.orderCode,
        o.customerName,
        o.customerEmail,
        o.telegramId,
        o.productName,
        o.durationLabel,
        o.amountInr,
        o.paymentMethod,
        o.paymentReference,
        o.paymentStatus,
        o.status,
        formatTimestamp(o.createdAt),
      ]),
    );
  }

  return (
    <div className="space-y-6 animate-fenix-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-semibold text-white">Order Management</h2>
          <p className="text-sm text-[#a1a1aa]">
            Verify UPI payments manually before approving or delivering voucher codes.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filtered.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border border-[#2d2d35] hover:bg-[#17171b] disabled:opacity-40 text-white rounded-lg transition-colors whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Export CSV ({filtered.length})
        </button>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#111114] border border-[#232329] rounded-lg w-fit">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setFilter(tab.value)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filter === tab.value
                  ? 'bg-[#f97316] text-[#09090b]'
                  : 'text-[#a1a1aa] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-80">
          <Search className="w-4 h-4 text-[#71717a] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order ID, email, UTR…"
            className="w-full pl-9 pr-3 py-2 text-sm bg-[#111114] border border-[#232329] rounded-lg text-white placeholder-[#71717a] focus:outline-none focus:border-[#f97316]"
          />
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-[#111114] border border-[#232329] rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <p className="text-sm text-[#a1a1aa]">No orders match this view.</p>
            <p className="text-xs text-[#71717a]">
              New orders from the Telegram bot or Bot Preview appear here in real time.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#232329] text-xs font-medium text-[#71717a]">
                  <th className="py-3 px-5">Order ID</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">UTR Reference</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Payment</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#232329] text-sm">
                {filtered.map((o) => (
                  <tr key={o.id} className="hover:bg-[#17171b]/70 transition-colors">
                    <td className="py-3 px-5 font-mono text-xs text-white whitespace-nowrap">
                      <div>{o.orderCode}</div>
                      <div className="text-[11px] text-[#71717a] mt-0.5">
                        {formatTimestamp(o.createdAt)}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-[#f4f4f5] truncate max-w-[180px]">{o.customerName}</p>
                      <p className="text-xs text-[#71717a] truncate max-w-[180px]">{o.customerEmail}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-[#d4d4d8] truncate max-w-[190px]">{o.productName}</p>
                      <p className="text-xs text-[#71717a]">{o.durationLabel}</p>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#a1a1aa] whitespace-nowrap">
                      {o.paymentReference || '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-white tabular-nums whitespace-nowrap">
                      {formatInr(o.amountInr)}
                    </td>
                    <td className="py-3 px-4">
                      <PaymentStatusText status={o.paymentStatus} />
                    </td>
                    <td className="py-3 px-4">
                      <OrderStatusText status={o.status} />
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleShowQr(o)}
                          className="p-1.5 text-[#a1a1aa] hover:text-[#f97316] border border-[#232329] rounded-md transition-colors"
                          title="Generate UPI QR"
                          aria-label={`Generate UPI QR for ${o.orderCode}`}
                        >
                          <QrCode className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openOrder(o)}
                          className="px-3 py-1.5 text-xs font-medium bg-[#17171b] hover:bg-[#232329] text-white rounded-md transition-colors"
                        >
                          Manage
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Order Fulfillment Drawer / Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-end bg-black/75 p-0 sm:p-4">
          <div className="w-full max-w-lg h-full sm:h-auto sm:max-h-[92vh] overflow-y-auto bg-[#111114] border border-[#232329] sm:rounded-xl p-6 space-y-5 animate-fenix-in">
            <div className="flex items-start justify-between gap-4 border-b border-[#232329] pb-4">
              <div>
                <p className="font-mono text-xs text-[#f97316]">{selected.orderCode}</p>
                <h3 className="font-display text-lg font-semibold text-white mt-0.5">
                  {selected.productName}
                </h3>
                <p className="text-xs text-[#71717a] mt-1">
                  {selected.customerName} · {selected.customerEmail}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="text-[#71717a] hover:text-white p-1"
                aria-label="Close order panel"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-xs text-[#71717a]">Amount</p>
                <p className="font-mono text-white font-semibold tabular-nums mt-0.5">
                  {formatInr(selected.amountInr)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#71717a]">Payment Reference (UTR)</p>
                <p className="font-mono text-white text-xs mt-1 break-all">
                  {selected.paymentReference || 'Not submitted yet'}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#71717a]">Payment Status</p>
                <div className="mt-1">
                  <PaymentStatusText status={selected.paymentStatus} />
                </div>
              </div>
              <div>
                <p className="text-xs text-[#71717a]">Order Status</p>
                <div className="mt-1">
                  <OrderStatusText status={selected.status} />
                </div>
              </div>
            </div>

            {selected.deliveredCode && (
              <div className="p-3 bg-[#17171b] border border-[#232329] rounded-lg space-y-1">
                <p className="text-xs text-[#71717a]">Delivered Authorized Voucher</p>
                <p className="font-mono text-sm text-emerald-400 break-all">
                  {selected.deliveredCode}
                </p>
              </div>
            )}

            {canManage && selected.status !== 'completed' && (
              <div className="space-y-2">
                <label className="text-xs font-medium text-[#d4d4d8]" htmlFor="voucher-select">
                  Assign Authorized Voucher (optional)
                </label>
                <select
                  id="voucher-select"
                  value={selectedVoucherId}
                  onChange={(e) => setSelectedVoucherId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#09090b] border border-[#232329] rounded-lg text-white focus:outline-none focus:border-[#f97316]"
                >
                  <option value="">No voucher selected</option>
                  {matchingVouchers.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.code.slice(0, 8)}••• ({v.productName})
                    </option>
                  ))}
                </select>
                {matchingVouchers.length === 0 && (
                  <p className="text-xs text-[#71717a]">
                    No available vouchers for this product. Add codes under Vouchers to assign automatically.
                  </p>
                )}
              </div>
            )}

            <div className="space-y-2">
              <label className="text-xs font-medium text-[#d4d4d8]" htmlFor="admin-note-input">
                Admin Note / Fulfillment Message
              </label>
              <textarea
                id="admin-note-input"
                rows={3}
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                maxLength={400}
                placeholder="Verification details or instructions included in customer notification…"
                className="w-full px-3 py-2 text-sm bg-[#09090b] border border-[#232329] rounded-lg text-white placeholder-[#71717a] focus:outline-none focus:border-[#f97316]"
              />
            </div>

            {canManage ? (
              <div className="space-y-2.5 pt-2 border-t border-[#232329]">
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleAction({ status: 'approved', verifyPayment: true })}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/30 rounded-lg transition-colors"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Verify & Approve
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleAction({ status: 'rejected', rejectPayment: true })}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 rounded-lg transition-colors"
                  >
                    <XCircle className="w-4 h-4" />
                    Reject Payment
                  </button>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleAction({ status: 'completed', verifyPayment: true })}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-[#f97316] hover:bg-[#ea580c] disabled:opacity-50 text-[#09090b] rounded-lg transition-colors"
                >
                  <Send className="w-4 h-4" />
                  Verify, Deliver & Complete Order
                </button>
                <p className="text-[11px] text-[#71717a] text-center">
                  Only confirm completion after verifying incoming UPI funds in your bank app.
                </p>
              </div>
            ) : (
              <div className="pt-2 border-t border-[#232329] flex justify-end">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSaveNote}
                  className="px-4 py-2 text-xs font-semibold bg-[#f97316] hover:bg-[#ea580c] text-[#09090b] rounded-lg"
                >
                  Save Internal Note
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Scannable UPI QR Modal */}
      {qrModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="max-w-xs w-full bg-[#111114] border border-[#232329] rounded-xl p-6 space-y-4 text-center animate-fenix-in">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs text-[#f97316]">{qrModal.order.orderCode}</span>
              <button
                type="button"
                onClick={() => setQrModal(null)}
                className="text-[#71717a] hover:text-white"
                aria-label="Close QR code modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-white rounded-lg p-3 inline-block mx-auto">
              <img src={qrModal.url} alt={`UPI QR for ${qrModal.order.orderCode}`} className="w-52 h-52" />
            </div>
            <div className="space-y-1">
              <p className="font-mono text-lg font-semibold text-white tabular-nums">
                {formatInr(qrModal.order.amountInr)}
              </p>
              <p className="text-xs text-[#a1a1aa] break-all">{settings.upiId}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
