import { useState } from 'react';
import { Banknote, Copy, Check, Download, RotateCcw, Save, History, Trash2 } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useLiveQuery } from 'dexie-react-hooks';
import { useShopProfile } from '../hooks/useShopProfile';
import { db, type CashTallyRecord } from '../db/db';

const INR_DENOMS = [500, 200, 100, 50, 20, 10, 5, 2, 1];
const STD_DENOMS = [100, 50, 20, 10, 5, 2, 1];

export default function CashCounter() {
  const { profile } = useShopProfile();
  const denominations = profile.currency === '₹' ? INR_DENOMS : STD_DENOMS;

  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [counts, setCounts] = useState<Record<number, number>>({});
  const [openingCash, setOpeningCash] = useState<number>(0);
  const [totalSales, setTotalSales] = useState<number>(0);
  const [upiCardSales, setUpiCardSales] = useState<number>(0);
  const [creditSales, setCreditSales] = useState<number>(0);
  const [expenses, setExpenses] = useState<number>(0);
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [searchDate, setSearchDate] = useState('');

  const updateCount = (denom: number, value: number) => {
    setCounts((prev) => ({ ...prev, [denom]: Math.max(0, value) }));
  };

  const totalNotes = denominations.reduce((sum, d) => sum + (counts[d] || 0), 0);
  const actualCash = denominations.reduce((sum, d) => sum + d * (counts[d] || 0), 0);

  // Physical cash that should be in the drawer
  const expectedCash = openingCash + totalSales - upiCardSales - creditSales - expenses;
  const variance = actualCash - expectedCash;

  const savedTallies =
    useLiveQuery(() => db.cashTallies.orderBy('createdAt').reverse().toArray()) ?? [];

  const filteredTallies = searchDate
    ? savedTallies.filter((rec) => rec.date === searchDate)
    : savedTallies.slice(0, 5);

  const saveTally = async () => {
    await db.cashTallies.add({
      date,
      counts,
      openingCash,
      totalSales,
      creditSales,
      upiCardSales,
      expenses,
      expectedCash,
      actualCash,
      variance,
      createdAt: Date.now(),
    } as CashTallyRecord);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const loadTally = (rec: CashTallyRecord) => {
    setDate(rec.date);
    setCounts(rec.counts);
    setOpeningCash(rec.openingCash);
    setTotalSales(rec.totalSales);
    setCreditSales((rec as CashTallyRecord & { creditSales?: number }).creditSales ?? 0);
    setUpiCardSales(rec.upiCardSales);
    setExpenses(rec.expenses);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetAll = () => {
    setCounts({});
    setOpeningCash(0);
    setTotalSales(0);
    setCreditSales(0);
    setUpiCardSales(0);
    setExpenses(0);
  };

  const copySummary = async () => {
    const lines = [
      `*${profile.name || 'My Store'} — Cash Tally (${date})*`,
      `Opening Cash: ${profile.currency}${openingCash.toFixed(2)}`,
      `Total Sales (+): ${profile.currency}${totalSales.toFixed(2)}`,
      `Credit Sales (-): ${profile.currency}${creditSales.toFixed(2)}`,
      `UPI / Card (-): ${profile.currency}${upiCardSales.toFixed(2)}`,
      `Expenses (-): ${profile.currency}${expenses.toFixed(2)}`,
      `---`,
      `Expected Cash: ${profile.currency}${expectedCash.toFixed(2)}`,
      `Actual Cash: ${profile.currency}${actualCash.toFixed(2)} (${totalNotes} notes/coins)`,
      `Variance: ${
        variance === 0
          ? 'Matched'
          : `${variance > 0 ? '+' : ''}${profile.currency}${variance.toFixed(2)}`
      }`,
      '',
      'Denominations:',
      ...denominations
        .filter((d) => (counts[d] || 0) > 0)
        .map(
          (d) =>
            `${profile.currency}${d} x ${counts[d]} = ${profile.currency}${(d * counts[d]).toFixed(2)}`
        ),
    ];
    await navigator.clipboard.writeText(lines.join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const pdfCurrency = profile.currency === '₹' ? 'Rs. ' : profile.currency;

  const downloadPDF = () => {
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text(`${profile.name || 'My Store'} - Daily Cash Tally`, 14, 18);

    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Date: ${date}`, 14, 25);

    autoTable(doc, {
      startY: 32,
      head: [['Denomination', 'Count', 'Subtotal']],
      body: denominations
        .filter((d) => (counts[d] || 0) > 0)
        .map((d) => [
          `${pdfCurrency}${d}`,
          counts[d],
          `${pdfCurrency}${(d * counts[d]).toFixed(2)}`,
        ]),
      headStyles: { fillColor: [79, 70, 229] },
      columnStyles: {
        1: { halign: 'right' },
        2: { halign: 'right' },
      },
    });

    const finalY =
      ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 60) + 10;

    doc.setFontSize(11);
    doc.text(`Opening Cash: ${pdfCurrency}${openingCash.toFixed(2)}`, 14, finalY);
    doc.text(`Total Sales (+): ${pdfCurrency}${totalSales.toFixed(2)}`, 14, finalY + 6);
    doc.text(`Credit Sales (-): ${pdfCurrency}${creditSales.toFixed(2)}`, 14, finalY + 12);
    doc.text(`UPI / Card Received (-): ${pdfCurrency}${upiCardSales.toFixed(2)}`, 14, finalY + 18);
    doc.text(`Cash Expenses (-): ${pdfCurrency}${expenses.toFixed(2)}`, 14, finalY + 24);

    doc.setFont('helvetica', 'bold');
    doc.text(`Expected Drawer Cash: ${pdfCurrency}${expectedCash.toFixed(2)}`, 14, finalY + 32);
    doc.text(`Actual Counted Cash: ${pdfCurrency}${actualCash.toFixed(2)}`, 14, finalY + 38);
    doc.text(
      `Variance: ${
        variance === 0
          ? 'Matched'
          : `${variance > 0 ? '+' : ''}${pdfCurrency}${variance.toFixed(2)}`
      }`,
      14,
      finalY + 44
    );

    doc.save(`cash-tally-${date}.pdf`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Banknote className="w-6 h-6 text-indigo-600" />
            Daily Cash Counter & Tally
          </h1>
          <p className="text-sm text-slate-500">
            Count drawer denominations and reconcile cash + UPI/Card closing balance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={resetAll}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
          <button
            type="button"
            onClick={saveTally}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition"
          >
            {savedNotice ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
            {savedNotice ? 'Saved!' : 'Save Closing'}
          </button>
          <button
            type="button"
            onClick={copySummary}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied!' : 'Copy Text'}
          </button>
          <button
            type="button"
            onClick={downloadPDF}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm transition"
          >
            <Download className="w-3.5 h-3.5" /> PDF
          </button>
        </div>
      </div>

    

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Denomination Counter */}
        <div className="lg:col-span-7 bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-700">Cash Denominations</h2>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="px-2.5 py-1 border border-slate-300 rounded-lg text-xs"
            />
          </div>

          <div className="space-y-2">
            {denominations.map((denom) => {
              const count = counts[denom] || 0;
              return (
                <div
                  key={denom}
                  className="grid grid-cols-12 items-center gap-2 py-1.5 border-b border-slate-100 last:border-0"
                >
                  <div className="col-span-4 font-semibold text-sm text-slate-800">
                    {profile.currency}
                    {denom}
                  </div>
                  <div className="col-span-4 flex items-center gap-2">
                    <span className="text-xs text-slate-400">×</span>
                    <input
                      type="number"
                      min={0}
                      placeholder="0"
                      value={count || ''}
                      onChange={(e) => updateCount(denom, Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm text-right"
                    />
                  </div>
                  <div className="col-span-4 text-right font-medium text-sm text-slate-700">
                    {profile.currency}
                    {(denom * count).toFixed(2)}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-between items-center pt-3 border-t border-slate-200">
            <span className="text-xs text-slate-500">Total Pieces: {totalNotes}</span>
            <span className="text-lg font-bold text-indigo-600">
              {profile.currency}
              {actualCash.toFixed(2)}
            </span>
          </div>
        </div>

        {/* Reconciliation Panel */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <h2 className="text-sm font-semibold text-slate-700">Closing Reconciliation</h2>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Opening Cash ({profile.currency.trim()})
              </label>
              <input
                type="number"
                min={0}
                value={openingCash || ''}
                onChange={(e) => setOpeningCash(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Total Sales (Cash + UPI/Card) (+)
              </label>
              <input
                type="number"
                min={0}
                value={totalSales || ''}
                onChange={(e) => setTotalSales(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Credit Sales (-)
              </label>
              <input
                type="number"
                min={0}
                value={creditSales || ''}
                onChange={(e) => setCreditSales(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                UPI / Card Received (-)
              </label>
              <input
                type="number"
                min={0}
                value={upiCardSales || ''}
                onChange={(e) => setUpiCardSales(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Cash Expenses / Payouts (-)
              </label>
              <input
                type="number"
                min={0}
                value={expenses || ''}
                onChange={(e) => setExpenses(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3">
            <div className="flex justify-between text-sm">
              <span className="text-slate-600">Expected Drawer Cash</span>
              <span className="font-semibold">
                {profile.currency}
                {expectedCash.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-slate-600">Actual Counted Cash</span>
              <span className="font-semibold text-indigo-600">
                {profile.currency}
                {actualCash.toFixed(2)}
              </span>
            </div>
            <div
              className={`p-3 rounded-lg flex justify-between items-center font-bold text-sm ${
                variance === 0
                  ? 'bg-emerald-50 text-emerald-700'
                  : variance > 0
                  ? 'bg-amber-50 text-amber-700'
                  : 'bg-red-50 text-red-700'
              }`}
            >
              <span>
                {variance === 0 ? 'Cash Matched' : variance > 0 ? 'Excess Cash' : 'Shortage'}
              </span>
              <span>
                {variance > 0 ? '+' : ''}
                {profile.currency}
                {variance.toFixed(2)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Saved Closings History Card */}
      {savedTallies.length > 0 && (
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3">
          {/* Header + Date Search (Always visible) */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
              <History className="w-4 h-4 text-indigo-600" />
              {searchDate
                ? `Closings on ${searchDate} (${filteredTallies.length})`
                : `Latest Daily Closings (${filteredTallies.length} of ${savedTallies.length})`}
            </h2>

            <div className="flex items-center gap-2">
              <input
                type="date"
                value={searchDate}
                onChange={(e) => setSearchDate(e.target.value)}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
              />
              {searchDate && (
                <button
                  type="button"
                  onClick={() => setSearchDate('')}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Results List */}
          {filteredTallies.length === 0 ? (
            <p className="text-xs text-slate-400 py-4 text-center">
              No closing found for {searchDate}. Try another date or click Clear.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredTallies.map((rec) => (
                <div
                  key={rec.id}
                  className="py-2.5 flex items-center justify-between gap-3 text-sm"
                >
                  <div>
                    <div className="font-semibold text-slate-800">{rec.date}</div>
                    <div className="text-xs text-slate-500">
                      Sales: {profile.currency}
                      {rec.totalSales.toFixed(2)} • UPI: {profile.currency}
                      {rec.upiCardSales.toFixed(2)} • Cash: {profile.currency}
                      {rec.actualCash.toFixed(2)} (
                      {rec.variance === 0 ? 'Matched' : `Var: ${rec.variance.toFixed(2)}`})
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => loadTally(rec)}
                      className="px-3 py-1 text-xs font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-md"
                    >
                      Load
                    </button>
                    <button
                      type="button"
                      onClick={() => rec.id && db.cashTallies.delete(rec.id)}
                      className="p-1.5 text-slate-400 hover:text-red-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}