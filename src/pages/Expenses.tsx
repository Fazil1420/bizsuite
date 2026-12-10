import { useState, useMemo } from 'react';
import { Wallet, Save, Check, Trash2, Search } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type TaxType } from '../db/db';
import { useShopProfile } from '../hooks/useShopProfile';
import { useTaxRates } from '../hooks/useTaxRates';

const CATEGORIES = [
  'Rent',
  'Electricity & Water',
  'Salary & Wages',
  'Transport & Freight',
  'Packaging & Supplies',
  'Telephone & Internet',
  'Repairs & Maintenance',
  'Tea & Staff Welfare',
  'Other Expense',
];

export default function Expenses() {
  const { profile } = useShopProfile();
  const { rates } = useTaxRates();

  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'UPI' | 'BANK'>('CASH');
  const [taxType, setTaxType] = useState<TaxType>('UNREGISTERED');
  const [taxRate, setTaxRate] = useState<number>(0);
  const [taxableAmount, setTaxableAmount] = useState<number>(0);
  const [tdsRate, setTdsRate] = useState<number>(0);
  const tdsAmount = Number(((taxableAmount * tdsRate) / 100).toFixed(2));
  const [savedNotice, setSavedNotice] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const expenses = useLiveQuery(() => db.expenses.orderBy('date').reverse().toArray()) ?? [];

  // Tax math
  const effectiveRate = taxType === 'UNREGISTERED' ? 0 : taxRate;
  const totalTax = (taxableAmount * effectiveRate) / 100;
  const cgst = taxType === 'GST' ? totalTax / 2 : 0;
  const sgst = taxType === 'GST' ? totalTax / 2 : 0;
  const igst = taxType === 'IGST' ? totalTax : 0;
  const grandTotal = taxableAmount + totalTax;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (taxableAmount <= 0) return;

    const nextNo = `EXP-${String(expenses.length + 1).padStart(4, '0')}`;
    await db.expenses.add({
      voucherNo: nextNo,
      date,
      category,
      description: description.trim(),
      paymentMode,
      taxType,
      taxRate: effectiveRate,
      taxableAmount,
      cgst,
      sgst,
      igst,
      grandTotal,
      tdsRate,
      tdsAmount,
      createdAt: Date.now(),
    });

    setDescription('');
    setTaxableAmount(0);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const filteredExpenses = useMemo(
    () =>
      expenses.filter((exp) => {
        if (fromDate && exp.date < fromDate) return false;
        if (toDate && exp.date > toDate) return false;
        if (
          search.trim() &&
          !exp.category.toLowerCase().includes(search.toLowerCase()) &&
          !exp.description.toLowerCase().includes(search.toLowerCase()) &&
          !exp.voucherNo.toLowerCase().includes(search.toLowerCase())
        ) {
          return false;
        }
        return true;
      }),
    [expenses, fromDate, toDate, search]
  );

  const totalSpent = filteredExpenses.reduce((s, e) => s + e.grandTotal, 0);
  const totalInputTax = filteredExpenses.reduce((s, e) => s + e.cgst + e.sgst + e.igst, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Wallet className="w-6 h-6 text-indigo-600" />
          Expenses (Taxable &amp; Non-Taxable)
        </h1>
        <p className="text-sm text-slate-500">
          Record daily shop expenses with optional GST / IGST for P&amp;L and input tax tracking.
        </p>
      </div>

      {/* Expense Entry Form */}
      <form
        onSubmit={handleSave}
        className="bg-white p-5 md:p-6 rounded-xl border border-slate-200 shadow-sm space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Payment Mode</label>
            <select
              value={paymentMode}
              onChange={(e) => setPaymentMode(e.target.value as 'CASH' | 'UPI' | 'BANK')}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
            >
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="BANK">Bank Transfer</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Tax Type</label>
            <select
              value={taxType}
              onChange={(e) => setTaxType(e.target.value as TaxType)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white font-medium"
            >
              <option value="UNREGISTERED">Unregistered (No Tax)</option>
              <option value="GST">GST (CGST + SGST)</option>
              <option value="IGST">IGST</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
          <div className="sm:col-span-5">
            <label className="block text-xs font-medium text-slate-500 mb-1">
              Description / Party Name
            </label>
            <input
              type="text"
              placeholder="e.g., Shop Rent Dec, Electricity Bill..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>

          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-500 mb-1">
              Base Amount ({profile.currency.trim()})
            </label>
            <input
              type="number"
              min={0.01}
              step="0.01"
              placeholder="0.00"
              value={taxableAmount || ''}
              onChange={(e) => setTaxableAmount(Number(e.target.value))}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-semibold"
              required
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-500 mb-1">Tax %</label>
            <select
              disabled={taxType === 'UNREGISTERED'}
              value={effectiveRate}
              onChange={(e) => setTaxRate(Number(e.target.value))}
              className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-sm bg-white disabled:bg-slate-100"
            >
              {rates.map((r) => (
                <option key={r} value={r}>
                  {r}%
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
          <label className="text-xs font-medium text-slate-500">TDS Deduction (Optional):</label>
          <select
            value={tdsRate}
            onChange={(e) => setTdsRate(Number(e.target.value))}
            className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
          >
            <option value={0}>No TDS (0%)</option>
            <option value={1}>1% (Sec 194C Individual)</option>
            <option value={2}>2% (Sec 194C Company / 194J Tech)</option>
            <option value={5}>5% (Sec 194H Commission)</option>
            <option value={10}>10% (Sec 194I Rent / 194J Prof)</option>
          </select>
          {tdsAmount > 0 && (
            <span className="text-xs text-amber-700 font-semibold">
              TDS Payable: {profile.currency}{tdsAmount.toFixed(2)} • Net Paid: {profile.currency}
              {(grandTotal - tdsAmount).toFixed(2)}
            </span>
          )}
        </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg shadow-sm transition"
            >
              {savedNotice ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
              {savedNotice ? 'Saved!' : 'Save'}
            </button>
          </div>
        </div>

        {/* Live Tax Preview */}
        {taxableAmount > 0 && (
          <div className="p-3 bg-slate-50 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <div>
              Base: <strong>{profile.currency}{taxableAmount.toFixed(2)}</strong>
              {taxType === 'GST' && (
                <span>
                  {' '}• CGST: {profile.currency}{cgst.toFixed(2)} • SGST: {profile.currency}
                  {sgst.toFixed(2)}
                </span>
              )}
              {taxType === 'IGST' && (
                <span> • IGST: {profile.currency}{igst.toFixed(2)}</span>
              )}
            </div>
            <div className="text-sm font-bold text-indigo-600">
              Total: {profile.currency}{grandTotal.toFixed(2)}
            </div>
          </div>
        )}
      </form>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500">Total Expenses ({filteredExpenses.length})</div>
          <div className="text-xl font-bold text-rose-600">
            {profile.currency}{totalSpent.toFixed(2)}
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500">Input GST / IGST on Expenses</div>
          <div className="text-xl font-bold text-indigo-600">
            {profile.currency}{totalInputTax.toFixed(2)}
          </div>
        </div>
      </div>

      {/* Expense List + Filters */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search category or description..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 border border-slate-300 rounded-lg text-xs"
            />
          </div>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
          />
          {(search || fromDate || toDate) && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setFromDate('');
                setToDate('');
              }}
              className="px-2.5 py-1.5 text-xs bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              Clear
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b text-xs text-slate-600">
              <tr>
                <th className="px-3 py-2.5">Date</th>
                <th className="px-3 py-2.5">Category / Details</th>
                <th className="px-3 py-2.5">Mode</th>
                <th className="px-3 py-2.5">Tax</th>
                <th className="px-3 py-2.5 text-right">Total</th>
                <th className="px-2 py-2.5"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredExpenses.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-xs text-slate-400">
                    No expenses recorded yet.
                  </td>
                </tr>
              ) : (
                filteredExpenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                      {exp.date}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-slate-800 text-xs">{exp.category}</div>
                      {exp.description && (
                        <div className="text-[11px] text-slate-500">{exp.description}</div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">{exp.paymentMode}</td>
                    <td className="px-3 py-2.5 text-xs">
                      <span className="px-2 py-0.5 text-[10px] font-bold bg-indigo-50 text-indigo-700 rounded-full">
                        {exp.taxType === 'UNREGISTERED' ? '0%' : `${exp.taxRate}% ${exp.taxType}`}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold text-slate-900">
                      {profile.currency}{exp.grandTotal.toFixed(2)}
                    </td>
                    <td className="px-2 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => exp.id && db.expenses.delete(exp.id)}
                        className="p-1 text-slate-400 hover:text-red-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}