import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  auth,
  db,
  extractErrorMessage,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './lib/firebase';
import {
  BOOTSTRAPPED_OWNER_EMAILS,
  DEFAULT_SETTINGS,
  type AdminRole,
  type AdminUser,
  type Announcement,
  type AuditLog,
  type Customer,
  type Order,
  type Product,
  type StoreSettings,
  type SupportTicket,
  type Transaction,
  type Voucher,
} from './lib/types';
import { ensureDefaultSettings, ensureOwnerAdminDoc } from './lib/storeService';
import { seedStarterCatalog } from './lib/seed';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { SidebarLayout, type NavTab } from './components/SidebarLayout';
import { ToastBanner, type ToastItem } from './components/ui/ToastBanner';
import { OverviewView } from './components/views/OverviewView';
import { OrdersView } from './components/views/OrdersView';
import { ProductsView } from './components/views/ProductsView';
import { VouchersView } from './components/views/VouchersView';
import { CustomersView } from './components/views/CustomersView';
import { TicketsView } from './components/views/TicketsView';
import { BroadcastView } from './components/views/BroadcastView';
import { TransactionsView } from './components/views/TransactionsView';
import { TeamView } from './components/views/TeamView';
import { SettingsView } from './components/views/SettingsView';
import { AuditLogsView } from './components/views/AuditLogsView';
import { BotSimulatorView } from './components/views/BotSimulatorView';
import { BotDocsView } from './components/views/BotDocsView';

function FenixConsole() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<AdminRole | null>(null);
  const [roleChecked, setRoleChecked] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [toast, setToast] = useState<ToastItem | null>(null);
  const [seeding, setSeeding] = useState(false);

  // Live Firestore state
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [settings, setSettings] = useState<StoreSettings>({
    ...DEFAULT_SETTINGS,
    updatedBy: '',
  });

  const showToast = useCallback((kind: 'success' | 'error', message: string) => {
    setToast({ id: Date.now(), kind, message });
  }, []);

  // Startup connectivity probe & auth subscription
  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Resolve RBAC role once authenticated
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setRole(null);
      setRoleChecked(true);
      return;
    }

    let cancelled = false;
    setRoleChecked(false);

    async function resolveRole() {
      if (!user) return;
      const email = (user.email || '').toLowerCase();
      const isOwner = user.emailVerified && BOOTSTRAPPED_OWNER_EMAILS.includes(email);

      if (isOwner) {
        try {
          await ensureOwnerAdminDoc(user.uid, email, user.displayName || 'Store Owner');
          await ensureDefaultSettings(email);
        } catch (err) {
          console.error('Owner bootstrap error:', err);
        }
        if (!cancelled) {
          setRole('super_admin');
          setRoleChecked(true);
        }
        return;
      }

      try {
        const snap = await getDoc(doc(db, 'admins', user.uid));
        if (snap.exists() && snap.data().active === true) {
          if (!cancelled) setRole(snap.data().role as AdminRole);
        } else {
          if (!cancelled) setRole(null);
        }
      } catch {
        if (!cancelled) setRole(null);
      } finally {
        if (!cancelled) setRoleChecked(true);
      }
    }

    resolveRole();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Bounded real-time Firestore listeners (only after verified admin role)
  useEffect(() => {
    if (!authReady || !user || !role) return;

    const unsubs: (() => void)[] = [];

    unsubs.push(
      onSnapshot(
        query(collection(db, 'products'), orderBy('sortOrder', 'asc'), limit(100)),
        (snap) => setProducts(snap.docs.map((d) => d.data() as Product)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'products'),
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(150)),
        (snap) => setOrders(snap.docs.map((d) => d.data() as Order)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'orders'),
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'customers'), orderBy('createdAt', 'desc'), limit(150)),
        (snap) => setCustomers(snap.docs.map((d) => d.data() as Customer)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'customers'),
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'supportTickets'), orderBy('createdAt', 'desc'), limit(100)),
        (snap) => setTickets(snap.docs.map((d) => d.data() as SupportTicket)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'supportTickets'),
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'announcements'), orderBy('createdAt', 'desc'), limit(50)),
        (snap) => setAnnouncements(snap.docs.map((d) => d.data() as Announcement)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'announcements'),
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'transactions'), orderBy('createdAt', 'desc'), limit(150)),
        (snap) => setTransactions(snap.docs.map((d) => d.data() as Transaction)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'transactions'),
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'admins'), limit(50)),
        (snap) => setAdmins(snap.docs.map((d) => d.data() as AdminUser)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'admins'),
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(120)),
        (snap) => setAuditLogs(snap.docs.map((d) => d.data() as AuditLog)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'auditLogs'),
      ),
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'settings', 'store'),
        (snap) => {
          if (snap.exists()) {
            setSettings(snap.data() as StoreSettings);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'settings/store'),
      ),
    );

    if (role === 'super_admin' || role === 'manager') {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'vouchers'), orderBy('createdAt', 'desc'), limit(200)),
          (snap) => setVouchers(snap.docs.map((d) => d.data() as Voucher)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'vouchers'),
        ),
      );
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, user, role]);

  if (!authReady || (user && !roleChecked)) {
    return (
      <div className="min-h-screen bg-[#09090b] flex items-center justify-center text-sm text-[#a1a1aa]">
        Connecting to FENIX PREMIUM STORE…
      </div>
    );
  }

  if (!user) {
    return <AuthGate />;
  }

  if (!role) {
    return <AuthGate unauthorizedEmail={user.email} />;
  }

  const actor = {
    uid: user.uid,
    email: user.email || '',
    role,
  };

  async function handleSeed() {
    setSeeding(true);
    try {
      await seedStarterCatalog(actor);
      showToast('success', 'Starter catalog and sample vouchers loaded into Firestore.');
    } catch (err) {
      showToast('error', extractErrorMessage(err));
    } finally {
      setSeeding(false);
    }
  }

  const pendingOrdersCount = orders.filter((o) => o.status === 'pending').length;
  const openTicketsCount = tickets.filter((t) => t.status !== 'resolved').length;

  return (
    <>
      <SidebarLayout
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        userEmail={user.email || ''}
        userName={user.displayName || 'Administrator'}
        role={role}
        maintenanceMode={settings.maintenanceMode}
        pendingOrdersCount={pendingOrdersCount}
        openTicketsCount={openTicketsCount}
        onSignOut={() => signOut(auth)}
      >
        {activeTab === 'overview' && (
          <OverviewView
            products={products}
            orders={orders}
            customers={customers}
            vouchers={vouchers}
            canManageCatalog={role === 'super_admin' || role === 'manager'}
            seeding={seeding}
            onSeedCatalog={handleSeed}
            onNavigate={setActiveTab}
          />
        )}
        {activeTab === 'orders' && (
          <OrdersView
            orders={orders}
            vouchers={vouchers}
            settings={settings}
            actor={actor}
            onToast={showToast}
          />
        )}
        {activeTab === 'products' && (
          <ProductsView products={products} actor={actor} onToast={showToast} />
        )}
        {activeTab === 'vouchers' && (role === 'super_admin' || role === 'manager') && (
          <VouchersView
            vouchers={vouchers}
            products={products}
            actor={actor}
            onToast={showToast}
          />
        )}
        {activeTab === 'customers' && (
          <CustomersView
            customers={customers}
            orders={orders}
            actor={actor}
            onToast={showToast}
          />
        )}
        {activeTab === 'tickets' && (
          <TicketsView tickets={tickets} actor={actor} onToast={showToast} />
        )}
        {activeTab === 'broadcast' && (
          <BroadcastView
            announcements={announcements}
            customers={customers}
            actor={actor}
            onToast={showToast}
          />
        )}
        {activeTab === 'transactions' && <TransactionsView transactions={transactions} />}
        {activeTab === 'team' && role === 'super_admin' && (
          <TeamView admins={admins} actor={actor} onToast={showToast} />
        )}
        {activeTab === 'settings' && (
          <SettingsView settings={settings} actor={actor} onToast={showToast} />
        )}
        {activeTab === 'audit' && <AuditLogsView logs={auditLogs} />}
        {activeTab === 'simulator' && (
          <BotSimulatorView
            uid={user.uid}
            userName={user.displayName || 'Preview Customer'}
            userEmail={user.email || ''}
            products={products}
            orders={orders}
            settings={settings}
            onToast={showToast}
          />
        )}
        {activeTab === 'botdocs' && <BotDocsView onToast={showToast} />}
      </SidebarLayout>

      <ToastBanner toast={toast} onClose={() => setToast(null)} />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <FenixConsole />
    </ErrorBoundary>
  );
}
