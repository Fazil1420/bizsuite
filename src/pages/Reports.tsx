import { useState, useMemo } from 'react';
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  Search,
  ShoppingCart,
  Package,
  Users,
  Truck,
  CreditCard,
  Trash2,
  ReceiptText,
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type TaxType } from '../db/db';
import { useShopProfile } from '../hooks/useShopProfile';
import { drawPdfHeader } from '../utils/pdfTheme';

type ReportTab = 'sales' | 'purchase' | 'stock' | 'customer' | 'supplier';

export default function Reports() {
  const { profile } = useShopProfile();
  const pdfCurrency = profile.currency === '₹' ? 'Rs. ' : profile.currency;

  const [activeTab, setActiveTab] = useState<ReportTab>('sales');
  const [searchName, setSearchName] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PAID' | 'CREDIT'>('ALL');
  const [taxFilter, setTaxFilter] = useState<'ALL' | TaxType>('ALL');

  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(null);
  const [selectedSupplierId, setSelectedSupplierId] = useState<number | null>(null);

  const [payDate, setPayDate] = useState(new Date().toISOString().split('T')[0]);
  const [payAmount, setPayAmount] = useState<number>(0);
  const [payMode, setPayMode] = useState<'CASH' | 'UPI' | 'BANK'>('CASH');
  const [payNote, setPayNote] = useState('');

  const invoices = useLiveQuery(() => db.invoices.orderBy('date').reverse().toArray()) ?? [];
  const purchases = useLiveQuery(() => db.purchases.orderBy('date').reverse().toArray()) ?? [];
  const products = useLiveQuery(() => db.products.orderBy('name').toArray()) ?? [];
  const customers = useLiveQuery(() => db.customers.orderBy('name').toArray()) ?? [];
  const receipts = useLiveQuery(() => db.receipts.toArray()) ?? [];
  const suppliers = useLiveQuery(() => db.suppliers.orderBy('name').toArray()) ?? [];
  const supplierPayments = useLiveQuery(() => db.supplierPayments.toArray()) ?? [];

  const inDateRange = (dateStr: string) => {
    if (fromDate && dateStr < fromDate) return false;
    if (toDate && dateStr > toDate) return false;
    return true;
  };

  // --- 1. SALES REPORT (Invoices only) ---
  const filteredSales = useMemo(
    () =>
      invoices.filter((inv) => {
        if (inv.docType !== 'INVOICE') return false;
        if (!inDateRange(inv.date)) return false;
        if (statusFilter !== 'ALL' && (inv.paymentStatus ?? 'PAID') !== statusFilter) return false;
        if (taxFilter !== 'ALL' && (inv.taxType ?? 'GST') !== taxFilter) return false;
        if (
          searchName.trim() &&
          !inv.customerName.toLowerCase().includes(searchName.toLowerCase()) &&
          !inv.docNumber.toLowerCase().includes(searchName.toLowerCase())
        ) {
          return false;
        }
        return true;
      }),
    [invoices, fromDate, toDate, statusFilter, taxFilter, searchName]
  );

  // --- 2. PURCHASE REPORT ---
  const filteredPurchases = useMemo(
    () =>
      purchases.filter((p) => {
        if (!inDateRange(p.date)) return false;
        if (statusFilter !== 'ALL' && p.paymentStatus !== statusFilter) return false;
        if (taxFilter !== 'ALL' && (p.taxType ?? 'GST') !== taxFilter) return false;
        if (
          searchName.trim() &&
          !p.supplierName.toLowerCase().includes(searchName.toLowerCase()) &&
          !p.billNo.toLowerCase().includes(searchName.toLowerCase())
        ) {
          return false;
        }
        return true;
      }),
    [purchases, fromDate, toDate, statusFilter, taxFilter, searchName]
  );

  // --- 3. STOCK REPORT ---
  const filteredStock = useMemo(
    () =>
      products.filter((p) =>
        p.name.toLowerCase().includes(searchName.trim().toLowerCase())
      ),
    [products, searchName]
  );

  const totalStockValue = filteredStock.reduce((s, p) => s + p.stockQty * p.costPrice, 0);

  // --- 4. CUSTOMER LEDGER ---
  const filteredCustomers = customers.filter((c) =>
    c.name.toLowerCase().includes(searchName.trim().toLowerCase())
  );
  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId);

  const customerLedgerRows = useMemo(() => {
    if (!selectedCustomer?.id) return [];
    const raw: {
      key: string;
      date: string;
      refNo: string;
      taxType: string;
      particulars: string;
      debit: number;
      credit: number;
      createdAt: number;
    }[] = [];

    for (const inv of invoices) {
      if (
        inv.docType === 'INVOICE' &&
        inv.paymentStatus === 'CREDIT' &&
        inv.customerId === selectedCustomer.id &&
        inDateRange(inv.date)
      ) {
        raw.push({
          key: `inv-${inv.id}`,
          date: inv.date,
          refNo: inv.docNumber,
          taxType: inv.taxType ?? 'GST',
          particulars: `Credit Invoice (${inv.items.length} items)`,
          debit: inv.grandTotal,
          credit: 0,
          createdAt: inv.createdAt,
        });
      }
    }

    for (const r of receipts) {
      if (r.customerId === selectedCustomer.id && inDateRange(r.date)) {
        raw.push({
          key: `rcpt-${r.id}`,
          date: r.date,
          refNo: r.receiptNo,
          taxType: '-',
          particulars: `Receipt (${r.mode})${r.note ? ` — ${r.note}` : ''}`,
          debit: 0,
          credit: r.amount,
          createdAt: r.createdAt,
        });
      }
    }

    raw.sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);
    let running = 0;
    return raw.map((row) => {
      running += row.debit - row.credit;
      return { ...row, balance: running };
    });
  }, [selectedCustomer, invoices, receipts, fromDate, toDate]);

  // --- 5. SUPPLIER LEDGER ---
  const filteredSuppliers = suppliers.filter((s) =>
    s.name.toLowerCase().includes(searchName.trim().toLowerCase())
  );
  const selectedSupplier = suppliers.find((s) => s.id === selectedSupplierId);

  const supplierLedgerRows = useMemo(() => {
    if (!selectedSupplier?.id) return [];
    const raw: {
      key: string;
      id?: number;
      type: 'PURCHASE' | 'PAYMENT';
      date: string;
      refNo: string;
      taxType: string;
      particulars: string;
      credit: number;
      debit: number;
      createdAt: number;
    }[] = [];

    for (const p of purchases) {
      if (
        p.paymentStatus === 'CREDIT' &&
        p.supplierId === selectedSupplier.id &&
        inDateRange(p.date)
      ) {
        raw.push({
          key: `pur-${p.id}`,
          id: p.id,
          type: 'PURCHASE',
          date: p.date,
          refNo: p.billNo,
          taxType: p.taxType ?? 'GST',
          particulars: `Credit Purchase (${p.items.length} items)`,
          credit: p.grandTotal,
          debit: 0,
          createdAt: p.createdAt,
        });
      }
    }

    for (const pay of supplierPayments) {
      if (pay.supplierId === selectedSupplier.id && inDateRange(pay.date)) {
        raw.push({
          key: `pay-${pay.id}`,
          id: pay.id,
          type: 'PAYMENT',
          date: pay.date,
          refNo: pay.paymentNo,
          taxType: '-',
          particulars: `Payment (${pay.mode})${pay.note ? ` — ${pay.note}` : ''}`,
          credit: 0,
          debit: pay.amount,
          createdAt: pay.createdAt,
        });
      }
    }

    raw.sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);
    let running = 0;
    return raw.map((row) => {
      running += row.credit - row.debit;
      return { ...row, balance: running };
    });
  }, [selectedSupplier, purchases, supplierPayments, fromDate, toDate]);

  const handleSupplierPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupplier?.id || payAmount <= 0) return;

    await db.supplierPayments.add({
      supplierId: selectedSupplier.id,
      supplierName: selectedSupplier.name,
      paymentNo: `SPAY-${Math.floor(1000 + Math.random() * 9000)}`,
      date: payDate,
      amount: payAmount,
      mode: payMode,
      note: payNote.trim(),
      createdAt: Date.now(),
    });

    setPayAmount(0);
    setPayNote('');
  };

  // Helper: build Tax Type summary rows for Excel sheets
  const buildTaxSummary = (
    rows: { taxType?: TaxType; taxableTotal?: number; cgstTotal?: number; sgstTotal?: number; igstTotal?: number; grandTotal: number }[]
  ) => {
    const types: TaxType[] = ['GST', 'IGST', 'UNREGISTERED'];
    return types.map((t) => {
      const subset = rows.filter((r) => (r.taxType ?? 'GST') === t);
      return {
        'Tax Category': t,
        Bills: subset.length,
        Taxable: Number(subset.reduce((s, r) => s + (r.taxableTotal ?? r.grandTotal), 0).toFixed(2)),
        CGST: Number(subset.reduce((s, r) => s + (r.cgstTotal ?? 0), 0).toFixed(2)),
        SGST: Number(subset.reduce((s, r) => s + (r.sgstTotal ?? 0), 0).toFixed(2)),
        IGST: Number(subset.reduce((s, r) => s + (r.igstTotal ?? 0), 0).toFixed(2)),
        'Grand Total': Number(subset.reduce((s, r) => s + r.grandTotal, 0).toFixed(2)),
      };
    });
  };

  // --- EXCEL SHEET BUILDERS ---
  const makeSalesSheet = () => {
    const data = filteredSales.map((inv) => ({
      Date: inv.date,
      'Invoice No': inv.docNumber,
      Customer: inv.customerName,
      Mode: inv.paymentStatus ?? 'PAID',
      'Tax Type': inv.taxType ?? 'GST',
      Taxable: Number((inv.taxableTotal ?? inv.grandTotal).toFixed(2)),
      CGST: Number((inv.cgstTotal ?? 0).toFixed(2)),
      SGST: Number((inv.sgstTotal ?? 0).toFixed(2)),
      IGST: Number((inv.igstTotal ?? 0).toFixed(2)),
      'Grand Total': Number(inv.grandTotal.toFixed(2)),
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    XLSX.utils.sheet_add_json(ws, buildTaxSummary(filteredSales), {
      origin: `A${data.length + 3}`,
    });
    return ws;
  };

  const makePurchaseSheet = () => {
    const data = filteredPurchases.map((p) => ({
      Date: p.date,
      'Bill No': p.billNo,
      Supplier: p.supplierName,
      Mode: p.paymentStatus,
      'Tax Type': p.taxType ?? 'GST',
      Taxable: Number((p.taxableTotal ?? p.grandTotal).toFixed(2)),
      CGST: Number((p.cgstTotal ?? 0).toFixed(2)),
      SGST: Number((p.sgstTotal ?? 0).toFixed(2)),
      IGST: Number((p.igstTotal ?? 0).toFixed(2)),
      'Grand Total': Number(p.grandTotal.toFixed(2)),
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    XLSX.utils.sheet_add_json(ws, buildTaxSummary(filteredPurchases), {
      origin: `A${data.length + 3}`,
    });
    return ws;
  };

  const makeStockSheet = () => {
    const data = filteredStock.map((p) => ({
      'Item Name': p.name,
      Unit: p.unit,
      'GST %': p.taxRate ?? 0,
      'Cost Price': Number(p.costPrice.toFixed(2)),
      'Stock Qty': p.stockQty,
      'Stock Value': Number((p.stockQty * p.costPrice).toFixed(2)),
    }));
    return XLSX.utils.json_to_sheet(data);
  };

  const makeCustomerLedgerSheet = () => {
    const data = customerLedgerRows.map((r) => ({
      Customer: selectedCustomer?.name ?? '',
      Date: r.date,
      'Ref No': r.refNo,
      'Tax Type': r.taxType,
      Particulars: r.particulars,
      'Debit (Bill)': Number(r.debit.toFixed(2)),
      'Credit (Paid)': Number(r.credit.toFixed(2)),
      Balance: Number(r.balance.toFixed(2)),
    }));
    return XLSX.utils.json_to_sheet(data);
  };

  const makeSupplierLedgerSheet = () => {
    const data = supplierLedgerRows.map((r) => ({
      Supplier: selectedSupplier?.name ?? '',
      Date: r.date,
      'Ref No': r.refNo,
      'Tax Type': r.taxType,
      Particulars: r.particulars,
      'Purchase (Cr)': Number(r.credit.toFixed(2)),
      'Paid (Dr)': Number(r.debit.toFixed(2)),
      'Payable Balance': Number(r.balance.toFixed(2)),
    }));
    return XLSX.utils.json_to_sheet(data);
  };

  const makeTaxSlabSheet = (
    records: {
      date: string;
      billNo?: string;
      docNumber?: string;
      supplierName?: string;
      customerName?: string;
      taxType?: TaxType;
      items: { qty: number; price: number; taxRate?: number }[];
    }[],
    targetTaxType: 'GST' | 'IGST',
    partyLabel: 'Customer' | 'Supplier'
  ) => {
    const matching = records.filter((r) => (r.taxType ?? 'GST') === targetTaxType);
    const byRate = new Map<
      number,
      {
        date: string;
        refNo: string;
        party: string;
        taxable: number;
        tax: number;
      }[]
    >();

    for (const rec of matching) {
      const refNo = rec.docNumber ?? rec.billNo ?? '';
      const party = rec.customerName ?? rec.supplierName ?? '';
      const billSlabs = new Map<number, { taxable: number; tax: number }>();

      for (const item of rec.items) {
        const rate = item.taxRate ?? 0;
        const base = item.qty * item.price;
        const tax = (base * rate) / 100;
        const cur = billSlabs.get(rate) ?? { taxable: 0, tax: 0 };
        billSlabs.set(rate, { taxable: cur.taxable + base, tax: cur.tax + tax });
      }

      for (const [rate, vals] of billSlabs.entries()) {
        const list = byRate.get(rate) ?? [];
        list.push({ date: rec.date, refNo, party, taxable: vals.taxable, tax: vals.tax });
        byRate.set(rate, list);
      }
    }

    const sortedRates = Array.from(byRate.keys()).sort((a, b) => a - b);
    const sheetRows: Record<string, string | number>[] = [];

    for (const rate of sortedRates) {
      const entries = byRate.get(rate) ?? [];
      sheetRows.push({ Date: `=== ${rate}% ${targetTaxType} ===` });

      let sumTaxable = 0;
      let sumTax = 0;

      for (const e of entries) {
        sumTaxable += e.taxable;
        sumTax += e.tax;
        if (targetTaxType === 'GST') {
          sheetRows.push({
            Date: e.date,
            'Bill / Inv No': e.refNo,
            [partyLabel]: e.party,
            'Tax %': `${rate}%`,
            Taxable: Number(e.taxable.toFixed(2)),
            CGST: Number((e.tax / 2).toFixed(2)),
            SGST: Number((e.tax / 2).toFixed(2)),
            Total: Number((e.taxable + e.tax).toFixed(2)),
          });
        } else {
          sheetRows.push({
            Date: e.date,
            'Bill / Inv No': e.refNo,
            [partyLabel]: e.party,
            'Tax %': `${rate}%`,
            Taxable: Number(e.taxable.toFixed(2)),
            IGST: Number(e.tax.toFixed(2)),
            Total: Number((e.taxable + e.tax).toFixed(2)),
          });
        }
      }

      if (targetTaxType === 'GST') {
        sheetRows.push({
          Date: `Subtotal (${rate}%)`,
          Taxable: Number(sumTaxable.toFixed(2)),
          CGST: Number((sumTax / 2).toFixed(2)),
          SGST: Number((sumTax / 2).toFixed(2)),
          Total: Number((sumTaxable + sumTax).toFixed(2)),
        });
      } else {
        sheetRows.push({
          Date: `Subtotal (${rate}%)`,
          Taxable: Number(sumTaxable.toFixed(2)),
          IGST: Number(sumTax.toFixed(2)),
          Total: Number((sumTaxable + sumTax).toFixed(2)),
        });
      }
      sheetRows.push({});
    }

    return XLSX.utils.json_to_sheet(
      sheetRows.length > 0 ? sheetRows : [{ Info: `No ${targetTaxType} entries found` }]
    );
  };

  const makeUnregisteredSheet = (
    records: {
      date: string;
      billNo?: string;
      docNumber?: string;
      supplierName?: string;
      customerName?: string;
      paymentStatus?: string;
      taxType?: TaxType;
      grandTotal: number;
    }[],
    partyLabel: 'Customer' | 'Supplier'
  ) => {
    const rows = records
      .filter((r) => r.taxType === 'UNREGISTERED')
      .map((r) => ({
        Date: r.date,
        'Bill / Inv No': r.docNumber ?? r.billNo ?? '',
        [partyLabel]: r.customerName ?? r.supplierName ?? '',
        Mode: r.paymentStatus ?? 'PAID',
        'Grand Total': Number(r.grandTotal.toFixed(2)),
      }));
    return XLSX.utils.json_to_sheet(
      rows.length > 0 ? rows : [{ Info: 'No Unregistered entries found' }]
    );
  };

  const exportCurrentExcel = () => {
    const wb = XLSX.utils.book_new();
    const today = new Date().toISOString().split('T')[0];

    if (activeTab === 'sales') {
      XLSX.utils.book_append_sheet(wb, makeSalesSheet(), 'All Sales');
      XLSX.utils.book_append_sheet(wb, makeTaxSlabSheet(filteredSales, 'GST', 'Customer'), 'GST Rate-Wise');
      XLSX.utils.book_append_sheet(wb, makeTaxSlabSheet(filteredSales, 'IGST', 'Customer'), 'IGST Rate-Wise');
      XLSX.utils.book_append_sheet(wb, makeUnregisteredSheet(filteredSales, 'Customer'), 'Unregistered');
      XLSX.writeFile(wb, `sales-report-${today}.xlsx`);
    } else if (activeTab === 'purchase') {
      XLSX.utils.book_append_sheet(wb, makePurchaseSheet(), 'All Purchases');
      XLSX.utils.book_append_sheet(wb, makeTaxSlabSheet(filteredPurchases, 'GST', 'Supplier'), 'GST Rate-Wise');
      XLSX.utils.book_append_sheet(wb, makeTaxSlabSheet(filteredPurchases, 'IGST', 'Supplier'), 'IGST Rate-Wise');
      XLSX.utils.book_append_sheet(wb, makeUnregisteredSheet(filteredPurchases, 'Supplier'), 'Unregistered');
      XLSX.writeFile(wb, `purchase-report-${today}.xlsx`);
    } else if (activeTab === 'stock') {
      XLSX.utils.book_append_sheet(wb, makeStockSheet(), 'Stock');
      XLSX.writeFile(wb, `stock-report-${today}.xlsx`);
    } else if (activeTab === 'customer') {
      XLSX.utils.book_append_sheet(wb, makeCustomerLedgerSheet(), 'Customer Ledger');
      XLSX.writeFile(wb, `customer-ledger-${today}.xlsx`);
    } else if (activeTab === 'supplier') {
      XLSX.utils.book_append_sheet(wb, makeSupplierLedgerSheet(), 'Supplier Ledger');
      XLSX.writeFile(wb, `supplier-ledger-${today}.xlsx`);
    }
  };

  const exportAllExcelWorkbook = () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, makeSalesSheet(), 'Sales');
    XLSX.utils.book_append_sheet(wb, makePurchaseSheet(), 'Purchase');
    XLSX.utils.book_append_sheet(wb, makeStockSheet(), 'Stock');
    XLSX.utils.book_append_sheet(wb, makeCustomerLedgerSheet(), 'Customer Ledger');
    XLSX.utils.book_append_sheet(wb, makeSupplierLedgerSheet(), 'Supplier Ledger');
    XLSX.writeFile(wb, `bizsuite-all-reports-${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  // --- PDF EXPORT FOR CURRENT TAB ---
  const exportCurrentPDF = () => {
    const doc = new jsPDF();
    const titleMap: Record<ReportTab, string> = {
      sales: 'SALES REPORT',
      purchase: 'PURCHASE REPORT',
      stock: 'STOCK REPORT',
      customer: 'CUSTOMER LEDGER',
      supplier: 'SUPPLIER LEDGER',
    };
    const rangeLabel =
      fromDate || toDate ? `${fromDate || 'Start'} to ${toDate || 'Today'}` : 'All Dates';

    drawPdfHeader(doc, profile, titleMap[activeTab], [
      `Period: ${rangeLabel}`,
      ...(activeTab === 'customer' && selectedCustomer ? [`Customer: ${selectedCustomer.name}`] : []),
      ...(activeTab === 'supplier' && selectedSupplier ? [`Supplier: ${selectedSupplier.name}`] : []),
    ]);

    if (activeTab === 'sales') {
      autoTable(doc, {
        startY: 30,
        head: [['Date', 'Inv No', 'Customer', 'Tax Type', 'CGST', 'SGST', 'IGST', 'Total']],
        body: filteredSales.map((inv) => [
          inv.date,
          inv.docNumber,
          inv.customerName,
          inv.taxType ?? 'GST',
          (inv.cgstTotal ?? 0).toFixed(2),
          (inv.sgstTotal ?? 0).toFixed(2),
          (inv.igstTotal ?? 0).toFixed(2),
          `${pdfCurrency}${inv.grandTotal.toFixed(2)}`,
        ]),
        headStyles: { fillColor: [79, 70, 229] },
        styles: { fontSize: 8 },
      });
      doc.save('sales-report.pdf');
    } else if (activeTab === 'purchase') {
      autoTable(doc, {
        startY: 30,
        head: [['Date', 'Bill No', 'Supplier', 'Tax Type', 'CGST', 'SGST', 'IGST', 'Total']],
        body: filteredPurchases.map((p) => [
          p.date,
          p.billNo,
          p.supplierName,
          p.taxType ?? 'GST',
          (p.cgstTotal ?? 0).toFixed(2),
          (p.sgstTotal ?? 0).toFixed(2),
          (p.igstTotal ?? 0).toFixed(2),
          `${pdfCurrency}${p.grandTotal.toFixed(2)}`,
        ]),
        headStyles: { fillColor: [79, 70, 229] },
        styles: { fontSize: 8 },
      });
      doc.save('purchase-report.pdf');
    } else if (activeTab === 'stock') {
      autoTable(doc, {
        startY: 30,
        head: [['Item Name', 'GST %', 'Cost', 'Stock Qty', 'Stock Value']],
        body: filteredStock.map((p) => [
          p.name,
          `${p.taxRate ?? 0}%`,
          `${pdfCurrency}${p.costPrice.toFixed(2)}`,
          `${p.stockQty} ${p.unit}`,
          `${pdfCurrency}${(p.stockQty * p.costPrice).toFixed(2)}`,
        ]),
        headStyles: { fillColor: [79, 70, 229] },
      });
      doc.save('stock-report.pdf');
    } else if (activeTab === 'customer' && selectedCustomer) {
      autoTable(doc, {
        startY: 30,
        head: [['Date', 'Ref No', 'Tax', 'Particulars', 'Debit', 'Credit', 'Balance']],
        body: customerLedgerRows.map((r) => [
          r.date,
          r.refNo,
          r.taxType,
          r.particulars,
          r.debit > 0 ? `${pdfCurrency}${r.debit.toFixed(2)}` : '-',
          r.credit > 0 ? `${pdfCurrency}${r.credit.toFixed(2)}` : '-',
          `${pdfCurrency}${r.balance.toFixed(2)}`,
        ]),
        headStyles: { fillColor: [79, 70, 229] },
        styles: { fontSize: 8 },
      });
      doc.save(`customer-ledger-${selectedCustomer.name.toLowerCase().replace(/\s+/g, '-')}.pdf`);
    } else if (activeTab === 'supplier' && selectedSupplier) {
      autoTable(doc, {
        startY: 30,
        head: [['Date', 'Ref No', 'Tax', 'Particulars', 'Purchase (Cr)', 'Paid (Dr)', 'Balance']],
        body: supplierLedgerRows.map((r) => [
          r.date,
          r.refNo,
          r.taxType,
          r.particulars,
          r.credit > 0 ? `${pdfCurrency}${r.credit.toFixed(2)}` : '-',
          r.debit > 0 ? `${pdfCurrency}${r.debit.toFixed(2)}` : '-',
          `${pdfCurrency}${r.balance.toFixed(2)}`,
        ]),
        headStyles: { fillColor: [79, 70, 229] },
        styles: { fontSize: 8 },
      });
      doc.save(`supplier-ledger-${selectedSupplier.name.toLowerCase().replace(/\s+/g, '-')}.pdf`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-indigo-600" />
            Reports &amp; Ledgers
          </h1>
          <p className="text-sm text-slate-500">
            GST, IGST &amp; Unregistered breakdowns with PDF and Excel (.xlsx) export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportCurrentExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-sm"
          >
            <FileSpreadsheet className="w-4 h-4" /> Excel (Sheet)
          </button>
          <button
            type="button"
            onClick={exportAllExcelWorkbook}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold rounded-lg"
          >
            <FileSpreadsheet className="w-4 h-4" /> All Sheets (.xlsx)
          </button>
          <button
            type="button"
            onClick={exportCurrentPDF}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm"
          >
            <Download className="w-4 h-4" /> PDF
          </button>
        </div>
      </div>

      {/* Report Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 bg-slate-200/70 p-1.5 rounded-xl">
        {[
          { id: 'sales', label: 'Sales Report', icon: ReceiptText },
          { id: 'purchase', label: 'Purchase Report', icon: ShoppingCart },
          { id: 'stock', label: 'Stock Report', icon: Package },
          { id: 'customer', label: 'Customer Ledger', icon: Users },
          { id: 'supplier', label: 'Supplier Ledger', icon: Truck },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id as ReportTab)}
            className={`py-2 px-3 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition ${
              activeTab === id ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-600'
            }`}
          >
            <Icon className="w-3.5 h-3.5" /> {label}
          </button>
        ))}
      </div>

      {/* Shared Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder={
              activeTab === 'stock'
                ? 'Search item name...'
                : activeTab === 'customer' || activeTab === 'sales'
                ? 'Search customer or invoice no...'
                : 'Search supplier or bill no...'
            }
            value={searchName}
            onChange={(e) => setSearchName(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 border border-slate-300 rounded-lg text-xs"
          />
        </div>

        {activeTab !== 'stock' && (
          <>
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
          </>
        )}

        {(activeTab === 'sales' || activeTab === 'purchase') && (
          <>
            <select
              value={taxFilter}
              onChange={(e) => setTaxFilter(e.target.value as 'ALL' | TaxType)}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
            >
              <option value="ALL">All Tax Types</option>
              <option value="GST">GST (CGST+SGST)</option>
              <option value="IGST">IGST</option>
              <option value="UNREGISTERED">Unregistered</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'PAID' | 'CREDIT')}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
            >
              <option value="ALL">All Modes</option>
              <option value="PAID">Paid Only</option>
              <option value="CREDIT">Credit Only</option>
            </select>
          </>
        )}

        {(searchName || fromDate || toDate || statusFilter !== 'ALL' || taxFilter !== 'ALL') && (
          <button
            type="button"
            onClick={() => {
              setSearchName('');
              setFromDate('');
              setToDate('');
              setStatusFilter('ALL');
              setTaxFilter('ALL');
            }}
            className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg"
          >
            Reset
          </button>
        )}
      </div>

      {/* TAB 1: SALES REPORT */}
      {activeTab === 'sales' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {buildTaxSummary(filteredSales).map((s) => (
              <div key={s['Tax Category']} className="bg-white p-4 rounded-xl border border-slate-200">
                <div className="text-xs font-semibold text-slate-500">
                  {s['Tax Category']} Sales ({s.Bills} bills)
                </div>
                <div className="text-lg font-bold text-indigo-600">
                  {profile.currency}{s['Grand Total'].toFixed(2)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Taxable: {profile.currency}{s.Taxable.toFixed(2)}
                  {s['Tax Category'] === 'GST' && ` • CGST: ${s.CGST.toFixed(2)} • SGST: ${s.SGST.toFixed(2)}`}
                  {s['Tax Category'] === 'IGST' && ` • IGST: ${s.IGST.toFixed(2)}`}
                </div>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Invoice No</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Tax Type</th>
                  <th className="px-4 py-3 text-right">Taxable</th>
                  <th className="px-4 py-3 text-right">CGST+SGST / IGST</th>
                  <th className="px-4 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSales.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-400">
                      No sales match your filter.
                    </td>
                  </tr>
                ) : (
                  filteredSales.map((inv) => {
                    const taxSum = (inv.cgstTotal ?? 0) + (inv.sgstTotal ?? 0) + (inv.igstTotal ?? 0);
                    return (
                      <tr key={inv.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 text-xs text-slate-600">{inv.date}</td>
                        <td className="px-4 py-2.5 font-semibold text-xs">{inv.docNumber}</td>
                        <td className="px-4 py-2.5 font-medium text-slate-800">{inv.customerName}</td>
                        <td className="px-4 py-2.5">
                          <span className="px-2 py-0.5 text-[10px] font-bold bg-indigo-50 text-indigo-700 rounded-full">
                            {inv.taxType ?? 'GST'}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right text-xs">
                          {profile.currency}{(inv.taxableTotal ?? inv.grandTotal).toFixed(2)}
                        </td>
                        <td className="px-4 py-2.5 text-right text-xs text-slate-600">
                          {profile.currency}{taxSum.toFixed(2)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold">
                          {profile.currency}{inv.grandTotal.toFixed(2)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: PURCHASE REPORT */}
      {activeTab === 'purchase' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {buildTaxSummary(filteredPurchases).map((s) => (
              <div key={s['Tax Category']} className="bg-white p-4 rounded-xl border border-slate-200">
                <div className="text-xs font-semibold text-slate-500">
                  {s['Tax Category']} Purchase ({s.Bills} bills)
                </div>
                <div className="text-lg font-bold text-indigo-600">
                  {profile.currency}{s['Grand Total'].toFixed(2)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Taxable: {profile.currency}{s.Taxable.toFixed(2)}
                  {s['Tax Category'] === 'GST' && ` • CGST: ${s.CGST.toFixed(2)} • SGST: ${s.SGST.toFixed(2)}`}
                  {s['Tax Category'] === 'IGST' && ` • IGST: ${s.IGST.toFixed(2)}`}
                </div>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Bill No</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3">Tax Type</th>
                  <th className="px-4 py-3">Mode</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-2 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPurchases.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-400">
                      No purchases match your filter.
                    </td>
                  </tr>
                ) : (
                  filteredPurchases.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 text-xs text-slate-600">{p.date}</td>
                      <td className="px-4 py-2.5 font-semibold text-xs">{p.billNo}</td>
                      <td className="px-4 py-2.5 font-medium text-slate-800">{p.supplierName}</td>
                      <td className="px-4 py-2.5">
                        <span className="px-2 py-0.5 text-[10px] font-bold bg-indigo-50 text-indigo-700 rounded-full">
                          {p.taxType ?? 'GST'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                            p.paymentStatus === 'CREDIT'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {p.paymentStatus}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold">
                        {profile.currency}{p.grandTotal.toFixed(2)}
                      </td>
                      <td className="px-2 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => p.id && db.purchases.delete(p.id)}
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
      )}

      {/* TAB 3: STOCK REPORT */}
      {activeTab === 'stock' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-white p-4 rounded-xl border border-slate-200">
              <div className="text-xs text-slate-500">Matching Items</div>
              <div className="text-xl font-bold text-slate-900">{filteredStock.length}</div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200">
              <div className="text-xs text-slate-500">Total Stock Value (at Cost)</div>
              <div className="text-xl font-bold text-indigo-600">
                {profile.currency}{totalStockValue.toFixed(2)}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3">Item Name</th>
                  <th className="px-4 py-3 text-right">GST %</th>
                  <th className="px-4 py-3 text-right">Cost Price</th>
                  <th className="px-4 py-3 text-right">Stock Qty</th>
                  <th className="px-4 py-3 text-right">Total Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStock.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-medium text-slate-800">{p.name}</td>
                    <td className="px-4 py-2.5 text-right text-xs text-slate-600">
                      {p.taxRate ?? 0}%
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-600">
                      {profile.currency}{p.costPrice.toFixed(2)}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-bold ${
                        p.stockQty <= 5 ? 'text-red-600' : 'text-indigo-600'
                      }`}
                    >
                      {p.stockQty} {p.unit}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold">
                      {profile.currency}{(p.stockQty * p.costPrice).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: CUSTOMER LEDGER */}
      {activeTab === 'customer' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 bg-white p-4 rounded-xl border border-slate-200 shadow-sm max-h-96 overflow-y-auto divide-y divide-slate-100">
            {filteredCustomers.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">No customers found.</p>
            ) : (
              filteredCustomers.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => c.id && setSelectedCustomerId(c.id)}
                  className={`w-full text-left py-2.5 px-2.5 rounded-lg text-sm transition ${
                    selectedCustomerId === c.id
                      ? 'bg-indigo-50 text-indigo-700 font-semibold'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <div>{c.name}</div>
                  {c.phone && <div className="text-xs text-slate-500">{c.phone}</div>}
                </button>
              ))
            )}
          </div>

          <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
            {!selectedCustomer ? (
              <p className="text-xs text-slate-400 text-center py-12">
                Select a customer on the left to view their date-filtered ledger.
              </p>
            ) : (
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b text-xs text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Ref / Particulars</th>
                    <th className="px-4 py-3">Tax</th>
                    <th className="px-4 py-3 text-right">Debit (Bill)</th>
                    <th className="px-4 py-3 text-right">Credit (Paid)</th>
                    <th className="px-4 py-3 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {customerLedgerRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-400">
                        No entries for {selectedCustomer.name} in this date range.
                      </td>
                    </tr>
                  ) : (
                    customerLedgerRows.map((r) => (
                      <tr key={r.key}>
                        <td className="px-4 py-2.5 text-xs text-slate-600">{r.date}</td>
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-xs">{r.refNo}</div>
                          <div className="text-[11px] text-slate-500">{r.particulars}</div>
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-500">{r.taxType}</td>
                        <td className="px-4 py-2.5 text-right text-red-600">
                          {r.debit > 0 ? `${profile.currency}${r.debit.toFixed(2)}` : '-'}
                        </td>
                        <td className="px-4 py-2.5 text-right text-emerald-600">
                          {r.credit > 0 ? `${profile.currency}${r.credit.toFixed(2)}` : '-'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold">
                          {profile.currency}{r.balance.toFixed(2)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: SUPPLIER LEDGER + PAYMENTS */}
      {activeTab === 'supplier' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 bg-white p-4 rounded-xl border border-slate-200 shadow-sm max-h-96 overflow-y-auto divide-y divide-slate-100">
            {filteredSuppliers.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">No suppliers found.</p>
            ) : (
              filteredSuppliers.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => s.id && setSelectedSupplierId(s.id)}
                  className={`w-full text-left py-2.5 px-2.5 rounded-lg text-sm transition ${
                    selectedSupplierId === s.id
                      ? 'bg-indigo-50 text-indigo-700 font-semibold'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <div>{s.name}</div>
                  {s.phone && <div className="text-xs text-slate-500">{s.phone}</div>}
                </button>
              ))
            )}
          </div>

          <div className="lg:col-span-8 space-y-4">
            {!selectedSupplier ? (
              <div className="bg-white p-10 rounded-xl border border-slate-200 text-center text-xs text-slate-400">
                Select a supplier on the left to view their ledger and record payments.
              </div>
            ) : (
              <>
                <form
                  onSubmit={handleSupplierPayment}
                  className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-2.5"
                >
                  <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                    <CreditCard className="w-4 h-4 text-emerald-600" />
                    Record Payment to {selectedSupplier.name}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                      type="date"
                      value={payDate}
                      onChange={(e) => setPayDate(e.target.value)}
                      className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
                      required
                    />
                    <input
                      type="number"
                      min={0.01}
                      step="0.01"
                      placeholder="Amount Paid"
                      value={payAmount || ''}
                      onChange={(e) => setPayAmount(Number(e.target.value))}
                      className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold"
                      required
                    />
                    <select
                      value={payMode}
                      onChange={(e) => setPayMode(e.target.value as 'CASH' | 'UPI' | 'BANK')}
                      className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                    >
                      <option value="CASH">Cash</option>
                      <option value="UPI">UPI</option>
                      <option value="BANK">Bank</option>
                    </select>
                    <button
                      type="submit"
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg"
                    >
                      Save Payment
                    </button>
                  </div>
                  <input
                    type="text"
                    placeholder="Note (Optional)"
                    value={payNote}
                    onChange={(e) => setPayNote(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                </form>

                <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 border-b text-xs text-slate-600">
                      <tr>
                        <th className="px-4 py-3">Date</th>
                        <th className="px-4 py-3">Ref / Particulars</th>
                        <th className="px-4 py-3">Tax</th>
                        <th className="px-4 py-3 text-right">Purchase (Cr)</th>
                        <th className="px-4 py-3 text-right">Paid (Dr)</th>
                        <th className="px-4 py-3 text-right">Payable Bal</th>
                        <th className="px-2 py-3"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {supplierLedgerRows.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-400">
                            No credit purchases or payments for {selectedSupplier.name}.
                          </td>
                        </tr>
                      ) : (
                        supplierLedgerRows.map((r) => (
                          <tr key={r.key}>
                            <td className="px-4 py-2.5 text-xs text-slate-600">{r.date}</td>
                            <td className="px-4 py-2.5">
                              <div className="font-semibold text-xs">{r.refNo}</div>
                              <div className="text-[11px] text-slate-500">{r.particulars}</div>
                            </td>
                            <td className="px-4 py-2.5 text-xs text-slate-500">{r.taxType}</td>
                            <td className="px-4 py-2.5 text-right text-red-600">
                              {r.credit > 0 ? `${profile.currency}${r.credit.toFixed(2)}` : '-'}
                            </td>
                            <td className="px-4 py-2.5 text-right text-emerald-600">
                              {r.debit > 0 ? `${profile.currency}${r.debit.toFixed(2)}` : '-'}
                            </td>
                            <td className="px-4 py-2.5 text-right font-bold">
                              {profile.currency}{r.balance.toFixed(2)}
                            </td>
                            <td className="px-2 py-2.5 text-right">
                              {r.type === 'PAYMENT' && r.id && (
                                <button
                                  type="button"
                                  onClick={() => r.id && db.supplierPayments.delete(r.id)}
                                  className="p-1 text-slate-400 hover:text-red-500"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}