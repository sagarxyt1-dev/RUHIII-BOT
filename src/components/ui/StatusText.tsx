import type { AdminRole, OrderStatus, PaymentStatus, TicketStatus, VoucherStatus } from '../../lib/types';

export function OrderStatusText({ status }: { status: OrderStatus }) {
  const styles: Record<OrderStatus, { label: string; color: string }> = {
    pending: { label: 'Pending', color: 'text-amber-400' },
    approved: { label: 'Approved', color: 'text-sky-400' },
    completed: { label: 'Completed', color: 'text-emerald-400' },
    rejected: { label: 'Rejected', color: 'text-rose-400' },
    cancelled: { label: 'Cancelled', color: 'text-zinc-400' },
  };
  const item = styles[status] || styles.pending;
  return <span className={`text-xs font-medium whitespace-nowrap ${item.color}`}>{item.label}</span>;
}

export function PaymentStatusText({ status }: { status: PaymentStatus }) {
  const styles: Record<PaymentStatus, { label: string; color: string }> = {
    unpaid: { label: 'Unpaid', color: 'text-zinc-400' },
    awaiting_verification: { label: 'Awaiting Check', color: 'text-amber-400' },
    verified: { label: 'Verified', color: 'text-emerald-400' },
    rejected: { label: 'Rejected', color: 'text-rose-400' },
  };
  const item = styles[status] || styles.unpaid;
  return <span className={`text-xs font-medium whitespace-nowrap ${item.color}`}>{item.label}</span>;
}

export function VoucherStatusText({ status }: { status: VoucherStatus }) {
  const styles: Record<VoucherStatus, { label: string; color: string }> = {
    available: { label: 'Available', color: 'text-emerald-400' },
    assigned: { label: 'Assigned', color: 'text-amber-400' },
    redeemed: { label: 'Redeemed', color: 'text-zinc-400' },
    revoked: { label: 'Revoked', color: 'text-rose-400' },
  };
  const item = styles[status] || styles.available;
  return <span className={`text-xs font-medium whitespace-nowrap ${item.color}`}>{item.label}</span>;
}

export function TicketStatusText({ status }: { status: TicketStatus }) {
  const styles: Record<TicketStatus, { label: string; color: string }> = {
    open: { label: 'Open', color: 'text-amber-400' },
    in_progress: { label: 'In Progress', color: 'text-sky-400' },
    resolved: { label: 'Resolved', color: 'text-emerald-400' },
  };
  const item = styles[status] || styles.open;
  return <span className={`text-xs font-medium whitespace-nowrap ${item.color}`}>{item.label}</span>;
}

export function RoleText({ role }: { role: AdminRole }) {
  const styles: Record<AdminRole, { label: string; color: string }> = {
    super_admin: { label: 'Super Admin', color: 'text-[#f97316]' },
    manager: { label: 'Manager', color: 'text-sky-400' },
    support: { label: 'Support', color: 'text-zinc-300' },
  };
  const item = styles[role];
  return <span className={`text-xs font-medium whitespace-nowrap ${item.color}`}>{item.label}</span>;
}
