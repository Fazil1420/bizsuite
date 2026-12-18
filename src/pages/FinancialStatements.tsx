import { useState, useMemo, useEffect } from 'react';
import { Scale, Download, FileSpreadsheet, CheckCircle2, AlertCircle } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { useShopProfile } from '../hooks/useShopProfile';
import { drawPdfHeader, drawPdfFooter, PDF_TABLE_STYLES } from '../utils/pdfTheme';

type StatementTab = 'tb' | 'pl' | 'bs';

const CAPITAL_KEY = 'bizsuite_opening_capital_v1';

export default function FinancialStatements() {
  const { profile } = useShopProfile();
  const pdfCurrency = profile.currency === '₹' ? 'Rs. ' : profile.currency;

  const [activeTab, setActiveTab] = useState<StatementTab>('tb');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [openingCapital, setOpeningCapital] = useState<number>(() => {
    const saved = localStorage.getItem(CAPITAL_KEY);
    return saved ? Number(saved) || 0 : 0;
  });

  useEffect(() => {
    localStorage.setItem(CAPITAL_KEY, String(openingCapital));
  }, [openingCapital]);

  const invoices = useLiveQuery(() => db.invoices.toArray()) ?? [];
  const receipts = useLiveQuery(() => db.receipts.toArray()) ?? [];
  const purchases = useLiveQuery(() => db.purchases.toArray()) ?? [];
  const supplierPayments = useLiveQuery(() => db.supplierPayments.toArray()) ?? [];
  const expenses = useLiveQuery(() => db.expenses.toArray()) ?? [];
  const products = useLiveQuery(() => db.products.toArray()) ?? [];
  const fixedAssets = useLiveQuery(() => db.fixedAssets.toArray()) ?? [];
  const wastages = useLiveQuery(() => db.wastages.toArray()) ?? [];

  const inRange = (dateStr: string) => {
    if (fromDate && dateStr < fromDate) return false;
    if (toDate && dateStr > toDate) return false;
    return true;
  };

  const accounts = useMemo(() => {
    // 1. Sales (Invoices only)
    const periodInvoices = invoices.filter((i) => i.docType === 'INVOICE' && inRange(i.date));
    let salesTaxable = 0;
    let outputGst = 0;
    let discountAllowed = 0;
    let paidSales = 0;
    let creditSales = 0;

    for (const inv of periodInvoices) {
      const tax = (inv.cgstTotal ?? 0) + (inv.sgstTotal ?? 0) + (inv.igstTotal ?? 0);
      const taxable = inv.taxableTotal ?? inv.grandTotal + (inv.discount ?? 0);
      const effectiveDiscount = taxable + tax - inv.grandTotal;

      salesTaxable += taxable;
      outputGst += tax;
      discountAllowed += effectiveDiscount;

      if (inv.paymentStatus === 'CREDIT') {
        creditSales += inv.grandTotal;
      } else {
        paidSales += inv.grandTotal;
      }
    }

    // 2. Customer Receipts
    const totalReceipts = receipts
      .filter((r) => inRange(r.date))
      .reduce((s, r) => s + r.amount, 0);

    // 3. Purchases
    const periodPurchases = purchases.filter((p) => inRange(p.date));
    let purchasesTaxable = 0;
    let purchaseInputGst = 0;
    let paidPurchases = 0;
    let creditPurchases = 0;

    for (const p of periodPurchases) {
      const tax = (p.cgstTotal ?? 0) + (p.sgstTotal ?? 0) + (p.igstTotal ?? 0);
      const taxable = p.taxableTotal ?? p.grandTotal;

      purchasesTaxable += taxable;
      purchaseInputGst += tax;

      if (p.paymentStatus === 'CREDIT') {
        creditPurchases += p.grandTotal;
      } else {
        paidPurchases += p.grandTotal;
      }
    }

    // 4. Supplier Payments
    const totalSupplierPayments = supplierPayments
      .filter((sp) => inRange(sp.date))
      .reduce((s, sp) => s + sp.amount, 0);

    // 5. Expenses (Taxable + Non-Taxable)
    const periodExpenses = expenses.filter((e) => inRange(e.date));
    let expensesTaxable = 0;
    let expenseInputGst = 0;
    let expensesGrandTotal = 0;
    const expensesByCategory = new Map<string, number>();

    for (const e of periodExpenses) {
      expensesTaxable += e.taxableAmount;
      expenseInputGst += e.cgst + e.sgst + e.igst;
      expensesGrandTotal += e.grandTotal;
      expensesByCategory.set(
        e.category,
        (expensesByCategory.get(e.category) ?? 0) + e.taxableAmount
      );
    }
    const tdsPayable = periodExpenses.reduce((s, e) => s + (e.tdsAmount ?? 0), 0);
    const totalAssetCost = fixedAssets.reduce((s, a) => s + a.cost, 0);
    const assetInputGst = fixedAssets.reduce(
      (s, a) => s + (a.cgst ?? 0) + (a.sgst ?? 0) + (a.igst ?? 0),
      0
    );
    const totalAssetCashPaid = fixedAssets.reduce(
      (s, a) => s + (a.grandTotal ?? a.cost),
      0
    );
    const totalDepreciation = fixedAssets.reduce((s, a) => s + a.accumulatedDep, 0);
    const netFixedAssets = Math.max(0, totalAssetCost - totalDepreciation);
    const totalWastage = wastages
      .filter((w) => inRange(w.date))
      .reduce((s, w) => s + w.totalLoss, 0);

    // 6. Derived Ledger Balances
    const inputGst = purchaseInputGst + expenseInputGst + assetInputGst;
    const netDebtors = creditSales - totalReceipts; // >0 Asset, <0 Customer Advance
    const netCreditors = creditPurchases - totalSupplierPayments; // >0 Liability, <0 Supplier Advance
    const netPurchasesTaxable = purchasesTaxable - totalWastage;
    const cashBankBalance =
      openingCapital +
      paidSales +
      totalReceipts -
      paidPurchases -
      totalSupplierPayments -
      (expensesGrandTotal - tdsPayable) -
      totalAssetCashPaid;

    // 7. Closing Stock (Current Inventory at Cost)
    const closingStock = products.reduce((s, p) => s + p.stockQty * p.costPrice, 0);

    // 8. Trial Balance Rows
    const tbRows: { account: string; debit: number; credit: number }[] = [];
    const pushTB = (account: string, debit: number, credit: number) => {
      if (Math.abs(debit) > 0.001 || Math.abs(credit) > 0.001) {
        tbRows.push({ account, debit, credit });
      }
    };

    pushTB("Owner's Capital (Opening)", 0, openingCapital);
    if (cashBankBalance >= 0) {
      pushTB('Cash & Bank Balance', cashBankBalance, 0);
    } else {
      pushTB('Bank Overdraft / Cash Deficit', 0, Math.abs(cashBankBalance));
    }

    if (netDebtors >= 0) {
      pushTB('Sundry Debtors (Receivable)', netDebtors, 0);
    } else {
      pushTB('Customer Advances', 0, Math.abs(netDebtors));
    }

    if (netCreditors >= 0) {
      pushTB('Sundry Creditors (Payable)', 0, netCreditors);
    } else {
      pushTB('Supplier Advances', Math.abs(netCreditors), 0);
    }

    pushTB('Sales Account (Taxable)', 0, salesTaxable);
    pushTB('Purchases Account (Taxable)', netPurchasesTaxable, 0);
    pushTB('Discount Allowed', discountAllowed, 0);

    for (const [cat, amt] of expensesByCategory.entries()) {
      pushTB(`Expense — ${cat}`, amt, 0);
    }

    pushTB('Output GST / IGST', 0, outputGst);
    pushTB('Input GST / IGST (ITC)', inputGst, 0);
    pushTB('Fixed Assets (At Cost)', totalAssetCost, 0);
    pushTB('Accumulated Depreciation', 0, totalDepreciation);
    pushTB('Depreciation Expense', totalDepreciation, 0);
    pushTB('Wastage & Damage Loss', totalWastage, 0);
    pushTB('TDS Payable', 0, tdsPayable);

    const tbDebitTotal = tbRows.reduce((s, r) => s + r.debit, 0);
    const tbCreditTotal = tbRows.reduce((s, r) => s + r.credit, 0);

    // 9. Trading & Profit & Loss
    const grossProfit = salesTaxable + closingStock - netPurchasesTaxable;
    const totalIndirectExpenses = expensesTaxable + discountAllowed + totalDepreciation + totalWastage;
    const netProfit = grossProfit - totalIndirectExpenses;

    // 10. Balance Sheet Rows
    const liabilities: { label: string; amount: number }[] = [];
    const assets: { label: string; amount: number }[] = [];

    const closingCapital = openingCapital + netProfit;
    if (closingCapital >= 0) {
      liabilities.push({
        label: `Capital (${openingCapital.toFixed(2)} ${netProfit >= 0 ? '+' : '-'} Net ${
          netProfit >= 0 ? 'Profit' : 'Loss'
        })`,
        amount: closingCapital,
      });
    } else {
      assets.push({
        label: 'Accumulated Loss / Capital Deficit',
        amount: Math.abs(closingCapital),
      });
    }

    if (netFixedAssets > 0.001) {
      assets.push({ label: 'Fixed Assets (Net of Depreciation)', amount: netFixedAssets });
    }
    if (tdsPayable > 0.001) {
      liabilities.push({ label: 'TDS Payable', amount: tdsPayable });
    }

    if (netCreditors > 0.001) {
      liabilities.push({ label: 'Sundry Creditors (Suppliers)', amount: netCreditors });
    } else if (netCreditors < -0.001) {
      assets.push({ label: 'Advance to Suppliers', amount: Math.abs(netCreditors) });
    }

    if (netDebtors > 0.001) {
      assets.push({ label: 'Sundry Debtors (Customers)', amount: netDebtors });
    } else if (netDebtors < -0.001) {
      liabilities.push({ label: 'Advance from Customers', amount: Math.abs(netDebtors) });
    }

    const netGst = outputGst - inputGst;
    if (netGst > 0.001) {
      liabilities.push({ label: 'Net GST Payable', amount: netGst });
    } else if (netGst < -0.001) {
      assets.push({ label: 'Input GST Credit (ITC Receivable)', amount: Math.abs(netGst) });
    }

    if (cashBankBalance >= 0) {
      if (cashBankBalance > 0.001) {
        assets.push({ label: 'Cash & Bank Balance', amount: cashBankBalance });
      }
    } else {
      liabilities.push({ label: 'Bank Overdraft / Cash Deficit', amount: Math.abs(cashBankBalance) });
    }

    if (closingStock > 0.001) {
      assets.push({ label: 'Closing Stock (Current Inventory)', amount: closingStock });
    }

    const totalLiabilities = liabilities.reduce((s, r) => s + r.amount, 0);
    const totalAssets = assets.reduce((s, r) => s + r.amount, 0);

    return {
      tbRows,
      tbDebitTotal,
      tbCreditTotal,
      salesTaxable,
      purchasesTaxable,
      closingStock,
      grossProfit,
      expensesByCategory: Array.from(expensesByCategory.entries()),
      discountAllowed,
      totalIndirectExpenses,
      netProfit,
      liabilities,
      assets,
      totalLiabilities,
      totalAssets,
    };
  }, [invoices, receipts, purchases, supplierPayments, expenses, products, openingCapital, fromDate, toDate]);

  const tbBalanced = Math.abs(accounts.tbDebitTotal - accounts.tbCreditTotal) < 0.01;
  const bsBalanced = Math.abs(accounts.totalLiabilities - accounts.totalAssets) < 0.01;

  // --- EXCEL EXPORT (ALL 3 STATEMENTS IN ONE WORKBOOK) ---
  const exportAllExcel = () => {
    const wb = XLSX.utils.book_new();
    const today = new Date().toISOString().split('T')[0];

    // Sheet 1: Trial Balance
    const tbData = [
      ...accounts.tbRows.map((r) => ({
        'Account / Ledger': r.account,
        Debit: Number(r.debit.toFixed(2)),
        Credit: Number(r.credit.toFixed(2)),
      })),
      {
        'Account / Ledger': 'TOTAL',
        Debit: Number(accounts.tbDebitTotal.toFixed(2)),
        Credit: Number(accounts.tbCreditTotal.toFixed(2)),
      },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(tbData), 'Trial Balance');

    // Sheet 2: Profit & Loss
    const plData = [
      { Particulars: 'TRADING ACCOUNT', Amount: '' },
      { Particulars: 'Sales (Taxable)', Amount: Number(accounts.salesTaxable.toFixed(2)) },
      { Particulars: 'Add: Closing Stock', Amount: Number(accounts.closingStock.toFixed(2)) },
      { Particulars: 'Less: Purchases (Taxable)', Amount: Number((-accounts.purchasesTaxable).toFixed(2)) },
      {
        Particulars: accounts.grossProfit >= 0 ? 'GROSS PROFIT' : 'GROSS LOSS',
        Amount: Number(accounts.grossProfit.toFixed(2)),
      },
      { Particulars: '', Amount: '' },
      { Particulars: 'INDIRECT EXPENSES', Amount: '' },
      ...accounts.expensesByCategory.map(([cat, amt]) => ({
        Particulars: cat,
        Amount: Number(amt.toFixed(2)),
      })),
      ...(accounts.discountAllowed > 0
        ? [{ Particulars: 'Discount Allowed', Amount: Number(accounts.discountAllowed.toFixed(2)) }]
        : []),
      {
        Particulars: accounts.netProfit >= 0 ? 'NET PROFIT' : 'NET LOSS',
        Amount: Number(accounts.netProfit.toFixed(2)),
      },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(plData), 'Profit & Loss');

    // Sheet 3: Balance Sheet
    const maxLen = Math.max(accounts.liabilities.length, accounts.assets.length);
    const bsData = [];
    for (let i = 0; i < maxLen; i++) {
      const l = accounts.liabilities[i];
      const a = accounts.assets[i];
      bsData.push({
        'Liabilities & Capital': l ? l.label : '',
        'Liability Amount': l ? Number(l.amount.toFixed(2)) : '',
        Assets: a ? a.label : '',
        'Asset Amount': a ? Number(a.amount.toFixed(2)) : '',
      });
    }
    bsData.push({
      'Liabilities & Capital': 'TOTAL',
      'Liability Amount': Number(accounts.totalLiabilities.toFixed(2)),
      Assets: 'TOTAL',
      'Asset Amount': Number(accounts.totalAssets.toFixed(2)),
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(bsData), 'Balance Sheet');

    XLSX.writeFile(wb, `financial-statements-${today}.xlsx`);
  };

  // --- PDF EXPORT FOR ACTIVE TAB ---
  const exportCurrentPDF = () => {
    const doc = new jsPDF();
    const titles: Record<StatementTab, string> = {
      tb: 'TRIAL BALANCE',
      pl: 'PROFIT & LOSS',
      bs: 'BALANCE SHEET',
    };
    const period =
      fromDate || toDate ? `${fromDate || 'Start'} to ${toDate || 'Today'}` : 'All Dates';

    drawPdfHeader(doc, profile, titles[activeTab], [`Period: ${period}`]);

    if (activeTab === 'tb') {
      autoTable(doc, {
        ...PDF_TABLE_STYLES,
        startY: 42,
        head: [['Account / Ledger', 'Debit', 'Credit']],
        body: [
          ...accounts.tbRows.map((r) => [
            r.account,
            r.debit > 0 ? `${pdfCurrency}${r.debit.toFixed(2)}` : '-',
            r.credit > 0 ? `${pdfCurrency}${r.credit.toFixed(2)}` : '-',
          ]),
          [
            'TOTAL',
            `${pdfCurrency}${accounts.tbDebitTotal.toFixed(2)}`,
            `${pdfCurrency}${accounts.tbCreditTotal.toFixed(2)}`,
          ],
        ],
        columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' } },
      });
    } else if (activeTab === 'pl') {
      autoTable(doc, {
        ...PDF_TABLE_STYLES,
        startY: 42,
        head: [['Particulars', 'Amount']],
        body: [
          ['Sales (Taxable)', `${pdfCurrency}${accounts.salesTaxable.toFixed(2)}`],
          ['Add: Closing Stock', `${pdfCurrency}${accounts.closingStock.toFixed(2)}`],
          ['Less: Purchases (Taxable)', `-${pdfCurrency}${accounts.purchasesTaxable.toFixed(2)}`],
          [
            accounts.grossProfit >= 0 ? 'Gross Profit' : 'Gross Loss',
            `${pdfCurrency}${accounts.grossProfit.toFixed(2)}`,
          ],
          ...accounts.expensesByCategory.map(([cat, amt]) => [
            `Less: ${cat}`,
            `-${pdfCurrency}${amt.toFixed(2)}`,
          ]),
          ...(accounts.discountAllowed > 0
            ? [['Less: Discount Allowed', `-${pdfCurrency}${accounts.discountAllowed.toFixed(2)}`]]
            : []),
          [
            accounts.netProfit >= 0 ? 'NET PROFIT' : 'NET LOSS',
            `${pdfCurrency}${accounts.netProfit.toFixed(2)}`,
          ],
        ],
        columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
      });
    } else {
      const maxLen = Math.max(accounts.liabilities.length, accounts.assets.length);
      const body = [];
      for (let i = 0; i < maxLen; i++) {
        const l = accounts.liabilities[i];
        const a = accounts.assets[i];
        body.push([
          l ? l.label : '',
          l ? `${pdfCurrency}${l.amount.toFixed(2)}` : '',
          a ? a.label : '',
          a ? `${pdfCurrency}${a.amount.toFixed(2)}` : '',
        ]);
      }
      body.push([
        'TOTAL',
        `${pdfCurrency}${accounts.totalLiabilities.toFixed(2)}`,
        'TOTAL',
        `${pdfCurrency}${accounts.totalAssets.toFixed(2)}`,
      ]);

      autoTable(doc, {
        ...PDF_TABLE_STYLES,
        startY: 42,
        head: [['Liabilities & Capital', 'Amount', 'Assets', 'Amount']],
        body,
        columnStyles: { 1: { halign: 'right' }, 3: { halign: 'right' } },
      });
    }

    drawPdfFooter(doc, profile, true);
    doc.save(`${activeTab}-statement-${new Date().toISOString().split('T')[0]}.pdf`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Scale className="w-6 h-6 text-indigo-600" />
            Final Accounts
          </h1>
          <p className="text-sm text-slate-500">
            Live Trial Balance, Trading &amp; Profit &amp; Loss, and Balance Sheet.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportAllExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-sm"
          >
            <FileSpreadsheet className="w-4 h-4" /> Excel (All 3 Sheets)
          </button>
          <button
            type="button"
            onClick={exportCurrentPDF}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm"
          >
            <Download className="w-4 h-4" /> Export PDF
          </button>
        </div>
      </div>

      {/* Opening Capital + Date Filters */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold text-slate-600">
            Opening Capital ({profile.currency.trim()}):
          </span>
          <input
            type="number"
            min={0}
            value={openingCapital || ''}
            onChange={(e) => setOpeningCapital(Number(e.target.value))}
            placeholder="0"
            className="w-32 px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold"
          />
        </div>

        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          <span>From:</span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-800"
          />
        </div>
        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          <span>To:</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-800"
          />
        </div>

        {(fromDate || toDate) && (
          <button
            type="button"
            onClick={() => {
              setFromDate('');
              setToDate('');
            }}
            className="px-2.5 py-1.5 text-xs bg-slate-100 hover:bg-slate-200 rounded-lg"
          >
            All Dates
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-3 gap-2 bg-slate-200/70 p-1.5 rounded-xl">
        {[
          { id: 'tb', label: 'Trial Balance' },
          { id: 'pl', label: 'Profit & Loss' },
          { id: 'bs', label: 'Balance Sheet' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id as StatementTab)}
            className={`py-2 px-3 text-xs font-semibold rounded-lg transition ${
              activeTab === t.id ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-600'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: TRIAL BALANCE */}
      {activeTab === 'tb' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700">Trial Balance</span>
            <span
              className={`inline-flex items-center gap-1 text-xs font-semibold ${
                tbBalanced ? 'text-emerald-600' : 'text-red-600'
              }`}
            >
              {tbBalanced ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
              {tbBalanced ? 'Tallied' : 'Mismatch'}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3">Account / Ledger</th>
                  <th className="px-4 py-3 text-right">Debit ({profile.currency.trim()})</th>
                  <th className="px-4 py-3 text-right">Credit ({profile.currency.trim()})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {accounts.tbRows.map((r) => (
                  <tr key={r.account} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-medium text-slate-800">{r.account}</td>
                    <td className="px-4 py-2.5 text-right text-slate-700">
                      {r.debit > 0 ? `${profile.currency}${r.debit.toFixed(2)}` : '-'}
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-700">
                      {r.credit > 0 ? `${profile.currency}${r.credit.toFixed(2)}` : '-'}
                    </td>
                  </tr>
                ))}
                <tr className="bg-indigo-50/70 font-bold text-slate-900">
                  <td className="px-4 py-3">TOTAL</td>
                  <td className="px-4 py-3 text-right">
                    {profile.currency}{accounts.tbDebitTotal.toFixed(2)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {profile.currency}{accounts.tbCreditTotal.toFixed(2)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: PROFIT & LOSS */}
      {activeTab === 'pl' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white p-4 rounded-xl border border-slate-200">
              <div className="text-xs text-slate-500">Gross Profit / Loss</div>
              <div
                className={`text-xl font-bold ${
                  accounts.grossProfit >= 0 ? 'text-emerald-600' : 'text-red-600'
                }`}
              >
                {profile.currency}{accounts.grossProfit.toFixed(2)}
              </div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200">
              <div className="text-xs text-slate-500">Total Indirect Expenses</div>
              <div className="text-xl font-bold text-rose-600">
                {profile.currency}{accounts.totalIndirectExpenses.toFixed(2)}
              </div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200">
              <div className="text-xs text-slate-500">
                {accounts.netProfit >= 0 ? 'Net Profit' : 'Net Loss'}
              </div>
              <div
                className={`text-xl font-bold ${
                  accounts.netProfit >= 0 ? 'text-indigo-600' : 'text-red-600'
                }`}
              >
                {profile.currency}{accounts.netProfit.toFixed(2)}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3">Particulars</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="px-4 py-2.5 font-medium">Sales (Taxable Value)</td>
                  <td className="px-4 py-2.5 text-right text-emerald-700 font-semibold">
                    {profile.currency}{accounts.salesTaxable.toFixed(2)}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-medium">Add: Closing Stock (at Cost)</td>
                  <td className="px-4 py-2.5 text-right text-emerald-700">
                    {profile.currency}{accounts.closingStock.toFixed(2)}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-medium">Less: Purchases (Taxable Value)</td>
                  <td className="px-4 py-2.5 text-right text-rose-600">
                    -{profile.currency}{accounts.purchasesTaxable.toFixed(2)}
                  </td>
                </tr>
                <tr className="bg-slate-50 font-bold">
                  <td className="px-4 py-2.5">
                    {accounts.grossProfit >= 0 ? 'Gross Profit' : 'Gross Loss'}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    {profile.currency}{accounts.grossProfit.toFixed(2)}
                  </td>
                </tr>
                {accounts.expensesByCategory.map(([cat, amt]) => (
                  <tr key={cat}>
                    <td className="px-4 py-2 text-slate-600">Less: {cat}</td>
                    <td className="px-4 py-2 text-right text-rose-600">
                      -{profile.currency}{amt.toFixed(2)}
                    </td>
                  </tr>
                ))}
                {accounts.discountAllowed > 0 && (
                  <tr>
                    <td className="px-4 py-2 text-slate-600">Less: Discount Allowed</td>
                    <td className="px-4 py-2 text-right text-rose-600">
                      -{profile.currency}{accounts.discountAllowed.toFixed(2)}
                    </td>
                  </tr>
                )}
                <tr className="bg-indigo-50/70 font-bold text-base">
                  <td className="px-4 py-3">
                    {accounts.netProfit >= 0 ? 'NET PROFIT' : 'NET LOSS'}
                  </td>
                  <td
                    className={`px-4 py-3 text-right ${
                      accounts.netProfit >= 0 ? 'text-indigo-700' : 'text-red-600'
                    }`}
                  >
                    {profile.currency}{accounts.netProfit.toFixed(2)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: BALANCE SHEET */}
      {activeTab === 'bs' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <span
              className={`inline-flex items-center gap-1 text-xs font-semibold px-3 py-1 rounded-full ${
                bsBalanced ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
              }`}
            >
              {bsBalanced ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
              {bsBalanced ? 'Balance Sheet Tallied' : 'Mismatch'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Liabilities & Capital */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden flex flex-col justify-between">
              <div>
                <div className="px-4 py-3 bg-slate-50 border-b text-xs font-bold text-slate-700">
                  Liabilities &amp; Capital
                </div>
                <div className="divide-y divide-slate-100">
                  {accounts.liabilities.map((item) => (
                    <div key={item.label} className="px-4 py-2.5 flex justify-between text-sm">
                      <span className="text-slate-700">{item.label}</span>
                      <span className="font-semibold text-slate-900">
                        {profile.currency}{item.amount.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="px-4 py-3 bg-indigo-50/70 border-t flex justify-between font-bold text-sm">
                <span>Total Liabilities &amp; Capital</span>
                <span>{profile.currency}{accounts.totalLiabilities.toFixed(2)}</span>
              </div>
            </div>

            {/* Assets */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden flex flex-col justify-between">
              <div>
                <div className="px-4 py-3 bg-slate-50 border-b text-xs font-bold text-slate-700">
                  Assets
                </div>
                <div className="divide-y divide-slate-100">
                  {accounts.assets.map((item) => (
                    <div key={item.label} className="px-4 py-2.5 flex justify-between text-sm">
                      <span className="text-slate-700">{item.label}</span>
                      <span className="font-semibold text-slate-900">
                        {profile.currency}{item.amount.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="px-4 py-3 bg-indigo-50/70 border-t flex justify-between font-bold text-sm">
                <span>Total Assets</span>
                <span>{profile.currency}{accounts.totalAssets.toFixed(2)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}