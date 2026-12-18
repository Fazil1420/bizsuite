import { useState, useMemo } from 'react';
import { Link } from 'react-router';
import {
  FileText,
  ShoppingCart,
  BarChart3,
  Wallet,
  Scale,
  Banknote,
  Building2,
  AlertTriangle,
  Percent,
  Tag,
  TrendingUp,
  TrendingDown,
} from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { useShopProfile } from '../hooks/useShopProfile';

const TOOLS = [
  { label: 'Invoice', path: '/invoice-generator', icon: FileText, color: 'text-indigo-600' },
  { label: 'Purchase', path: '/purchase-stock', icon: ShoppingCart, color: 'text-sky-600' },
  { label: 'Cash', path: '/cash-counter', icon: Banknote, color: 'text-emerald-600' },
  { label: 'Expenses', path: '/expenses', icon: Wallet, color: 'text-rose-600' },
  { label: 'Reports', path: '/reports', icon: BarChart3, color: 'text-purple-600' },
  { label: 'Accounts', path: '/accounts', icon: Scale, color: 'text-violet-600' },
  { label: 'Assets', path: '/fixed-assets', icon: Building2, color: 'text-amber-600' },
  { label: 'Wastage', path: '/wastage', icon: AlertTriangle, color: 'text-red-500' },
  { label: 'Margin', path: '/margin-calculator', icon: Percent, color: 'text-teal-600' },
  { label: 'Tags', path: '/price-tag-maker', icon: Tag, color: 'text-pink-600' },
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function Dashboard() {
  const { profile } = useShopProfile();
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState(currentYear);

  const invoices = useLiveQuery(() => db.invoices.toArray()) ?? [];
  const receipts = useLiveQuery(() => db.receipts.toArray()) ?? [];
  const purchases = useLiveQuery(() => db.purchases.toArray()) ?? [];
  const supplierPayments = useLiveQuery(() => db.supplierPayments.toArray()) ?? [];
  const expenses = useLiveQuery(() => db.expenses.toArray()) ?? [];

  const yearlyData = useMemo(() => {
    const inflow = Array(12).fill(0);
    const outflow = Array(12).fill(0);
    const yearPrefix = `${selectedYear}-`;

    const getMonthIdx = (dateStr: string) => {
      if (!dateStr?.startsWith(yearPrefix)) return -1;
      const m = parseInt(dateStr.slice(5, 7), 10) - 1;
      return m >= 0 && m < 12 ? m : -1;
    };

    // Inflow: Paid Invoices + Customer Receipts
    for (const inv of invoices) {
      if (inv.docType === 'INVOICE' && inv.paymentStatus !== 'CREDIT') {
        const idx = getMonthIdx(inv.date);
        if (idx !== -1) inflow[idx] += inv.grandTotal;
      }
    }
    for (const r of receipts) {
      const idx = getMonthIdx(r.date);
      if (idx !== -1) inflow[idx] += r.amount;
    }

    // Outflow: Paid Purchases + Supplier Payments + Expenses
    for (const p of purchases) {
      if (p.paymentStatus !== 'CREDIT') {
        const idx = getMonthIdx(p.date);
        if (idx !== -1) outflow[idx] += p.grandTotal;
      }
    }
    for (const sp of supplierPayments) {
      const idx = getMonthIdx(sp.date);
      if (idx !== -1) outflow[idx] += sp.amount;
    }
    for (const e of expenses) {
      const idx = getMonthIdx(e.date);
      if (idx !== -1) outflow[idx] += e.grandTotal - (e.tdsAmount ?? 0);
    }

    const totalInflow = inflow.reduce((a, b) => a + b, 0);
    const totalOutflow = outflow.reduce((a, b) => a + b, 0);
    const maxVal = Math.max(100, ...inflow, ...outflow);

    return { inflow, outflow, totalInflow, totalOutflow, maxVal };
  }, [invoices, receipts, purchases, supplierPayments, expenses, selectedYear]);

  // SVG Line Chart geometry
  const W = 600;
  const H = 190;
  const padX = 36;
  const padY = 20;
  const plotW = W - padX * 2;
  const plotH = H - padY * 2;

  const toX = (i: number) => padX + (i * plotW) / 11;
  const toY = (val: number) => padY + plotH - (val / yearlyData.maxVal) * plotH;

  const inflowPath = yearlyData.inflow
    .map((v, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(v).toFixed(1)}`)
    .join(' ');
  const outflowPath = yearlyData.outflow
    .map((v, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(v).toFixed(1)}`)
    .join(' ');

  return (
    <div className="space-y-4">
      {/* Compact Welcome Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg md:text-xl font-extrabold text-slate-900">
            {profile.name || 'BizSuite'}
          </h1>
          <p className="text-[11px] text-slate-500">Quick Tools &amp; Cash Flow</p>
        </div>
        <select
          value={selectedYear}
          onChange={(e) => setSelectedYear(Number(e.target.value))}
          className="px-2.5 py-1.5 glass-surface rounded-xl text-xs font-bold text-slate-700"
        >
          {[currentYear - 2, currentYear - 1, currentYear, currentYear + 1].map((yr) => (
            <option key={yr} value={yr}>
              {yr}
            </option>
          ))}
        </select>
      </div>

      {/* Glassmorphism Icon Grid (4 cols mobile, 5 cols desktop) */}
      <div className="grid grid-cols-4 sm:grid-cols-5 gap-2.5 md:gap-3">
        {TOOLS.map(({ label, path, icon: Icon, color }) => (
          <Link
            key={path}
            to={path}
            className="glass-surface rounded-2xl p-2.5 md:p-3.5 flex flex-col items-center justify-center gap-1.5 hover:scale-[1.03] active:scale-95 transition-all"
          >
            <span className={`w-10 h-10 md:w-11 md:h-11 rounded-2xl glass-icon flex items-center justify-center ${color}`}>
              <Icon className="w-5 h-5" />
            </span>
            <span className="text-[11px] md:text-xs font-semibold text-slate-700 text-center leading-tight">
              {label}
            </span>
          </Link>
        ))}
      </div>

      {/* Yearly Inflow vs Outflow Line Chart */}
      <div className="bg-white p-4 md:p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-800">
              Inflow vs Outflow ({selectedYear})
            </h2>
            <p className="text-[11px] text-slate-500">Monthly cash movement</p>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <div className="flex items-center gap-1.5 bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-xl font-bold">
              <TrendingUp className="w-3.5 h-3.5" />
              In: {profile.currency}
              {yearlyData.totalInflow.toFixed(0)}
            </div>
            <div className="flex items-center gap-1.5 bg-rose-50 text-rose-600 px-2.5 py-1 rounded-xl font-bold">
              <TrendingDown className="w-3.5 h-3.5" />
              Out: {profile.currency}
              {yearlyData.totalOutflow.toFixed(0)}
            </div>
          </div>
        </div>

        {/* Responsive SVG Line Chart */}
        <div className="w-full overflow-x-auto">
          <svg viewBox={`0 0 ${W} ${H + 22}`} className="w-full min-w-[340px] h-auto">
            {/* Horizontal Grid Lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((step) => {
              const y = padY + plotH * (1 - step);
              return (
                <line
                  key={step}
                  x1={padX}
                  y1={y}
                  x2={W - padX}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
              );
            })}

            {/* Inflow Line (Emerald) */}
            <path
              d={inflowPath}
              fill="none"
              stroke="#10b981"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Outflow Line (Rose) */}
            <path
              d={outflowPath}
              fill="none"
              stroke="#f43f5e"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Data Points + Month Labels */}
            {MONTHS.map((m, i) => (
              <g key={m}>
                <circle cx={toX(i)} cy={toY(yearlyData.inflow[i])} r="3.5" fill="#10b981" />
                <circle cx={toX(i)} cy={toY(yearlyData.outflow[i])} r="3.5" fill="#f43f5e" />
                <text
                  x={toX(i)}
                  y={H + 12}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#64748b"
                  fontWeight="600"
                >
                  {m}
                </text>
              </g>
            ))}
          </svg>
        </div>

        {/* Legend */}
        <div className="flex items-center justify-center gap-5 text-[11px] font-semibold text-slate-600 pt-1">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Inflow (Sales &amp; Receipts)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Outflow (Purchases &amp; Expenses)
          </span>
        </div>
      </div>
    </div>
  );
}