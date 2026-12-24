import { useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { ArrowRight, Download, PlusCircle } from 'lucide-react';
import type { Customer, Order, Product, Voucher } from '../../lib/types';
import { formatInr, formatTimestamp, isSameDay, exportToCsv } from '../../lib/types';
import { OrderStatusText, PaymentStatusText } from '../ui/StatusText';
import type { NavTab } from '../SidebarLayout';

interface Props {
  products: Product[];
  orders: Order[];
  customers: Customer[];
  vouchers: Voucher[];
  canManageCatalog: boolean;
  seeding: boolean;
  onSeedCatalog: () => void;
  onNavigate: (tab: NavTab) => void;
}

export function OverviewView({
  products,
  orders,
  customers,
  vouchers,
  canManageCatalog,
  seeding,
  onSeedCatalog,
  onNavigate,
}: Props) {
  const stats = useMemo(() => {
    const today = new Date();
    const pending = orders.filter((o) => o.status === 'pending').length;
    const completed = orders.filter((o) => o.status === 'completed').length;
    const cancelled = orders.filter(
      (o) => o.status === 'cancelled' || o.status === 'rejected',
    ).length;
    const todayOrders = orders.filter((o) => isSameDay(o.createdAt, today)).length;
    const totalRevenue = orders
      .filter((o) => o.paymentStatus === 'verified')
      .reduce((acc, o) => acc + (Number(o.amountInr) || 0), 0);
    const availableVouchers = vouchers.filter((v) => v.status === 'available').length;
    return {
      totalUsers: customers.length,
      totalOrders: orders.length,
      pending,
      completed,
      cancelled,
      todayOrders,
      totalRevenue,
      availableVouchers,
    };
  }, [orders, customers, vouchers]);

  // Build 7-day rolling revenue chart from real Firestore orders
  const chartData = useMemo(() => {
    const days: { key: string; label: string; revenue: number; orders: number }[] = [];
    const now = new Date();
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      days.push({ key, label, revenue: 0, orders: 0 });
    }
    const map = new Map(days.map((d) => [d.key, d]));
    for (const o of orders) {
      if (!o.createdAt || typeof o.createdAt.toDate !== 'function') continue;
      const key = o.createdAt.toDate().toISOString().slice(0, 10);
      const bucket = map.get(key);
      if (bucket) {
        bucket.orders += 1;
        if (o.paymentStatus === 'verified') {
          bucket.revenue += Number(o.amountInr) || 0;
        }
      }
    }
    return days;
  }, [orders]);

  const recentOrders = orders.slice(0, 6);

  function handleExportSummary() {
    exportToCsv(
      `fenix-orders-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Order ID', 'Customer', 'Email', 'Product', 'Amount (INR)', 'Payment', 'Status', 'Created'],
      orders.map((o) => [
        o.orderCode,
        o.customerName,
        o.customerEmail,
        o.productName,
        o.amountInr,
        o.paymentStatus,
        o.status,
        formatTimestamp(o.createdAt),
      ]),
    );
  }

  return (
    <div className="space-y-8 animate-fenix-in">
      {/* Top Action Strip */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-semibold text-white tracking-tight">
            Store Overview
          </h2>
          <p className="text-sm text-[#a1a1aa]">
            Real-time Firestore metrics shared with your Python Telegram bot.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {products.length === 0 && canManageCatalog && (
            <button
              type="button"
              onClick={onSeedCatalog}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#f97316] hover:bg-[#ea580c] disabled:opacity-60 text-[#09090b] rounded-lg transition-colors whitespace-nowrap"
            >
              <PlusCircle className="w-4 h-4" />
              {seeding ? 'Loading Catalog…' : 'Load Starter Catalog'}
            </button>
          )}
          <button
            type="button"
            onClick={handleExportSummary}
            disabled={orders.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border border-[#2d2d35] hover:bg-[#17171b] disabled:opacity-40 text-[#f4f4f5] rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export Orders CSV
          </button>
        </div>
      </div>

      {/* Primary KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#111114] border border-[#232329] rounded-xl p-5 space-y-2">
          <p className="text-xs text-[#a1a1aa]">Total Revenue (Verified)</p>
          <p className="font-mono text-2xl font-semibold text-white tabular-nums">
            {formatInr(stats.totalRevenue)}
          </p>
          <p className="text-xs text-[#71717a]">{stats.completed} completed orders</p>
        </div>
        <div className="bg-[#111114] border border-[#232329] rounded-xl p-5 space-y-2">
          <p className="text-xs text-[#a1a1aa]">Total Orders</p>
          <p className="font-mono text-2xl font-semibold text-white tabular-nums">
            {stats.totalOrders}
          </p>
          <p className="text-xs text-[#71717a] tabular-nums">
            {stats.todayOrders} placed today
          </p>
        </div>
        <div className="bg-[#111114] border border-[#232329] rounded-xl p-5 space-y-2">
          <p className="text-xs text-[#a1a1aa]">Pending Verification</p>
          <p className="font-mono text-2xl font-semibold text-[#f97316] tabular-nums">
            {stats.pending}
          </p>
          <p className="text-xs text-[#71717a] tabular-nums">
            {stats.cancelled} cancelled / rejected
          </p>
        </div>
        <div className="bg-[#111114] border border-[#232329] rounded-xl p-5 space-y-2">
          <p className="text-xs text-[#a1a1aa]">Total Customers</p>
          <p className="font-mono text-2xl font-semibold text-white tabular-nums">
            {stats.totalUsers}
          </p>
          <p className="text-xs text-[#71717a] tabular-nums">
            {stats.availableVouchers} vouchers in stock
          </p>
        </div>
      </section>

      {/* Starter Onboarding Banner when empty */}
      {products.length === 0 && (
        <section className="bg-[#111114] border border-[#232329] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 max-w-xl">
            <h3 className="font-display text-base font-semibold text-white">
              Your catalog is empty
            </h3>
            <p className="text-sm text-[#a1a1aa]">
              Add products manually under Products, or load 5 pre-styled digital subscription plans with sample authorized vouchers to test your Telegram bot preview immediately.
            </p>
          </div>
          {canManageCatalog && (
            <button
              type="button"
              onClick={onSeedCatalog}
              disabled={seeding}
              className="px-4 py-2.5 text-sm font-semibold bg-[#f97316] hover:bg-[#ea580c] text-[#09090b] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {seeding ? 'Loading…' : 'Load Starter Catalog'}
            </button>
          )}
        </section>
      )}

      {/* Revenue & Orders Trend Chart + Compact Breakdown */}
      <section className="grid lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 bg-[#111114] border border-[#232329] rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-6">
            <div>
              <h3 className="font-display text-base font-semibold text-white">
                Verified Revenue (Last 7 Days)
              </h3>
              <p className="text-xs text-[#71717a] mt-0.5">
                Counts only orders with manually verified payments.
              </p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="fenixOrange" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f97316" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#f97316" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#232329" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke="#71717a"
                  tick={{ fontSize: 12, fill: '#71717a' }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke="#71717a"
                  tick={{ fontSize: 12, fill: '#71717a' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `₹${v}`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#17171b',
                    border: '1px solid #2d2d35',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#f4f4f5',
                  }}
                  formatter={(value) => [formatInr(Number(value ?? 0)), 'Verified Revenue']}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#f97316"
                  strokeWidth={2}
                  fill="url(#fenixOrange)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 bg-[#111114] border border-[#232329] rounded-xl p-6 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <h3 className="font-display text-base font-semibold text-white">Quick Actions</h3>
            <div className="divide-y divide-[#232329]">
              {[
                { label: 'Review pending orders', tab: 'orders' as NavTab, meta: `${stats.pending} waiting` },
                { label: 'Manage subscription catalog', tab: 'products' as NavTab, meta: `${products.length} plans` },
                { label: 'Open interactive bot preview', tab: 'simulator' as NavTab, meta: 'Live Firestore' },
                { label: 'Download Python bot package', tab: 'botdocs' as NavTab, meta: '9 source files' },
              ].map((item) => (
                <button
                  key={item.tab}
                  type="button"
                  onClick={() => onNavigate(item.tab)}
                  className="w-full py-3 flex items-center justify-between gap-3 text-left hover:text-[#f97316] transition-colors group"
                >
                  <div>
                    <p className="text-sm font-medium text-[#f4f4f5] group-hover:text-[#f97316] transition-colors">
                      {item.label}
                    </p>
                    <p className="text-xs text-[#71717a]">{item.meta}</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#71717a] group-hover:text-[#f97316] shrink-0" />
                </button>
              ))}
            </div>
          </div>
          <div className="pt-4 border-t border-[#232329] flex items-center justify-between text-xs text-[#71717a]">
            <span>Currency</span>
            <span className="font-mono text-[#f4f4f5]">INR (₹)</span>
          </div>
        </div>
      </section>

      {/* Recent Orders Table */}
      <section className="bg-[#111114] border border-[#232329] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#232329] flex items-center justify-between gap-4">
          <h3 className="font-display text-base font-semibold text-white">Recent Orders</h3>
          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className="text-xs font-medium text-[#f97316] hover:underline whitespace-nowrap"
          >
            View all orders
          </button>
        </div>

        {recentOrders.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm text-[#a1a1aa]">No orders yet.</p>
            <p className="text-xs text-[#71717a]">
              Place a live test order from the Bot Preview tab or connect your Python Telegram bot.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#232329] text-xs font-medium text-[#71717a]">
                  <th className="py-3 px-6">Order ID</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Payment</th>
                  <th className="py-3 px-6">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#232329] text-sm">
                {recentOrders.map((o) => (
                  <tr key={o.id} className="hover:bg-[#17171b]/70 transition-colors">
                    <td className="py-3 px-6 font-mono text-xs text-white whitespace-nowrap">
                      {o.orderCode}
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-[#f4f4f5] truncate max-w-[180px]">{o.customerName}</p>
                      <p className="text-xs text-[#71717a] truncate max-w-[180px]">{o.customerEmail}</p>
                    </td>
                    <td className="py-3 px-4 text-[#d4d4d8] truncate max-w-[200px]">
                      {o.productName}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-white tabular-nums whitespace-nowrap">
                      {formatInr(o.amountInr)}
                    </td>
                    <td className="py-3 px-4">
                      <PaymentStatusText status={o.paymentStatus} />
                    </td>
                    <td className="py-3 px-6">
                      <OrderStatusText status={o.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
