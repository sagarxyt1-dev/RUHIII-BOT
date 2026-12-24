import { useEffect, useState, type FormEvent } from 'react';
import {
  Flame,
  ArrowLeft,
  QrCode,
  CheckCircle2,
  Clock,
  ShoppingBag,
  User,
  MessageSquare,
  HelpCircle,
  Send,
} from 'lucide-react';
import type { Order, PaymentMethod, Product, StoreSettings } from '../../lib/types';
import { formatInr, formatTimestamp } from '../../lib/types';
import {
  createSupportTicket,
  ensureSimulatorCustomer,
  fetchUpiQr,
  placeCustomerOrder,
  submitOrderUtr,
} from '../../lib/storeService';
import { ResilientImage } from '../ui/ResilientImage';
import { OrderStatusText, PaymentStatusText } from '../ui/StatusText';

type Screen =
  | 'home'
  | 'products'
  | 'detail'
  | 'email'
  | 'created'
  | 'orders'
  | 'account'
  | 'contact'
  | 'help';

interface Props {
  uid: string;
  userName: string;
  userEmail: string;
  products: Product[];
  orders: Order[];
  settings: StoreSettings;
  onToast: (kind: 'success' | 'error', msg: string) => void;
}

const BANNER_URL = '/src/assets/images/fenix_brand_banner_1798122705381.jpg';

export function BotSimulatorView({
  uid,
  userName,
  userEmail,
  products,
  orders,
  settings,
  onToast,
}: Props) {
  const [screen, setScreen] = useState<Screen>('home');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [emailInput, setEmailInput] = useState(userEmail || '');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('qr');
  const [customerId, setCustomerId] = useState('');
  const [activeOrder, setActiveOrder] = useState<{
    id: string;
    orderCode: string;
    productName: string;
    amountInr: number;
    email: string;
    processingMinutes: number;
  } | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [utrInput, setUtrInput] = useState('');
  const [utrSubmitted, setUtrSubmitted] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(600);
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const availableProducts = products.filter((p) => p.available);
  const myOrders = orders.filter((o) => o.ownerUid === uid);

  useEffect(() => {
    if (screen !== 'created' || secondsLeft <= 0) return;
    const t = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [screen, secondsLeft]);

  async function ensureCustomer(): Promise<string> {
    if (customerId) return customerId;
    const id = await ensureSimulatorCustomer(uid, userName || 'Preview User', emailInput || userEmail);
    setCustomerId(id);
    return id;
  }

  async function handleGenerateOrder(e: FormEvent) {
    e.preventDefault();
    if (!selectedProduct) return;
    if (settings.maintenanceMode) {
      onToast('error', settings.maintenanceMessage || 'Store is under maintenance.');
      return;
    }

    setBusy(true);
    try {
      const validateRes = await fetch('/api/validate-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailInput.trim() }),
      });
      const validateJson = (await validateRes.json()) as { valid?: boolean; reason?: string; normalized?: string };
      if (!validateJson.valid) {
        onToast('error', validateJson.reason || 'Enter a valid email address.');
        setBusy(false);
        return;
      }

      const cid = await ensureCustomer();
      const created = await placeCustomerOrder({
        uid,
        customerId: cid,
        customerName: userName || 'Preview Customer',
        customerEmail: validateJson.normalized || emailInput.trim(),
        telegramId: '100000000',
        product: selectedProduct,
        paymentMethod,
        processingMinutes: settings.processingTimeMinutes || 10,
      });

      setActiveOrder({
        id: created.id,
        orderCode: created.orderCode,
        productName: selectedProduct.name,
        amountInr: selectedProduct.priceInr,
        email: validateJson.normalized || emailInput.trim(),
        processingMinutes: settings.processingTimeMinutes || 10,
      });
      setSecondsLeft((settings.processingTimeMinutes || 10) * 60);
      setUtrSubmitted(false);
      setUtrInput('');
      setQrDataUrl(null);

      if (settings.qrEnabled && settings.upiId) {
        try {
          const qr = await fetchUpiQr({
            upiId: settings.upiId,
            payeeName: settings.upiPayeeName,
            amountInr: selectedProduct.priceInr,
            orderCode: created.orderCode,
          });
          setQrDataUrl(qr.qrDataUrl);
        } catch {
          // Optional QR preview
        }
      }

      setScreen('created');
      onToast('success', `Live order ${created.orderCode} created in Firestore.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to create order.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitUtr(e: FormEvent) {
    e.preventDefault();
    if (!activeOrder) return;
    if (utrInput.trim().length < 6) {
      onToast('error', 'Enter a valid transaction reference (min 6 characters).');
      return;
    }
    setBusy(true);
    try {
      await submitOrderUtr(activeOrder.id, paymentMethod, utrInput.trim());
      setUtrSubmitted(true);
      onToast('success', 'UTR submitted. Status set to Awaiting Manual Verification.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to submit UTR.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateTicket(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const cid = await ensureCustomer();
      await createSupportTicket({
        customerId: cid,
        ownerUid: uid,
        customerName: userName || 'Preview Customer',
        customerEmail: emailInput || userEmail,
        telegramId: '100000000',
        orderCode: activeOrder?.orderCode || '',
        subject: ticketSubject,
        message: ticketMessage,
      });
      setTicketSubject('');
      setTicketMessage('');
      onToast('success', 'Support ticket sent to Admin Dashboard.');
      setScreen('home');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to send support ticket.');
    } finally {
      setBusy(false);
    }
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="grid lg:grid-cols-12 gap-8 items-start animate-fenix-in">
      <div className="lg:col-span-5 space-y-4">
        <div className="space-y-2">
          <h2 className="font-display text-2xl font-semibold text-white">Telegram Bot Preview</h2>
          <p className="text-sm text-[#a1a1aa] leading-relaxed">
            Interactive storefront mirroring your Python bot menu and connected directly to the live Firestore database. Orders generated here appear instantly inside the <span className="text-white font-medium">Orders</span> queue.
          </p>
        </div>
        <div className="bg-[#111114] border border-[#232329] rounded-xl p-5 space-y-3 text-xs text-[#a1a1aa]">
          <p className="text-white font-medium text-sm">End-to-end flow to test</p>
          <ol className="list-decimal list-inside space-y-1.5 leading-relaxed">
            <li>Open <span className="text-white">Premium Products</span> and pick a plan.</li>
            <li>Tap <span className="text-white">Generate Order</span> and enter a valid email.</li>
            <li>Review the live processing countdown &amp; UPI QR code.</li>
            <li>Submit a sample UTR reference to trigger manual check.</li>
            <li>Switch to <span className="text-white">Orders</span> to verify payment &amp; deliver a voucher.</li>
          </ol>
        </div>
      </div>

      {/* Aesthetic Telegram-style Phone Frame */}
      <div className="lg:col-span-7 flex justify-center">
        <div className="w-full max-w-md bg-[#0e0e12] border border-[#26262e] rounded-2xl overflow-hidden flex flex-col min-h-[640px]">
          {/* Telegram Header */}
          <div className="h-14 px-4 bg-[#14141a] border-b border-[#232329] flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              {screen !== 'home' ? (
                <button
                  type="button"
                  onClick={() => setScreen(screen === 'email' || screen === 'detail' ? 'products' : 'home')}
                  className="text-[#a1a1aa] hover:text-white p-1 -ml-1"
                  aria-label="Go back"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              ) : (
                <Flame className="w-5 h-5 text-[#f97316]" />
              )}
              <div>
                <p className="text-sm font-semibold text-white leading-none">{settings.storeName}</p>
                <p className="text-[11px] text-[#71717a] mt-0.5">Telegram Bot Interface</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setScreen('home')}
              className="text-xs text-[#f97316] font-mono hover:underline"
            >
              /start
            </button>
          </div>

          {/* Chat Surface */}
          <div className="flex-1 p-4 space-y-4 overflow-y-auto">
            {screen === 'home' && (
              <div className="space-y-3 animate-fenix-in">
                <div className="rounded-xl overflow-hidden bg-[#17171d] border border-[#26262e]">
                  <img
                    src={BANNER_URL}
                    alt="FENIX welcome banner"
                    referrerPolicy="no-referrer"
                    className="w-full h-36 object-cover"
                  />
                  <div className="p-4 space-y-2">
                    <p className="text-sm font-semibold text-white">{settings.storeName}</p>
                    <p className="text-xs text-[#a1a1aa] leading-relaxed whitespace-pre-wrap">
                      {settings.welcomeMessage}
                    </p>
                    {settings.maintenanceMode && (
                      <p className="text-xs text-amber-400 pt-1">
                        Maintenance active: {settings.maintenanceMessage}
                      </p>
                    )}
                  </div>
                </div>

                {/* Telegram Inline Keyboard */}
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setScreen('products')}
                    className="w-full py-2.5 px-4 text-xs font-semibold bg-[#f97316] hover:bg-[#ea580c] text-[#09090b] rounded-lg transition-colors flex items-center justify-center gap-2"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    Premium Products
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setScreen('orders')}
                      className="py-2.5 px-3 text-xs font-medium bg-[#1a1a22] hover:bg-[#23232e] text-white rounded-lg flex items-center justify-center gap-1.5"
                    >
                      <Clock className="w-3.5 h-3.5 text-[#f97316]" />
                      My Orders
                    </button>
                    <button
                      type="button"
                      onClick={() => setScreen('account')}
                      className="py-2.5 px-3 text-xs font-medium bg-[#1a1a22] hover:bg-[#23232e] text-white rounded-lg flex items-center justify-center gap-1.5"
                    >
                      <User className="w-3.5 h-3.5 text-[#f97316]" />
                      My Account
                    </button>
                    <button
                      type="button"
                      onClick={() => setScreen('contact')}
                      className="py-2.5 px-3 text-xs font-medium bg-[#1a1a22] hover:bg-[#23232e] text-white rounded-lg flex items-center justify-center gap-1.5"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-[#f97316]" />
                      Contact Admin
                    </button>
                    <button
                      type="button"
                      onClick={() => setScreen('help')}
                      className="py-2.5 px-3 text-xs font-medium bg-[#1a1a22] hover:bg-[#23232e] text-white rounded-lg flex items-center justify-center gap-1.5"
                    >
                      <HelpCircle className="w-3.5 h-3.5 text-[#f97316]" />
                      Help &amp; Support
                    </button>
                  </div>
                </div>
              </div>
            )}

            {screen === 'products' && (
              <div className="space-y-3 animate-fenix-in">
                <p className="text-xs text-[#a1a1aa]">Select a subscription plan to continue:</p>
                {availableProducts.length === 0 ? (
                  <div className="p-6 text-center bg-[#17171d] rounded-xl text-xs text-[#71717a]">
                    No available products right now. Add products or load the starter catalog from Overview.
                  </div>
                ) : (
                  availableProducts.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelectedProduct(p);
                        setScreen('detail');
                      }}
                      className="w-full text-left bg-[#17171d] hover:bg-[#1e1e26] border border-[#26262e] rounded-xl p-3 flex items-center gap-3 transition-colors"
                    >
                      <ResilientImage
                        src={p.imageUrl}
                        alt={p.name}
                        className="w-16 h-12 rounded-lg shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-white truncate">{p.name}</p>
                        <p className="text-[11px] text-[#71717a]">{p.durationLabel}</p>
                      </div>
                      <span className="font-mono text-xs font-semibold text-[#f97316] tabular-nums whitespace-nowrap">
                        {formatInr(p.priceInr)}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}

            {screen === 'detail' && selectedProduct && (
              <div className="space-y-3 animate-fenix-in">
                <div className="bg-[#17171d] border border-[#26262e] rounded-xl overflow-hidden">
                  <ResilientImage
                    src={selectedProduct.imageUrl}
                    alt={selectedProduct.name}
                    className="w-full h-40"
                  />
                  <div className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-white">{selectedProduct.name}</h3>
                      <span className="font-mono text-sm font-semibold text-[#f97316] tabular-nums shrink-0">
                        {formatInr(selectedProduct.priceInr)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#71717a]">
                      Duration: {selectedProduct.durationLabel} · Authorized Digital Code
                    </p>
                    <p className="text-xs text-[#d4d4d8] leading-relaxed">
                      {selectedProduct.description}
                    </p>
                    {selectedProduct.features?.length > 0 && (
                      <ul className="space-y-1 pt-1 text-xs text-[#a1a1aa]">
                        {selectedProduct.features.map((f, idx) => (
                          <li key={idx}>• {f}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={settings.maintenanceMode}
                  onClick={() => setScreen('email')}
                  className="w-full py-2.5 text-xs font-semibold bg-[#f97316] hover:bg-[#ea580c] disabled:opacity-50 text-[#09090b] rounded-lg"
                >
                  {settings.maintenanceMode ? 'Paused (Maintenance)' : 'Generate Order'}
                </button>
              </div>
            )}

            {screen === 'email' && selectedProduct && (
              <form onSubmit={handleGenerateOrder} className="space-y-4 animate-fenix-in">
                <div className="bg-[#17171d] border border-[#26262e] rounded-xl p-4 space-y-3">
                  <p className="text-xs font-semibold text-white">Confirm Order Details</p>
                  <p className="text-xs text-[#a1a1aa]">
                    {selectedProduct.name} —{' '}
                    <span className="font-mono text-white">{formatInr(selectedProduct.priceInr)}</span>
                  </p>
                  <div className="space-y-1.5">
                    <label className="text-[11px] text-[#a1a1aa]">Delivery Email Address</label>
                    <input
                      type="email"
                      required
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3 py-2 text-xs bg-[#09090b] border border-[#26262e] rounded-lg text-white focus:outline-none focus:border-[#f97316]"
                    />
                  </div>
                  <div className="flex gap-2">
                    {settings.qrEnabled && (
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('qr')}
                        className={`flex-1 py-2 text-xs rounded-lg border ${
                          paymentMethod === 'qr'
                            ? 'border-[#f97316] text-[#f97316]'
                            : 'border-[#26262e] text-[#a1a1aa]'
                        }`}
                      >
                        UPI QR Code
                      </button>
                    )}
                    {settings.upiEnabled && (
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('upi')}
                        className={`flex-1 py-2 text-xs rounded-lg border ${
                          paymentMethod === 'upi'
                            ? 'border-[#f97316] text-[#f97316]'
                            : 'border-[#26262e] text-[#a1a1aa]'
                        }`}
                      >
                        UPI ID
                      </button>
                    )}
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 text-xs font-semibold bg-[#f97316] hover:bg-[#ea580c] disabled:opacity-60 text-[#09090b] rounded-lg"
                >
                  {busy ? 'Creating Order…' : 'Create Order'}
                </button>
              </form>
            )}

            {screen === 'created' && activeOrder && (
              <div className="space-y-4 animate-fenix-in">
                <div className="bg-[#17171d] border border-[#26262e] rounded-xl p-4 space-y-3 text-center">
                  <CheckCircle2 className="w-6 h-6 text-[#f97316] mx-auto" />
                  <div>
                    <p className="font-mono text-xs text-[#f97316]">{activeOrder.orderCode}</p>
                    <p className="text-sm font-semibold text-white mt-0.5">Order Created</p>
                  </div>
                  <p className="text-xs text-[#a1a1aa]">
                    Processing window:{' '}
                    <span className="font-mono text-white tabular-nums">
                      {mm}:{ss}
                    </span>
                  </p>
                  {qrDataUrl ? (
                    <div className="bg-white p-2.5 rounded-lg inline-block mx-auto">
                      <img src={qrDataUrl} alt="UPI Payment QR" className="w-40 h-40" />
                    </div>
                  ) : (
                    <div className="py-4 text-xs text-[#71717a] flex items-center justify-center gap-2">
                      <QrCode className="w-4 h-4" />
                      Pay to: <span className="font-mono text-white">{settings.upiId}</span>
                    </div>
                  )}
                  <p className="text-xs text-[#a1a1aa]">
                    Amount: <span className="font-mono text-white">{formatInr(activeOrder.amountInr)}</span>
                  </p>
                </div>

                {utrSubmitted ? (
                  <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3 text-xs text-emerald-300 text-center">
                    UTR submitted for manual verification. You will be notified once the admin confirms funds.
                  </div>
                ) : (
                  <form onSubmit={handleSubmitUtr} className="space-y-2">
                    <input
                      required
                      value={utrInput}
                      onChange={(e) => setUtrInput(e.target.value)}
                      placeholder="Enter 12-digit UPI UTR / Reference"
                      className="w-full px-3 py-2 text-xs font-mono bg-[#17171d] border border-[#26262e] rounded-lg text-white focus:outline-none focus:border-[#f97316]"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-2 text-xs font-semibold bg-[#f97316] hover:bg-[#ea580c] text-[#09090b] rounded-lg"
                    >
                      Submit Payment UTR
                    </button>
                  </form>
                )}
              </div>
            )}

            {screen === 'orders' && (
              <div className="space-y-3 animate-fenix-in">
                <p className="text-xs font-semibold text-white">My Orders ({myOrders.length})</p>
                {myOrders.length === 0 ? (
                  <p className="text-xs text-[#71717a] bg-[#17171d] p-4 rounded-xl">
                    No orders placed yet.
                  </p>
                ) : (
                  myOrders.map((o) => (
                    <div
                      key={o.id}
                      className="bg-[#17171d] border border-[#26262e] rounded-xl p-3.5 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-white">{o.orderCode}</span>
                        <OrderStatusText status={o.status} />
                      </div>
                      <p className="text-[#d4d4d8]">{o.productName}</p>
                      <div className="flex items-center justify-between text-[11px] text-[#71717a]">
                        <span>{formatTimestamp(o.createdAt)}</span>
                        <PaymentStatusText status={o.paymentStatus} />
                      </div>
                      {o.deliveredCode && o.status === 'completed' && (
                        <p className="font-mono text-[11px] text-emerald-400 pt-1">
                          Code: {o.deliveredCode}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {screen === 'account' && (
              <div className="bg-[#17171d] border border-[#26262e] rounded-xl p-4 space-y-2.5 text-xs animate-fenix-in">
                <p className="font-semibold text-white">My Account</p>
                <div className="flex justify-between">
                  <span className="text-[#71717a]">Name</span>
                  <span className="text-white">{userName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#71717a]">Email</span>
                  <span className="text-white truncate max-w-[200px]">{emailInput || userEmail}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#71717a]">Orders</span>
                  <span className="font-mono text-white">{myOrders.length}</span>
                </div>
              </div>
            )}

            {screen === 'contact' && (
              <form onSubmit={handleCreateTicket} className="space-y-3 animate-fenix-in">
                <p className="text-xs font-semibold text-white">
                  Contact Admin ({settings.supportHandle})
                </p>
                <input
                  required
                  value={ticketSubject}
                  onChange={(e) => setTicketSubject(e.target.value)}
                  placeholder="Subject"
                  className="w-full px-3 py-2 text-xs bg-[#17171d] border border-[#26262e] rounded-lg text-white focus:outline-none focus:border-[#f97316]"
                />
                <textarea
                  rows={4}
                  required
                  value={ticketMessage}
                  onChange={(e) => setTicketMessage(e.target.value)}
                  placeholder="Describe your question or order ID…"
                  className="w-full px-3 py-2 text-xs bg-[#17171d] border border-[#26262e] rounded-lg text-white focus:outline-none focus:border-[#f97316]"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 text-xs font-semibold bg-[#f97316] hover:bg-[#ea580c] text-[#09090b] rounded-lg inline-flex items-center justify-center gap-2"
                >
                  <Send className="w-3.5 h-3.5" />
                  Submit Ticket
                </button>
              </form>
            )}

            {screen === 'help' && (
              <div className="bg-[#17171d] border border-[#26262e] rounded-xl p-4 space-y-2 text-xs text-[#a1a1aa] leading-relaxed animate-fenix-in">
                <p className="font-semibold text-white">Help &amp; Support</p>
                <p>1. Choose a subscription from Premium Products and tap Generate Order.</p>
                <p>2. Enter your verified email address.</p>
                <p>3. Pay via UPI ID or QR code and submit your UTR reference.</p>
                <p>
                  4. Orders are manually verified within approximately{' '}
                  {settings.processingTimeMinutes} minutes.
                </p>
                <p>Support: {settings.supportHandle}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
