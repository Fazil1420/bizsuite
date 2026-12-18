import { useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import {
  LayoutGrid,
  FileText,
  Percent,
  Tag,
  Banknote,
  ShoppingCart,
  BarChart3,
  Wallet,
  Scale,
  Building2,
  AlertTriangle,
  Settings,
  X,
} from 'lucide-react';

const BILLING_ITEMS = [
  { path: '/invoice-generator', label: 'Invoice & Ledger', icon: FileText },
  { path: '/purchase-stock', label: 'Purchase & Stock', icon: ShoppingCart },
  { path: '/wastage', label: 'Wastage & Damage', icon: AlertTriangle },
  { path: '/margin-calculator', label: 'Margin & Tax Calc', icon: Percent },
  { path: '/price-tag-maker', label: 'Price Tag Maker', icon: Tag },
];

const ACCOUNTS_ITEMS = [
  { path: '/cash-counter', label: 'Daily Cash Counter', icon: Banknote },
  { path: '/expenses', label: 'Expenses', icon: Wallet },
  { path: '/fixed-assets', label: 'Fixed Assets', icon: Building2 },
  { path: '/accounts', label: 'Final Accounts (TB / P&L / BS)', icon: Scale },
];

export default function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [openMenu, setOpenMenu] = useState<'billing' | 'accounts' | null>(null);

  const isBillingActive = BILLING_ITEMS.some((i) => i.path === pathname);
  const isAccountsActive = ACCOUNTS_ITEMS.some((i) => i.path === pathname);

  const navLinkClass = (active: boolean) =>
    `flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition ${
      active
        ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/25'
        : 'text-slate-700 hover:bg-white/70'
    }`;

  return (
    <div className="min-h-screen flex flex-col md:flex-row text-slate-900">
      {/* Desktop Glass Sidebar */}
      <aside className="hidden md:flex md:flex-col md:w-64 glass-surface border-r border-white/60 p-4 sticky top-0 h-screen justify-between shrink-0">
        <div className="space-y-5 overflow-y-auto pr-1">
          <Link to="/" className="block px-2 pt-1">
            <span className="text-xl font-extrabold bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent">
              BizSuite Tools
            </span>
          </Link>

          <nav className="space-y-4">
            <div>
              <Link to="/" className={navLinkClass(pathname === '/')}>
                <LayoutGrid className="w-4 h-4" /> Home
              </Link>
            </div>

            <div className="space-y-1">
              <div className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Billing &amp; Stock
              </div>
              {BILLING_ITEMS.map(({ path, label, icon: Icon }) => (
                <Link key={path} to={path} className={navLinkClass(pathname === path)}>
                  <Icon className="w-4 h-4" /> {label}
                </Link>
              ))}
            </div>

            <div className="space-y-1">
              <div className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Accounts &amp; Finance
              </div>
              {ACCOUNTS_ITEMS.map(({ path, label, icon: Icon }) => (
                <Link key={path} to={path} className={navLinkClass(pathname === path)}>
                  <Icon className="w-4 h-4" /> {label}
                </Link>
              ))}
            </div>

            <div className="space-y-1">
              <div className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Analytics
              </div>
              <Link to="/reports" className={navLinkClass(pathname === '/reports')}>
                <BarChart3 className="w-4 h-4" /> Reports &amp; Ledgers
              </Link>
            </div>
          </nav>
        </div>

        <div className="pt-3 border-t border-slate-200/60">
          <Link to="/settings" className={navLinkClass(pathname === '/settings')}>
            <Settings className="w-4 h-4" /> Shop Profile &amp; Backup
          </Link>
        </div>
      </aside>

      {/* Mobile Top Glass Header */}
      <header className="md:hidden sticky top-0 z-30 glass-surface border-b border-white/60 px-4 py-2 flex items-center justify-between">
        <Link
          to="/"
          onClick={() => setOpenMenu(null)}
          className="text-lg font-extrabold bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent"
        >
          BizSuite Tools
        </Link>
        
      </header>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <main className="flex-1 p-3 md:p-6 pb-24 md:pb-10 max-w-6xl w-full mx-auto">
          {children}
        </main>

        <footer className="hidden md:flex items-center justify-between px-8 py-4 text-xs text-slate-500 border-t border-white/60 bg-white/40 backdrop-blur-md">
          <span>© 2026 BizSuite — Free Offline Business Tools</span>
          <div className="flex gap-4">
            <Link to="/privacy-policy" className="hover:text-indigo-600">
              Privacy Policy
            </Link>
            <Link to="/about" className="hover:text-indigo-600">
              About
            </Link>
          </div>
        </footer>
      </div>

      {/* Mobile Category Popup Sheet (Glassmorphism) */}
      {openMenu && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-slate-900/25 backdrop-blur-xs flex items-end justify-center p-3 pb-24"
          onClick={() => setOpenMenu(null)}
        >
          <div
            className="w-full max-w-md glass-surface rounded-2xl p-4 space-y-2 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-2 pb-2 border-b border-slate-200/60">
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                {openMenu === 'billing' ? 'Billing & Stock' : 'Accounts & Finance'}
              </span>
              <button
                type="button"
                onClick={() => setOpenMenu(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              {(openMenu === 'billing' ? BILLING_ITEMS : ACCOUNTS_ITEMS).map(
                ({ path, label, icon: Icon }) => (
                  <Link
                    key={path}
                    to={path}
                    onClick={() => setOpenMenu(null)}
                    className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
                      pathname === path
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-white/60 text-slate-800 hover:bg-white'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {label}
                  </Link>
                )
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Floating 5-Icon Glassmorphism Dock */}
      <nav className="md:hidden fixed bottom-2.5 left-2.5 right-2.5 z-50 glass-surface rounded-3xl px-1.5 py-1.5 grid grid-cols-5 gap-1">
        <Link
          to="/"
          onClick={() => setOpenMenu(null)}
          className="flex flex-col items-center justify-center gap-0.5 py-1"
        >
          <span
            className={`w-9 h-9 rounded-2xl flex items-center justify-center transition-all ${
              pathname === '/' && !openMenu
                ? 'glass-icon-active text-white scale-105'
                : 'glass-icon text-indigo-600'
            }`}
          >
            <LayoutGrid className="w-4 h-4" />
          </span>
          <span className="text-[10px] font-semibold text-slate-700">Home</span>
        </Link>

        <button
          type="button"
          onClick={() => setOpenMenu(openMenu === 'billing' ? null : 'billing')}
          className="flex flex-col items-center justify-center gap-0.5 py-1"
        >
          <span
            className={`w-9 h-9 rounded-2xl flex items-center justify-center transition-all ${
              openMenu === 'billing' || (isBillingActive && !openMenu)
                ? 'glass-icon-active text-white scale-105'
                : 'glass-icon text-sky-600'
            }`}
          >
            <FileText className="w-4 h-4" />
          </span>
          <span className="text-[10px] font-semibold text-slate-700">Billing</span>
        </button>

        <button
          type="button"
          onClick={() => setOpenMenu(openMenu === 'accounts' ? null : 'accounts')}
          className="flex flex-col items-center justify-center gap-0.5 py-1"
        >
          <span
            className={`w-9 h-9 rounded-2xl flex items-center justify-center transition-all ${
              openMenu === 'accounts' || (isAccountsActive && !openMenu)
                ? 'glass-icon-active text-white scale-105'
                : 'glass-icon text-violet-600'
            }`}
          >
            <Scale className="w-4 h-4" />
          </span>
          <span className="text-[10px] font-semibold text-slate-700">Accounts</span>
        </button>

        <Link
          to="/reports"
          onClick={() => setOpenMenu(null)}
          className="flex flex-col items-center justify-center gap-0.5 py-1"
        >
          <span
            className={`w-9 h-9 rounded-2xl flex items-center justify-center transition-all ${
              pathname === '/reports' && !openMenu
                ? 'glass-icon-active text-white scale-105'
                : 'glass-icon text-emerald-600'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
          </span>
          <span className="text-[10px] font-semibold text-slate-700">Reports</span>
        </Link>

        <Link
          to="/settings"
          onClick={() => setOpenMenu(null)}
          className="flex flex-col items-center justify-center gap-0.5 py-1"
        >
          <span
            className={`w-9 h-9 rounded-2xl flex items-center justify-center transition-all ${
              pathname === '/settings' && !openMenu
                ? 'glass-icon-active text-white scale-105'
                : 'glass-icon text-slate-600'
            }`}
          >
            <Settings className="w-4 h-4" />
          </span>
          <span className="text-[10px] font-semibold text-slate-700">Settings</span>
        </Link>
      </nav>
    </div>
  );
}