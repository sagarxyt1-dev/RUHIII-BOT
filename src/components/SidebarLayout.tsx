import { useState } from 'react';
import {
  Flame,
  LayoutDashboard,
  ShoppingBag,
  Package,
  Ticket,
  Users,
  MessageSquare,
  Megaphone,
  ReceiptIndianRupee,
  Shield,
  Settings,
  ScrollText,
  Smartphone,
  TerminalSquare,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import type { AdminRole } from '../lib/types';
import { RoleText } from './ui/StatusText';

export type NavTab =
  | 'overview'
  | 'orders'
  | 'products'
  | 'vouchers'
  | 'customers'
  | 'tickets'
  | 'broadcast'
  | 'transactions'
  | 'team'
  | 'settings'
  | 'audit'
  | 'simulator'
  | 'botdocs';

interface NavEntry {
  id: NavTab;
  label: string;
  group: string;
  icon: typeof LayoutDashboard;
  minRole?: AdminRole;
}

const NAV_ITEMS: NavEntry[] = [
  { id: 'overview', label: 'Overview', group: 'Operations', icon: LayoutDashboard },
  { id: 'orders', label: 'Orders', group: 'Operations', icon: ShoppingBag },
  { id: 'transactions', label: 'Transactions', group: 'Operations', icon: ReceiptIndianRupee },
  { id: 'products', label: 'Products', group: 'Catalog', icon: Package },
  { id: 'vouchers', label: 'Vouchers', group: 'Catalog', icon: Ticket, minRole: 'manager' },
  { id: 'customers', label: 'Customers', group: 'Community', icon: Users },
  { id: 'tickets', label: 'Support Tickets', group: 'Community', icon: MessageSquare },
  { id: 'broadcast', label: 'Announcements', group: 'Community', icon: Megaphone },
  { id: 'simulator', label: 'Bot Preview', group: 'Telegram Bot', icon: Smartphone },
  { id: 'botdocs', label: 'Python Bot & Setup', group: 'Telegram Bot', icon: TerminalSquare },
  { id: 'team', label: 'Team & RBAC', group: 'System', icon: Shield, minRole: 'super_admin' },
  { id: 'settings', label: 'Settings', group: 'System', icon: Settings },
  { id: 'audit', label: 'Audit Logs', group: 'System', icon: ScrollText },
];

const ROLE_RANK: Record<AdminRole, number> = {
  support: 1,
  manager: 2,
  super_admin: 3,
};

interface Props {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  userEmail: string;
  userName: string;
  role: AdminRole;
  maintenanceMode: boolean;
  pendingOrdersCount: number;
  openTicketsCount: number;
  onSignOut: () => void;
  children: React.ReactNode;
}

export function SidebarLayout({
  activeTab,
  onSelectTab,
  userEmail,
  userName,
  role,
  maintenanceMode,
  pendingOrdersCount,
  openTicketsCount,
  onSignOut,
  children,
}: Props) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const visibleItems = NAV_ITEMS.filter(
    (item) => !item.minRole || ROLE_RANK[role] >= ROLE_RANK[item.minRole],
  );
  const groups = Array.from(new Set(visibleItems.map((i) => i.group)));
  const currentItem = NAV_ITEMS.find((i) => i.id === activeTab) || NAV_ITEMS[0];

  const handleSelect = (tab: NavTab) => {
    onSelectTab(tab);
    setDrawerOpen(false);
  };

  const renderSidebar = () => (
    <div className="flex flex-col h-full bg-[#0d0d10] border-r border-[#232329]">
      {/* Brand Header */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-[#232329] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <Flame className="w-5 h-5 text-[#f97316] shrink-0" />
          <span className="font-display text-base font-semibold tracking-tight text-white whitespace-nowrap truncate">
            FENIX STORE
          </span>
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden text-[#a1a1aa] hover:text-white p-1"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Dashboard Navigation">
        {groups.map((group) => (
          <div key={group} className="space-y-1">
            <p className="px-3 text-xs font-medium text-[#71717a] mb-1.5">{group}</p>
            {visibleItems
              .filter((item) => item.group === group)
              .map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                const count =
                  item.id === 'orders'
                    ? pendingOrdersCount
                    : item.id === 'tickets'
                      ? openTicketsCount
                      : 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-sm rounded-lg transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#f97316]/12 text-[#f97316] font-medium'
                        : 'text-[#a1a1aa] hover:text-[#f4f4f5] hover:bg-[#17171b]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0 truncate">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {count > 0 && (
                      <span className="font-mono text-xs tabular-nums text-[#f97316] shrink-0">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
          </div>
        ))}
      </nav>

      {/* Account Footer */}
      <div className="p-4 border-t border-[#232329] space-y-3 shrink-0">
        <div className="space-y-0.5 min-w-0">
          <p className="text-sm font-medium text-[#f4f4f5] truncate">{userName || 'Admin'}</p>
          <p className="text-xs text-[#71717a] truncate">{userEmail}</p>
          <div className="pt-0.5">
            <RoleText role={role} />
          </div>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-[#a1a1aa] hover:text-white border border-[#232329] hover:bg-[#17171b] rounded-lg transition-colors whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#09090b] text-[#f4f4f5] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {renderSidebar()}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 max-w-[85vw] h-full">{renderSidebar()}</div>
          <button
            type="button"
            className="flex-1 bg-black/70"
            aria-label="Close drawer backdrop"
            onClick={() => setDrawerOpen(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 px-4 sm:px-6 lg:px-8 border-b border-[#232329] bg-[#09090b]/95 backdrop-blur sticky top-0 z-30 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#a1a1aa] hover:text-white"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#71717a] hidden sm:inline whitespace-nowrap">
                {currentItem.group}
              </span>
              <span className="text-[#3f3f46] hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-display text-base sm:text-lg font-semibold text-white truncate">
                {currentItem.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {maintenanceMode && (
              <span className="text-xs font-medium text-amber-400 whitespace-nowrap">
                Maintenance Mode Active
              </span>
            )}
            <button
              type="button"
              onClick={() => onSelectTab('simulator')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#2d2d35] hover:border-[#f97316]/60 text-[#f4f4f5] rounded-lg transition-colors whitespace-nowrap"
            >
              <Smartphone className="w-3.5 h-3.5 text-[#f97316]" />
              Bot Preview
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
