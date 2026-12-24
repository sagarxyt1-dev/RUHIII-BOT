import type { Timestamp } from 'firebase/firestore';

export const BOOTSTRAPPED_OWNER_EMAIL = 'shrijalfool6@gmail.com';
export const BOOTSTRAPPED_OWNER_EMAILS = [
  'shrijalfool6@gmail.com',
  'sagarxyt1@gmail.com',
];

export const EMAIL_REGEX = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const ID_REGEX = /^[a-zA-Z0-9_\-]+$/;
export const CODE_REGEX = /^[A-Z0-9\-]+$/;

export const LIMITS = {
  productName: 100,
  productCategory: 50,
  productDescription: 1200,
  productDuration: 40,
  productFeaturesMax: 8,
  productFeatureLen: 120,
  voucherCode: 160,
  voucherNotes: 300,
  displayName: 80,
  email: 254,
  adminNote: 400,
  subject: 120,
  message: 1500,
  announcementTitle: 120,
  announcementMessage: 2000,
  welcomeMessage: 1000,
  maintenanceMessage: 500,
};

export type AdminRole = 'super_admin' | 'manager' | 'support';
export type VoucherStatus = 'available' | 'assigned' | 'redeemed' | 'revoked';
export type PaymentMethod = 'upi' | 'qr';
export type PaymentStatus = 'unpaid' | 'awaiting_verification' | 'verified' | 'rejected';
export type OrderStatus = 'pending' | 'approved' | 'completed' | 'rejected' | 'cancelled';
export type TicketStatus = 'open' | 'in_progress' | 'resolved';
export type TransactionType = 'payment_verified' | 'payment_rejected' | 'refund' | 'adjustment';

export interface AdminUser {
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
  active: boolean;
  addedBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  description: string;
  priceInr: number;
  durationLabel: string;
  imageUrl: string;
  available: boolean;
  stockCount: number;
  features: string[];
  sortOrder: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Voucher {
  id: string;
  productId: string;
  productName: string;
  code: string;
  status: VoucherStatus;
  assignedOrderId: string;
  assignedCustomerId: string;
  notes: string;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Customer {
  id: string;
  ownerUid: string;
  customerCode: string;
  telegramId: string;
  username: string;
  displayName: string;
  email: string;
  blocked: boolean;
  blockReason: string;
  totalOrders: number;
  totalSpentInr: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Order {
  id: string;
  orderCode: string;
  customerId: string;
  ownerUid: string;
  customerName: string;
  customerEmail: string;
  telegramId: string;
  productId: string;
  productName: string;
  durationLabel: string;
  amountInr: number;
  paymentMethod: PaymentMethod;
  paymentReference: string;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  assignedVoucherId: string;
  deliveredCode: string;
  processingMinutes: number;
  adminNote: string;
  customerNotified: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Transaction {
  id: string;
  orderId: string;
  orderCode: string;
  customerId: string;
  amountInr: number;
  paymentMethod: PaymentMethod;
  referenceId: string;
  type: TransactionType;
  verifiedBy: string;
  note: string;
  createdAt?: Timestamp | null;
}

export interface SupportTicket {
  id: string;
  customerId: string;
  ownerUid: string;
  customerName: string;
  customerEmail: string;
  telegramId: string;
  orderCode: string;
  subject: string;
  message: string;
  status: TicketStatus;
  adminReply: string;
  handledBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Announcement {
  id: string;
  targetType: 'broadcast' | 'individual';
  targetCustomerId: string;
  targetTelegramId: string;
  title: string;
  message: string;
  status: 'queued' | 'sent' | 'failed';
  sentCount: number;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface StoreSettings {
  storeName: string;
  tagline: string;
  welcomeMessage: string;
  processingTimeMinutes: number;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  upiId: string;
  upiPayeeName: string;
  upiEnabled: boolean;
  qrEnabled: boolean;
  supportHandle: string;
  currency: 'INR';
  updatedBy: string;
  updatedAt?: Timestamp | null;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorEmail: string;
  actorRole: AdminRole;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt?: Timestamp | null;
}

export const DEFAULT_SETTINGS: Omit<StoreSettings, 'updatedBy' | 'updatedAt'> = {
  storeName: 'FENIX PREMIUM STORE',
  tagline: 'Authorized Digital Subscriptions & Instant Fulfillment',
  welcomeMessage:
    'Welcome to FENIX PREMIUM STORE. Browse officially authorized plans, track your live orders, and manage your account with rapid manual verification.',
  processingTimeMinutes: 10,
  maintenanceMode: false,
  maintenanceMessage:
    'Scheduled store maintenance is currently underway. New orders will resume shortly.',
  upiId: 'fenixstore@upi',
  upiPayeeName: 'FENIX PREMIUM STORE',
  upiEnabled: true,
  qrEnabled: true,
  supportHandle: '@fenix_support',
  currency: 'INR',
};

export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function formatTimestamp(ts?: Timestamp | null): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Just now';
  return ts.toDate().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function generateId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 10);
  const stamp = Date.now().toString(36).slice(-4);
  return `${prefix}_${stamp}${random}`;
}

export function generateOrderCode(): string {
  const year = new Date().getFullYear();
  const num = Math.floor(1000 + Math.random() * 9000);
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const suf =
    chars[Math.floor(Math.random() * chars.length)] +
    chars[Math.floor(Math.random() * chars.length)];
  return `FNX-${year}-${num}${suf}`;
}

export function generateCustomerCode(seed?: string): string {
  const base = seed ? seed.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase() : '';
  const tail = base.length >= 4 ? base : Math.floor(100000 + Math.random() * 899999).toString();
  return `FNX-${tail}`;
}

export function isSameDay(ts: Timestamp | null | undefined, ref: Date): boolean {
  if (!ts || typeof ts.toDate !== 'function') return false;
  const d = ts.toDate();
  return (
    d.getFullYear() === ref.getFullYear() &&
    d.getMonth() === ref.getMonth() &&
    d.getDate() === ref.getDate()
  );
}

export function safeImageUrl(url: string): string {
  const trimmed = (url || '').trim();
  if (trimmed.startsWith('https://') || trimmed.startsWith('/src/assets/')) {
    return trimmed;
  }
  return '';
}

export function exportToCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
    return `"${neutralized.replace(/"/g, '""')}"`;
  };
  const csv = [
    headers.map(escape).join(','),
    ...rows.map((r) => r.map(escape).join(',')),
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
