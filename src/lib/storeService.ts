import {
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  increment,
  getDoc,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { auth, db, storage, handleFirestoreError, OperationType } from './firebase';
import {
  AdminRole,
  AdminUser,
  Announcement,
  DEFAULT_SETTINGS,
  LIMITS,
  Order,
  OrderStatus,
  PaymentMethod,
  Product,
  StoreSettings,
  SupportTicket,
  TicketStatus,
  Voucher,
  VoucherStatus,
  generateCustomerCode,
  generateId,
  generateOrderCode,
  safeImageUrl,
} from './types';

interface ActorContext {
  uid: string;
  email: string;
  role: AdminRole;
}

export async function writeAuditLog(
  actor: ActorContext,
  action: string,
  targetType: string,
  targetId: string,
  summary: string,
): Promise<void> {
  const id = generateId('log');
  const path = `auditLogs/${id}`;
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      id,
      actorUid: actor.uid,
      actorEmail: actor.email.slice(0, LIMITS.email),
      actorRole: actor.role,
      action: action.slice(0, 64),
      targetType: targetType.slice(0, 40),
      targetId: targetId.slice(0, 128),
      summary: summary.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function ensureOwnerAdminDoc(
  uid: string,
  email: string,
  displayName: string,
): Promise<void> {
  const adminRef = doc(db, 'admins', uid);
  try {
    const snap = await getDoc(adminRef);
    if (!snap.exists()) {
      await setDoc(adminRef, {
        uid,
        email: email.toLowerCase().slice(0, LIMITS.email),
        displayName: (displayName || 'Store Owner').slice(0, LIMITS.displayName),
        role: 'super_admin' as AdminRole,
        active: true,
        addedBy: email.toLowerCase(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `admins/${uid}`);
  }
}

export async function ensureDefaultSettings(actorEmail: string): Promise<void> {
  const settingsRef = doc(db, 'settings', 'store');
  try {
    const snap = await getDoc(settingsRef);
    if (!snap.exists()) {
      await setDoc(settingsRef, {
        ...DEFAULT_SETTINGS,
        updatedBy: actorEmail,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/store');
  }
}

// ---------------------------------------------------------
// Product Management & Firebase Storage Upload
// ---------------------------------------------------------
export async function uploadProductImage(file: File): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9.\-_]/g, '_').slice(0, 60);
  const storageRef = ref(storage, `products/${Date.now()}_${safeName}`);
  await uploadBytes(storageRef, file, { contentType: file.type || 'image/jpeg' });
  return getDownloadURL(storageRef);
}

export async function saveProduct(
  actor: ActorContext,
  input: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<string> {
  const id = existingId || generateId('prod');
  const features = input.features
    .map((f) => f.trim().slice(0, LIMITS.productFeatureLen))
    .filter(Boolean)
    .slice(0, LIMITS.productFeaturesMax);

  const payload = {
    name: input.name.trim().slice(0, LIMITS.productName),
    category: input.category.trim().slice(0, LIMITS.productCategory),
    description: input.description.trim().slice(0, LIMITS.productDescription),
    priceInr: Math.max(1, Math.min(1_000_000, Number(input.priceInr) || 1)),
    durationLabel: input.durationLabel.trim().slice(0, LIMITS.productDuration),
    imageUrl: safeImageUrl(input.imageUrl),
    available: Boolean(input.available),
    stockCount: Math.max(0, Math.min(100_000, Math.floor(Number(input.stockCount) || 0))),
    features,
    sortOrder: Math.max(0, Math.min(10_000, Math.floor(Number(input.sortOrder) || 1))),
    updatedAt: serverTimestamp(),
  };

  try {
    if (existingId) {
      await updateDoc(doc(db, 'products', id), payload);
      await writeAuditLog(
        actor,
        'PRODUCT_UPDATED',
        'product',
        id,
        `Updated product "${payload.name}" (INR ${payload.priceInr})`,
      );
    } else {
      await setDoc(doc(db, 'products', id), {
        id,
        ...payload,
        createdAt: serverTimestamp(),
      });
      await writeAuditLog(
        actor,
        'PRODUCT_CREATED',
        'product',
        id,
        `Added product "${payload.name}" (INR ${payload.priceInr})`,
      );
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `products/${id}`);
  }
}

export async function deleteProduct(actor: ActorContext, product: Product): Promise<void> {
  try {
    await deleteDoc(doc(db, 'products', product.id));
    await writeAuditLog(
      actor,
      'PRODUCT_DELETED',
      'product',
      product.id,
      `Deleted product "${product.name}"`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `products/${product.id}`);
  }
}

// ---------------------------------------------------------
// Authorized Voucher Inventory
// ---------------------------------------------------------
export async function addVoucher(
  actor: ActorContext,
  product: Product,
  code: string,
  notes: string,
): Promise<string> {
  const id = generateId('vch');
  try {
    await setDoc(doc(db, 'vouchers', id), {
      id,
      productId: product.id,
      productName: product.name.slice(0, LIMITS.productName),
      code: code.trim().slice(0, LIMITS.voucherCode),
      status: 'available' as VoucherStatus,
      assignedOrderId: '',
      assignedCustomerId: '',
      notes: notes.trim().slice(0, LIMITS.voucherNotes),
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'products', product.id), {
      stockCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      actor,
      'VOUCHER_ADDED',
      'voucher',
      id,
      `Added authorized voucher for "${product.name}"`,
    );
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `vouchers/${id}`);
  }
}

export async function updateVoucherStatus(
  actor: ActorContext,
  voucher: Voucher,
  status: VoucherStatus,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'vouchers', voucher.id), {
      status,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      actor,
      'VOUCHER_STATUS',
      'voucher',
      voucher.id,
      `Changed voucher ${voucher.id} status to ${status}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `vouchers/${voucher.id}`);
  }
}

export async function removeVoucher(actor: ActorContext, voucher: Voucher): Promise<void> {
  try {
    await deleteDoc(doc(db, 'vouchers', voucher.id));
    await writeAuditLog(
      actor,
      'VOUCHER_DELETED',
      'voucher',
      voucher.id,
      `Removed voucher ${voucher.id} for "${voucher.productName}"`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `vouchers/${voucher.id}`);
  }
}

// ---------------------------------------------------------
// Authenticated Backend API Helpers
// ---------------------------------------------------------
async function authFetch(url: string, body?: unknown): Promise<Response> {
  const token = await auth.currentUser?.getIdToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return fetch(url, {
    method: body ? 'POST' : 'GET',
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
}

export async function fetchUpiQr(params: {
  upiId: string;
  payeeName: string;
  amountInr: number;
  orderCode: string;
}): Promise<{ upiUri: string; qrDataUrl: string }> {
  const res = await fetch('/api/upi/qr', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error('Unable to generate UPI payment QR code.');
  }
  return res.json();
}

export async function notifyTelegram(chatId: string, message: string): Promise<{ delivered: boolean; reason?: string }> {
  if (!chatId || !/^-?\d+$/.test(chatId.trim())) {
    return { delivered: false, reason: 'no_telegram_chat_id' };
  }
  try {
    const res = await authFetch('/api/telegram/notify', { chatId: chatId.trim(), message });
    return await res.json();
  } catch {
    return { delivered: false, reason: 'network_error' };
  }
}

// ---------------------------------------------------------
// Orders & Strict Payment Verification Workflow
// ---------------------------------------------------------
export async function verifyAndUpdateOrder(
  actor: ActorContext,
  order: Order,
  options: {
    status: OrderStatus;
    verifyPayment?: boolean;
    rejectPayment?: boolean;
    voucher?: Voucher | null;
    adminNote?: string;
  },
): Promise<{ telegramDelivered: boolean }> {
  const { status, verifyPayment, rejectPayment, voucher, adminNote } = options;

  // Enforce strict rule: never mark an order completed without verified payment
  const nextPaymentStatus = verifyPayment
    ? 'verified'
    : rejectPayment
      ? 'rejected'
      : order.paymentStatus;

  if (status === 'completed' && nextPaymentStatus !== 'verified') {
    throw new Error('Payment must be manually verified before marking an order completed.');
  }

  const updates: Record<string, unknown> = {
    status,
    paymentStatus: nextPaymentStatus,
    adminNote: (adminNote ?? order.adminNote).slice(0, LIMITS.adminNote),
    customerNotified: true,
    updatedAt: serverTimestamp(),
  };

  if (voucher) {
    updates.assignedVoucherId = voucher.id;
    updates.deliveredCode = voucher.code.slice(0, LIMITS.voucherCode);
  }

  try {
    await updateDoc(doc(db, 'orders', order.id), updates);

    if (voucher) {
      await updateDoc(doc(db, 'vouchers', voucher.id), {
        status: status === 'completed' ? 'redeemed' : 'assigned',
        assignedOrderId: order.id,
        assignedCustomerId: order.customerId,
        updatedAt: serverTimestamp(),
      });
    }

    if (verifyPayment && order.paymentStatus !== 'verified') {
      const txId = generateId('tx');
      await setDoc(doc(db, 'transactions', txId), {
        id: txId,
        orderId: order.id,
        orderCode: order.orderCode,
        customerId: order.customerId,
        amountInr: order.amountInr,
        paymentMethod: order.paymentMethod,
        referenceId: order.paymentReference || 'MANUAL-CHECK',
        type: 'payment_verified',
        verifiedBy: actor.email,
        note: (adminNote || 'Manually verified payment funds').slice(0, 300),
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'customers', order.customerId), {
        totalSpentInr: increment(order.amountInr),
        updatedAt: serverTimestamp(),
      });
    }

    if (rejectPayment && order.paymentStatus !== 'rejected') {
      const txId = generateId('tx');
      await setDoc(doc(db, 'transactions', txId), {
        id: txId,
        orderId: order.id,
        orderCode: order.orderCode,
        customerId: order.customerId,
        amountInr: order.amountInr,
        paymentMethod: order.paymentMethod,
        referenceId: order.paymentReference || 'REJECTED',
        type: 'payment_rejected',
        verifiedBy: actor.email,
        note: (adminNote || 'Payment could not be verified').slice(0, 300),
        createdAt: serverTimestamp(),
      });
    }

    await writeAuditLog(
      actor,
      `ORDER_${status.toUpperCase()}`,
      'order',
      order.id,
      `Order ${order.orderCode} -> status: ${status}, payment: ${nextPaymentStatus}${voucher ? `, voucher assigned` : ''}`,
    );

    const tgMsg =
      `FENIX PREMIUM STORE — Order Update\n\n` +
      `Order ID: ${order.orderCode}\n` +
      `Product: ${order.productName}\n` +
      `Status: ${status.toUpperCase()}\n` +
      `Payment: ${nextPaymentStatus.replace('_', ' ').toUpperCase()}` +
      (voucher && status === 'completed' ? `\n\nAuthorized Code: ${voucher.code}` : '') +
      (adminNote ? `\nNote: ${adminNote}` : '');

    const tgRes = await notifyTelegram(order.telegramId, tgMsg);
    return { telegramDelivered: Boolean(tgRes.delivered) };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function addOrderNote(actor: ActorContext, order: Order, note: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'orders', order.id), {
      adminNote: note.trim().slice(0, LIMITS.adminNote),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      actor,
      'ORDER_NOTE',
      'order',
      order.id,
      `Added internal note to ${order.orderCode}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
  }
}

// ---------------------------------------------------------
// Customer Management & Interactive Bot Simulator Orders
// ---------------------------------------------------------
export async function toggleCustomerBlock(
  actor: ActorContext,
  customerId: string,
  customerName: string,
  blocked: boolean,
  blockReason: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'customers', customerId), {
      blocked,
      blockReason: blocked ? blockReason.trim().slice(0, 240) : '',
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      actor,
      blocked ? 'CUSTOMER_BLOCKED' : 'CUSTOMER_UNBLOCKED',
      'customer',
      customerId,
      `${blocked ? 'Blocked' : 'Unblocked'} customer ${customerName}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `customers/${customerId}`);
  }
}

export async function ensureSimulatorCustomer(
  uid: string,
  displayName: string,
  email: string,
): Promise<string> {
  const id = `sim_${uid.slice(0, 20)}`;
  const refDoc = doc(db, 'customers', id);
  try {
    const snap = await getDoc(refDoc);
    if (snap.exists()) return id;
    await setDoc(refDoc, {
      id,
      ownerUid: uid,
      customerCode: generateCustomerCode(uid),
      telegramId: '100000000',
      username: displayName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20) || 'guest',
      displayName: displayName.slice(0, LIMITS.displayName),
      email: email.toLowerCase().slice(0, LIMITS.email),
      blocked: false,
      blockReason: '',
      totalOrders: 0,
      totalSpentInr: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `customers/${id}`);
  }
}

export async function placeCustomerOrder(params: {
  uid: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  telegramId: string;
  product: Product;
  paymentMethod: PaymentMethod;
  processingMinutes: number;
}): Promise<{ id: string; orderCode: string }> {
  const id = generateId('ord');
  const orderCode = generateOrderCode();
  try {
    await setDoc(doc(db, 'orders', id), {
      id,
      orderCode,
      customerId: params.customerId,
      ownerUid: params.uid,
      customerName: params.customerName.slice(0, LIMITS.displayName),
      customerEmail: params.customerEmail.trim().toLowerCase().slice(0, LIMITS.email),
      telegramId: params.telegramId.slice(0, 40),
      productId: params.product.id,
      productName: params.product.name.slice(0, LIMITS.productName),
      durationLabel: params.product.durationLabel.slice(0, LIMITS.productDuration),
      amountInr: params.product.priceInr,
      paymentMethod: params.paymentMethod,
      paymentReference: '',
      paymentStatus: 'unpaid',
      status: 'pending',
      assignedVoucherId: '',
      deliveredCode: '',
      processingMinutes: Math.max(1, Math.min(180, params.processingMinutes)),
      adminNote: '',
      customerNotified: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'customers', params.customerId), {
      email: params.customerEmail.trim().toLowerCase().slice(0, LIMITS.email),
      updatedAt: serverTimestamp(),
    });
    return { id, orderCode };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `orders/${id}`);
  }
}

export async function submitOrderUtr(
  orderId: string,
  paymentMethod: PaymentMethod,
  utr: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      paymentMethod,
      paymentReference: utr.trim().slice(0, 80),
      paymentStatus: 'awaiting_verification',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
  }
}

// ---------------------------------------------------------
// Support Tickets
// ---------------------------------------------------------
export async function createSupportTicket(params: {
  customerId: string;
  ownerUid: string;
  customerName: string;
  customerEmail: string;
  telegramId: string;
  orderCode: string;
  subject: string;
  message: string;
}): Promise<string> {
  const id = generateId('tkt');
  try {
    await setDoc(doc(db, 'supportTickets', id), {
      id,
      customerId: params.customerId,
      ownerUid: params.ownerUid,
      customerName: params.customerName.slice(0, LIMITS.displayName),
      customerEmail: params.customerEmail.trim().toLowerCase().slice(0, LIMITS.email),
      telegramId: params.telegramId.slice(0, 40),
      orderCode: params.orderCode.trim().slice(0, 32),
      subject: params.subject.trim().slice(0, LIMITS.subject),
      message: params.message.trim().slice(0, LIMITS.message),
      status: 'open' as TicketStatus,
      adminReply: '',
      handledBy: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `supportTickets/${id}`);
  }
}

export async function updateSupportTicket(
  actor: ActorContext,
  ticket: SupportTicket,
  status: TicketStatus,
  adminReply: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'supportTickets', ticket.id), {
      status,
      adminReply: adminReply.trim().slice(0, LIMITS.message),
      handledBy: actor.email,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      actor,
      'TICKET_UPDATED',
      'ticket',
      ticket.id,
      `Ticket "${ticket.subject}" -> ${status}`,
    );
    if (adminReply.trim()) {
      await notifyTelegram(
        ticket.telegramId,
        `Support Reply (${ticket.subject}):\n\n${adminReply.trim()}`,
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `supportTickets/${ticket.id}`);
  }
}

// ---------------------------------------------------------
// Announcements & Direct Customer Messages
// ---------------------------------------------------------
export async function sendAnnouncement(
  actor: ActorContext,
  input: {
    targetType: 'broadcast' | 'individual';
    targetCustomerId: string;
    targetTelegramId: string;
    title: string;
    message: string;
  },
  broadcastChatIds: string[],
): Promise<{ status: Announcement['status']; sentCount: number }> {
  const id = generateId('ann');
  let status: Announcement['status'] = 'queued';
  let sentCount = 0;

  // Attempt direct server-side Telegram dispatch if bot token configured
  if (input.targetType === 'individual' && /^\d+$/.test(input.targetTelegramId)) {
    const res = await notifyTelegram(
      input.targetTelegramId,
      `${input.title.trim()}\n\n${input.message.trim()}`,
    );
    if (res.delivered) {
      status = 'sent';
      sentCount = 1;
    }
  } else if (input.targetType === 'broadcast' && broadcastChatIds.length > 0) {
    try {
      const apiRes = await authFetch('/api/telegram/broadcast', {
        chatIds: broadcastChatIds.slice(0, 200),
        title: input.title.trim(),
        message: input.message.trim(),
      });
      const json = (await apiRes.json()) as { delivered?: boolean; sentCount?: number };
      if (json.delivered) {
        status = 'sent';
        sentCount = Number(json.sentCount || 0);
      }
    } catch {
      status = 'queued';
    }
  }

  try {
    await setDoc(doc(db, 'announcements', id), {
      id,
      targetType: input.targetType,
      targetCustomerId: input.targetCustomerId.slice(0, 128),
      targetTelegramId: input.targetTelegramId.slice(0, 40),
      title: input.title.trim().slice(0, LIMITS.announcementTitle),
      message: input.message.trim().slice(0, LIMITS.announcementMessage),
      status,
      sentCount,
      createdBy: actor.email,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      actor,
      input.targetType === 'broadcast' ? 'BROADCAST_QUEUED' : 'DIRECT_MESSAGE',
      'announcement',
      id,
      `${input.targetType}: "${input.title.trim()}" (${status})`,
    );
    return { status, sentCount };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `announcements/${id}`);
  }
}

// ---------------------------------------------------------
// Store Settings & Team Admins (RBAC)
// ---------------------------------------------------------
export async function saveStoreSettings(
  actor: ActorContext,
  next: Omit<StoreSettings, 'updatedBy' | 'updatedAt'>,
): Promise<void> {
  try {
    const payload =
      actor.role === 'super_admin'
        ? {
            storeName: next.storeName.trim().slice(0, 80),
            tagline: next.tagline.trim().slice(0, 160),
            welcomeMessage: next.welcomeMessage.trim().slice(0, LIMITS.welcomeMessage),
            processingTimeMinutes: Math.max(1, Math.min(180, Math.floor(Number(next.processingTimeMinutes) || 10))),
            maintenanceMode: Boolean(next.maintenanceMode),
            maintenanceMessage: next.maintenanceMessage.trim().slice(0, LIMITS.maintenanceMessage),
            upiId: next.upiId.trim().slice(0, 100),
            upiPayeeName: next.upiPayeeName.trim().slice(0, 80),
            upiEnabled: Boolean(next.upiEnabled),
            qrEnabled: Boolean(next.qrEnabled),
            supportHandle: next.supportHandle.trim().slice(0, 64),
            currency: 'INR' as const,
            updatedBy: actor.email,
            updatedAt: serverTimestamp(),
          }
        : {
            tagline: next.tagline.trim().slice(0, 160),
            welcomeMessage: next.welcomeMessage.trim().slice(0, LIMITS.welcomeMessage),
            processingTimeMinutes: Math.max(1, Math.min(180, Math.floor(Number(next.processingTimeMinutes) || 10))),
            upiId: next.upiId.trim().slice(0, 100),
            upiPayeeName: next.upiPayeeName.trim().slice(0, 80),
            upiEnabled: Boolean(next.upiEnabled),
            qrEnabled: Boolean(next.qrEnabled),
            supportHandle: next.supportHandle.trim().slice(0, 64),
            updatedBy: actor.email,
            updatedAt: serverTimestamp(),
          };
    await updateDoc(doc(db, 'settings', 'store'), payload);
    await writeAuditLog(
      actor,
      'SETTINGS_UPDATED',
      'settings',
      'store',
      `Updated store settings (maintenance: ${next.maintenanceMode ? 'ON' : 'OFF'}, SLA: ${next.processingTimeMinutes}m)`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'settings/store');
  }
}

export async function saveAdminMember(
  actor: ActorContext,
  member: Omit<AdminUser, 'createdAt' | 'updatedAt'>,
  isUpdate: boolean,
): Promise<void> {
  const uid = member.uid.trim();
  try {
    if (isUpdate) {
      await updateDoc(doc(db, 'admins', uid), {
        email: member.email.trim().toLowerCase().slice(0, LIMITS.email),
        displayName: member.displayName.trim().slice(0, LIMITS.displayName),
        role: member.role,
        active: Boolean(member.active),
        addedBy: actor.email,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'admins', uid), {
        uid,
        email: member.email.trim().toLowerCase().slice(0, LIMITS.email),
        displayName: member.displayName.trim().slice(0, LIMITS.displayName),
        role: member.role,
        active: Boolean(member.active),
        addedBy: actor.email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await writeAuditLog(
      actor,
      isUpdate ? 'ADMIN_UPDATED' : 'ADMIN_ADDED',
      'admin',
      uid,
      `${isUpdate ? 'Updated' : 'Added'} ${member.email} as ${member.role}`,
    );
  } catch (err) {
    handleFirestoreError(err, isUpdate ? OperationType.UPDATE : OperationType.CREATE, `admins/${uid}`);
  }
}

export async function deleteAdminMember(actor: ActorContext, admin: AdminUser): Promise<void> {
  try {
    await deleteDoc(doc(db, 'admins', admin.uid));
    await writeAuditLog(
      actor,
      'ADMIN_REMOVED',
      'admin',
      admin.uid,
      `Removed admin ${admin.email}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `admins/${admin.uid}`);
  }
}

// ---------------------------------------------------------
// Bot Package Explorer API
// ---------------------------------------------------------
export async function fetchBotFilesList(): Promise<{ path: string; size: number; available: boolean }[]> {
  const res = await authFetch('/api/bot-files');
  if (!res.ok) throw new Error('Unable to load bot source bundle.');
  const json = await res.json();
  return json.files || [];
}

export async function fetchBotFileContent(filePath: string): Promise<string> {
  const res = await authFetch(`/api/bot-files/content?path=${encodeURIComponent(filePath)}`);
  if (!res.ok) throw new Error('Unable to load file content.');
  const json = await res.json();
  return json.content || '';
}
