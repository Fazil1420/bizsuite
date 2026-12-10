import { Link } from 'react-router';
import { FileText, Percent, Tag, Banknote, Settings, ArrowRight, BarChart3, ShoppingCart } from 'lucide-react';
import { useShopProfile } from '../hooks/useShopProfile';

const TOOLS = [
  {
    title: 'Invoice & Quotation Maker',
    desc: 'Generate clean A4 PDF bills and estimates with your shop logo and tax.',
    path: '/invoice-generator',
    icon: FileText,
    color: 'bg-indigo-50 text-indigo-600',
  },
  {
    title: 'Margin, Markup & Tax',
    desc: 'Calculate profit margins, discount impact, and inclusive/exclusive tax.',
    path: '/margin-calculator',
    icon: Percent,
    color: 'bg-emerald-50 text-emerald-600',
  },
  {
    title: 'Shelf Price Tag Maker',
    desc: 'Create printable A4 retail offer cards and shelf labels (8 per page).',
    path: '/price-tag-maker',
    icon: Tag,
    color: 'bg-amber-50 text-amber-600',
  },
  {
    title: 'Daily Cash Counter',
    desc: 'Count notes/coins, reconcile closing cash, and export daily summaries.',
    path: '/cash-counter',
    icon: Banknote,
    color: 'bg-rose-50 text-rose-600',
  },
  {
    title: 'Local Purchase & Stock',
    desc: 'Record supplier bills, auto-update stock, and merge duplicate inventory.',
    path: '/purchase-stock',
    icon: ShoppingCart,
    color: 'bg-sky-50 text-sky-600',
  },
  {
    title: 'Reports & Ledgers',
    desc: 'Date & name filtered Purchase, Stock, Customer & Supplier PDF reports.',
    path: '/reports',
    icon: BarChart3,
    color: 'bg-purple-50 text-purple-600',
  },
];

export default function Dashboard() {
  const { profile } = useShopProfile();

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Welcome, {profile.name || 'My Store'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            All tools work 100% offline. Pick a utility below to get started.
          </p>
        </div>
        <Link
          to="/settings"
          className="inline-flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium rounded-lg transition"
        >
          <Settings className="w-4 h-4" />
          Edit Shop Profile
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {TOOLS.map(({ title, desc, path, icon: Icon, color }) => (
          <Link
            key={path}
            to={path}
            className="group bg-white p-5 rounded-xl border border-slate-200 shadow-sm hover:border-indigo-300 hover:shadow-md transition flex flex-col justify-between"
          >
            <div className="flex items-start gap-4">
              <div className={`p-3 rounded-xl ${color}`}>
                <Icon className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <h2 className="font-bold text-slate-900 group-hover:text-indigo-600 transition">
                  {title}
                </h2>
                <p className="text-sm text-slate-500 mt-1">{desc}</p>
              </div>
            </div>
            <div className="mt-4 flex items-center text-xs font-semibold text-indigo-600">
              Open Tool <ArrowRight className="w-3.5 h-3.5 ml-1 group-hover:translate-x-1 transition" />
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}