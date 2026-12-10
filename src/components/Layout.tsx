import { Link, useLocation } from 'react-router';
import { Capacitor } from '@capacitor/core';
import {
  LayoutGrid,
  FileText,
  Percent,
  Tag,
  Banknote,
  Settings,
  ShoppingCart,
  BarChart3,
  Wallet,
  Scale,
  Building2,
} from 'lucide-react';

const NAV_ITEMS = [
  { path: '/', label: 'Home', icon: LayoutGrid },
  { path: '/invoice-generator', label: 'Invoice', icon: FileText },
  { path: '/margin-calculator', label: 'Margin', icon: Percent },
  { path: '/price-tag-maker', label: 'Price Tags', icon: Tag },
  { path: '/cash-counter', label: 'Cash', icon: Banknote },
  { path: '/purchase-stock', label: 'Purchase Stock', icon: ShoppingCart },
  { path: '/reports', label: 'Reports', icon: BarChart3 },
  { path: '/expenses', label: 'Expenses', icon: Wallet },
  { path: '/fixed-assets', label: 'Fixed Assets', icon: Scale },
  { path: '/assets-wastage', label: 'Assets & Wastage', icon: Building2 },
];

export default function Layout({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const isNative = Capacitor.isNativePlatform();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-60 md:flex-col bg-white border-r border-slate-200 p-4">
        <div className="text-xl font-bold text-indigo-600 mb-6 px-2">
          BizSuite Tools
        </div>
        <nav className="flex-1 space-y-1">
          {NAV_ITEMS.map(({ path, label, icon: Icon }) => {
            const active = pathname === path;
            return (
              <Link
                key={path}
                to={path}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                  active
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </Link>
            );
          })}
        </nav>
        <Link
          to="/settings"
          className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
            pathname === '/settings'
              ? 'bg-indigo-50 text-indigo-700'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Settings className="w-4 h-4" />
          Shop Profile
        </Link>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col pb-16 md:pb-0">
        <header className="md:hidden bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between sticky top-0 z-10">
          <span className="font-bold text-indigo-600 text-lg">BizSuite</span>
          <Link to="/settings" className="p-1.5 text-slate-600">
            <Settings className="w-5 h-5" />
          </Link>
        </header>

        <main className="flex-1 p-4 md:p-8 max-w-5xl w-full mx-auto">
          {children}
        </main>

        {/* Web-only Footer for AdSense Trust Pages */}
        {!isNative && (
          <footer className="hidden md:block border-t border-slate-200 bg-white py-4 px-8 text-xs text-slate-500">
            <div className="max-w-5xl mx-auto flex justify-between">
              <span>© {new Date().getFullYear()} BizSuite — Free Offline Business Tools</span>
              <div className="space-x-4">
                <Link to="/privacy-policy" className="hover:underline">Privacy Policy</Link>
                <Link to="/about" className="hover:underline">About</Link>
              </div>
            </div>
          </footer>
        )}
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 flex justify-around py-2 z-20">
        {NAV_ITEMS.map(({ path, label, icon: Icon }) => {
          const active = pathname === path;
          return (
            <Link
              key={path}
              to={path}
              className={`flex flex-col items-center gap-1 text-[11px] font-medium ${
                active ? 'text-indigo-600' : 'text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5" />
              {label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}