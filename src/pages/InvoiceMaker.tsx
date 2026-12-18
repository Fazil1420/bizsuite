import { useState, useEffect } from 'react';
import {
  Plus,
  Trash2,
  Download,
  FileText,
  Save,
  History,
  Check,
  FilePlus,
  Search,
  UserPlus,
  BookOpen,
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useLiveQuery } from 'dexie-react-hooks';
import { useShopProfile } from '../hooks/useShopProfile';
import { useTaxRates, calcTaxBreakdown } from '../hooks/useTaxRates';
import {
  db,
  getNextDocNumber,
  type InvoiceRecord,
  type CustomerRecord,
  type InvoiceLineItem,
  type TaxType,
} from '../db/db';
import CustomerLedger from '../components/CustomerLedger';
import { drawPdfHeader, drawPdfFooter, PDF_TABLE_STYLES } from '../utils/pdfTheme';
import { validateGstinOffline, GST_PORTAL_SEARCH_URL } from '../utils/gstinValidator';

export default function InvoiceMaker() {
  const { profile } = useShopProfile();
  const { rates, addTaxRate } = useTaxRates();

  const [activeTab, setActiveTab] = useState<'billing' | 'ledger'>('billing');
  const [ledgerCustomerId, setLedgerCustomerId] = useState<number | null>(null);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [docType, setDocType] = useState<'INVOICE' | 'QUOTATION'>('INVOICE');
  const [docNumber, setDocNumber] = useState('INV-0001');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [paymentStatus, setPaymentStatus] = useState<'PAID' | 'CREDIT'>('PAID');
  const [taxType, setTaxType] = useState<TaxType>('UNREGISTERED');
  const [customTaxInput, setCustomTaxInput] = useState('');

  // Customer & GST/E-Way fields
  const [customerId, setCustomerId] = useState<number | undefined>(undefined);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerGstin, setCustomerGstin] = useState('');
  const [ewayBillNo, setEwayBillNo] = useState('');
  const [vehicleNo, setVehicleNo] = useState('');
  const [showCustomerMenu, setShowCustomerMenu] = useState(false);

  const [discount, setDiscount] = useState(0);
  const [notes, setNotes] = useState('Thank you for your business!');
  const [items, setItems] = useState<InvoiceLineItem[]>([
    { id: crypto.randomUUID(), name: '', qty: 1, price: 0, taxRate: 0 },
  ]);
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [historySearch, setHistorySearch] = useState('');

  useEffect(() => {
    if (!editingId) {
      void getNextDocNumber(docType).then(setDocNumber);
    }
  }, [docType, editingId]);

  const customers = useLiveQuery(() => db.customers.orderBy('name').toArray()) ?? [];
  const products = useLiveQuery(() => db.products.orderBy('name').toArray()) ?? [];
  const savedInvoices =
    useLiveQuery(() => db.invoices.orderBy('createdAt').reverse().toArray()) ?? [];

  const matchingCustomers = customers.filter((c) =>
    c.name.toLowerCase().includes(customerName.trim().toLowerCase())
  );
  const exactCustomerMatch = customers.find(
    (c) => c.name.toLowerCase() === customerName.trim().toLowerCase()
  );
  const gstinCheck = customerGstin.trim() ? validateGstinOffline(customerGstin) : null;

  const filteredInvoices = savedInvoices.filter(
    (rec) =>
      rec.customerName.toLowerCase().includes(historySearch.toLowerCase()) ||
      rec.docNumber.toLowerCase().includes(historySearch.toLowerCase())
  );

  const taxCalc = calcTaxBreakdown(items, taxType, discount);
  const pdfCurrency = profile.currency === '₹' ? 'Rs. ' : profile.currency;

  const createNewInvoice = async () => {
    setEditingId(null);
    setDocType('INVOICE');
    setDocNumber(await getNextDocNumber('INVOICE'));
    setDate(new Date().toISOString().split('T')[0]);
    setPaymentStatus('PAID');
    setTaxType('UNREGISTERED');
    setCustomerId(undefined);
    setCustomerName('');
    setCustomerPhone('');
    setCustomerGstin('');
    setEwayBillNo('');
    setVehicleNo('');
    setDiscount(0);
    setNotes('Thank you for your business!');
    setItems([{ id: crypto.randomUUID(), name: '', qty: 1, price: 0, taxRate: 0 }]);
  };

  const handleAddCustomTax = () => {
    const val = parseFloat(customTaxInput);
    if (!Number.isNaN(val) && val >= 0 && val <= 100) {
      addTaxRate(val);
      setCustomTaxInput('');
    }
  };

  const handleSelectCustomer = (c: CustomerRecord) => {
    setCustomerId(c.id);
    setCustomerName(c.name);
    setCustomerPhone(c.phone);
    setShowCustomerMenu(false);
  };

  const handleCreateCustomerFromBox = async () => {
    const trimmed = customerName.trim();
    if (!trimmed) return;
    const id = await db.customers.add({
      name: trimmed,
      phone: customerPhone.trim(),
      createdAt: Date.now(),
    });
    if (typeof id === 'number') setCustomerId(id);
    setShowCustomerMenu(false);
  };

  const addItem = () => {
    setItems([...items, { id: crypto.randomUUID(), name: '', qty: 1, price: 0, taxRate: 0 }]);
  };

  const removeItem = (id: string) => {
    if (items.length === 1) return;
    setItems(items.filter((item) => item.id !== id));
  };

  const updateItem = (id: string, field: keyof InvoiceLineItem, value: string | number) => {
    setItems(items.map((item) => (item.id === id ? { ...item, [field]: value } : item)));
  };

  const saveToHistory = async () => {
    const duplicate = await db.invoices.where('docNumber').equals(docNumber.trim()).first();
    if (duplicate && duplicate.id !== editingId) {
      const freshNo = await getNextDocNumber(docType);
      setDocNumber(freshNo);
      alert(`Invoice number ${docNumber} already exists. Updated to ${freshNo}. Click Save again.`);
      return;
    }

    const validItems = items.filter((i) => i.name.trim() && i.qty > 0);
    const allProducts = await db.products.toArray();

    // Ask user if they want to create stock items that don't exist yet
    const itemsToCreate: InvoiceLineItem[] = [];
    if (docType === 'INVOICE') {
      for (const item of validItems) {
        const exists = allProducts.some(
          (p) => p.name.toLowerCase() === item.name.trim().toLowerCase()
        );
        const alreadyQueued = itemsToCreate.some(
          (q) => q.name.trim().toLowerCase() === item.name.trim().toLowerCase()
        );
        if (!exists && !alreadyQueued) {
          const ok = window.confirm(
            `"${item.name.trim()}" is not in your purchased stock. Want to create a new stock item?`
          );
          if (ok) itemsToCreate.push(item);
        }
      }
    }

    let resolvedCustomerId = customerId;

    // Auto-create customer if it's a CREDIT bill with a typed name
    if (paymentStatus === 'CREDIT' && !resolvedCustomerId && customerName.trim()) {
      const existing = customers.find(
        (c) => c.name.toLowerCase() === customerName.trim().toLowerCase()
      );
      if (existing?.id) {
        resolvedCustomerId = existing.id;
      } else {
        const newId = await db.customers.add({
          name: customerName.trim(),
          phone: customerPhone.trim(),
          createdAt: Date.now(),
        });
        if (typeof newId === 'number') resolvedCustomerId = newId;
      }
      setCustomerId(resolvedCustomerId);
    }

    // Save invoice & update stock atomically
    await db.transaction('rw', [db.invoices, db.products], async () => {
      for (const item of itemsToCreate) {
        await db.products.add({
          name: item.name.trim(),
          unit: 'pcs',
          costPrice: item.price,
          sellPrice: item.price,
          stockQty: 0,
          taxRate: taxType === 'UNREGISTERED' ? 0 : item.taxRate ?? 0,
          updatedAt: Date.now(),
        });
      }

      // Restore old stock quantities if editing an existing INVOICE
      if (editingId) {
        const oldInv = await db.invoices.get(editingId);
        if (oldInv && oldInv.docType === 'INVOICE') {
          const currentProds = await db.products.toArray();
          for (const oldItem of oldInv.items) {
            const match = currentProds.find(
              (p) => p.name.toLowerCase() === oldItem.name.trim().toLowerCase()
            );
            if (match?.id) {
              await db.products.update(match.id, {
                stockQty: match.stockQty + oldItem.qty,
                updatedAt: Date.now(),
              });
            }
          }
        }
      }

      // Deduct sold quantities for INVOICE
      if (docType === 'INVOICE') {
        const currentProds = await db.products.toArray();
        for (const item of validItems) {
          const match = currentProds.find(
            (p) => p.name.toLowerCase() === item.name.trim().toLowerCase()
          );
          if (match?.id) {
            await db.products.update(match.id, {
              stockQty: Math.max(0, match.stockQty - item.qty),
              updatedAt: Date.now(),
            });
          }
        }
      }

      const record: InvoiceRecord = {
        ...(editingId ? { id: editingId } : {}),
        docType,
        docNumber,
        date,
        customerId: resolvedCustomerId,
        customerName: customerName.trim() || 'Walk-in Customer',
        customerPhone: customerPhone.trim(),
        customerGstin: customerGstin.trim().toUpperCase(),
        ewayBillNo: ewayBillNo.trim(),
        vehicleNo: vehicleNo.trim().toUpperCase(),
        paymentStatus: docType === 'INVOICE' ? paymentStatus : undefined,
        taxType,
        items,
        taxRate: 0,
        discount,
        taxableTotal: taxCalc.subtotal,
        cgstTotal: taxCalc.cgst,
        sgstTotal: taxCalc.sgst,
        igstTotal: taxCalc.igst,
        notes,
        grandTotal: taxCalc.grandTotal,
        createdAt: Date.now(),
      };

      const savedId = await db.invoices.put(record);
      if (typeof savedId === 'number') setEditingId(savedId);
    });

    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const loadInvoice = (rec: InvoiceRecord) => {
    setEditingId(rec.id ?? null);
    setDocType(rec.docType);
    setDocNumber(rec.docNumber);
    setDate(rec.date);
    setPaymentStatus(rec.paymentStatus ?? 'PAID');
    setTaxType(rec.taxType ?? 'UNREGISTERED');
    setCustomerId(rec.customerId);
    setCustomerName(rec.customerName === 'Walk-in Customer' ? '' : rec.customerName);
    setCustomerPhone(rec.customerPhone);
    setCustomerGstin(rec.customerGstin ?? '');
    setEwayBillNo(rec.ewayBillNo ?? '');
    setVehicleNo(rec.vehicleNo ?? '');
    setItems(
      rec.items.map((it) => ({
        ...it,
        taxRate: it.taxRate ?? rec.taxRate ?? 0,
      }))
    );
    setDiscount(rec.discount);
    setNotes(rec.notes);
    setActiveTab('billing');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openCustomerLedger = (id?: number) => {
    setLedgerCustomerId(id ?? null);
    setActiveTab('ledger');
  };

  const generatePDF = () => {
    const doc = new jsPDF();

    drawPdfHeader(doc, profile, docType, [
      `No: ${docNumber}`,
      `Date: ${date}`,
      `Tax: ${taxType}`,
      ...(docType === 'INVOICE' ? [`Status: ${paymentStatus}`] : []),
    ]);

    // Invoice To (Left) & Payment Info (Right)
    doc.setTextColor(245, 166, 35);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('INVOICE TO:', 14, 46);
    doc.text('PAYMENT DETAILS:', 135, 46);

    doc.setTextColor(30, 30, 30);
    doc.setFontSize(13);
    doc.text(customerName || 'Walk-in Customer', 14, 53);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(80, 80, 80);
    if (customerPhone) doc.text(`Phone: ${customerPhone}`, 14, 59);
    if (customerGstin) doc.text(`GSTIN: ${customerGstin}`, 14, 64);

    doc.text(`Mode: ${paymentStatus}`, 135, 53);
    doc.text(`Tax Type: ${taxType}`, 135, 59);
    if (ewayBillNo) doc.text(`E-Way Bill: ${ewayBillNo}`, 135, 64);
    if (vehicleNo) doc.text(`Vehicle: ${vehicleNo}`, 135, 69);

    // Items Table
    autoTable(doc, {
      ...PDF_TABLE_STYLES,
      startY: vehicleNo ? 74 : 68,
      head: [['NO.', 'ITEM DESCRIPTION', 'QTY', 'PRICE', 'TAX %', 'TOTAL']],
      body: items.map((item, idx) => {
        const rate = taxType === 'UNREGISTERED' ? 0 : item.taxRate ?? 0;
        const lineBase = item.qty * item.price;
        const lineTotal = lineBase + (lineBase * rate) / 100;
        return [
          String(idx + 1).padStart(2, '0'),
          item.name || 'Item',
          item.qty,
          `${pdfCurrency}${item.price.toFixed(2)}`,
          `${rate}%`,
          `${pdfCurrency}${lineTotal.toFixed(2)}`,
        ];
      }),
      columnStyles: {
        0: { cellWidth: 14 },
        2: { halign: 'right', cellWidth: 18 },
        3: { halign: 'right', cellWidth: 28 },
        4: { halign: 'right', cellWidth: 18 },
        5: { halign: 'right', cellWidth: 32, fontStyle: 'bold' },
      },
    });

    const finalY =
      ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 80) + 12;

    // Left: Terms & Notes
    doc.setTextColor(245, 166, 35);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('Terms & Conditions:', 14, finalY);

    doc.setTextColor(90, 90, 90);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    if (notes) doc.text(notes, 14, finalY + 6, { maxWidth: 105 });

    doc.setTextColor(30, 30, 30);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('Thank you for business with us.', 14, finalY + 24);

    // Right: Totals Breakdown
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(60, 60, 60);
    doc.text('Taxable Value:', 134, finalY);
    doc.text(`${pdfCurrency}${taxCalc.subtotal.toFixed(2)}`, 196, finalY, { align: 'right' });

    let nextY = finalY + 6;
    if (taxType === 'GST' && taxCalc.totalTax > 0) {
      doc.text('CGST:', 134, nextY);
      doc.text(`${pdfCurrency}${taxCalc.cgst.toFixed(2)}`, 196, nextY, { align: 'right' });
      nextY += 6;
      doc.text('SGST:', 134, nextY);
      doc.text(`${pdfCurrency}${taxCalc.sgst.toFixed(2)}`, 196, nextY, { align: 'right' });
      nextY += 6;
    } else if (taxType === 'IGST' && taxCalc.igst > 0) {
      doc.text('IGST:', 134, nextY);
      doc.text(`${pdfCurrency}${taxCalc.igst.toFixed(2)}`, 196, nextY, { align: 'right' });
      nextY += 6;
    }

    if (discount > 0) {
      doc.text('Discount:', 134, nextY);
      doc.text(`-${pdfCurrency}${discount.toFixed(2)}`, 196, nextY, { align: 'right' });
      nextY += 6;
    }

    // Rounded Amber Total Pill
    doc.setFillColor(245, 166, 35);
    doc.roundedRect(132, nextY + 1, 64, 11, 5, 5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Total:', 138, nextY + 8);
    doc.text(`${pdfCurrency}${taxCalc.grandTotal.toFixed(2)}`, 191, nextY + 8, { align: 'right' });

    drawPdfFooter(doc, profile, true);
    doc.save(`${docType.toLowerCase()}-${docNumber}.pdf`);
  };

  return (
    <div className="space-y-3">
      {/* Compact 1-Line Header + Tab Switcher */}
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-lg font-bold text-slate-900 flex items-center gap-1.5">
          <FileText className="w-5 h-5 text-indigo-600" />
          Invoice
        </h1>

        <div className="flex items-center gap-1 bg-slate-200/70 p-0.5 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveTab('billing')}
            className={`px-3 py-1 text-xs font-semibold rounded-md transition ${
              activeTab === 'billing' ? 'bg-white text-indigo-600 shadow-xs' : 'text-slate-600'
            }`}
          >
            Bill
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ledger')}
            className={`px-3 py-1 text-xs font-semibold rounded-md flex items-center gap-1 transition ${
              activeTab === 'ledger' ? 'bg-white text-indigo-600 shadow-xs' : 'text-slate-600'
            }`}
          >
            <BookOpen className="w-3 h-3" /> Ledger
          </button>
        </div>
      </div>

      {activeTab === 'ledger' ? (
        <CustomerLedger initialCustomerId={ledgerCustomerId} />
      ) : (
        <>
          <div className="bg-white p-3.5 md:p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
            {/* Row 1: Doc Type, Paid/Credit & Quick Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <div className="flex items-center gap-1.5">
                <div className="flex bg-slate-100 p-0.5 rounded-lg">
                  {(['INVOICE', 'QUOTATION'] as const).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setDocType(type)}
                      className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition ${
                        docType === type ? 'bg-white text-indigo-600 shadow-xs' : 'text-slate-500'
                      }`}
                    >
                      {type === 'INVOICE' ? 'INV' : 'QTN'}
                    </button>
                  ))}
                </div>

                {docType === 'INVOICE' && (
                  <div className="flex bg-slate-100 p-0.5 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setPaymentStatus('PAID')}
                      className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition ${
                        paymentStatus === 'PAID' ? 'bg-emerald-600 text-white' : 'text-slate-500'
                      }`}
                    >
                      PAID
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentStatus('CREDIT')}
                      className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition ${
                        paymentStatus === 'CREDIT' ? 'bg-red-600 text-white' : 'text-slate-500'
                      }`}
                    >
                      CREDIT
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={createNewInvoice}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg"
                >
                  <FilePlus className="w-3.5 h-3.5 text-indigo-600" /> New
                </button>
                <button
                  type="button"
                  onClick={saveToHistory}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg"
                >
                  {savedNotice ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                  {savedNotice ? 'Saved' : editingId ? 'Update' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={generatePDF}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg"
                >
                  <Download className="w-3.5 h-3.5" /> PDF
                </button>
              </div>
            </div>

            {/* Row 2: Tax Type + Bill No + Date in ONE line */}
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Tax</label>
                <select
                  value={taxType}
                  onChange={(e) => setTaxType(e.target.value as TaxType)}
                  className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs bg-white font-semibold"
                >
                  <option value="UNREGISTERED">No Tax</option>
                  <option value="GST">GST</option>
                  <option value="IGST">IGST</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                  Bill No
                </label>
                <input
                  type="text"
                  value={docNumber}
                  onChange={(e) => setDocNumber(e.target.value)}
                  className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Date</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs"
                />
              </div>
            </div>

            {/* Row 3: Customer Name + Phone in ONE line */}
            <div className="grid grid-cols-2 gap-2">
              <div className="relative">
                <input
                  type="text"
                  value={customerName}
                  onFocus={() => setShowCustomerMenu(true)}
                  onBlur={() => setTimeout(() => setShowCustomerMenu(false), 180)}
                  onChange={(e) => {
                    setCustomerName(e.target.value);
                    setCustomerId(undefined);
                    setShowCustomerMenu(true);
                  }}
                  placeholder={paymentStatus === 'CREDIT' ? 'Customer Name *' : 'Customer Name'}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                />

                {showCustomerMenu && (matchingCustomers.length > 0 || customerName.trim()) && (
                  <div className="absolute z-20 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-44 overflow-y-auto">
                    {matchingCustomers.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onMouseDown={() => handleSelectCustomer(c)}
                        className="w-full text-left px-2.5 py-1.5 text-xs hover:bg-indigo-50 flex justify-between"
                      >
                        <span className="font-medium text-slate-800">{c.name}</span>
                        <span className="text-slate-400">{c.phone}</span>
                      </button>
                    ))}
                    {customerName.trim() && !exactCustomerMatch && (
                      <button
                        type="button"
                        onMouseDown={handleCreateCustomerFromBox}
                        className="w-full text-left px-2.5 py-2 text-xs font-semibold text-indigo-600 bg-indigo-50 flex items-center gap-1 border-t"
                      >
                        <UserPlus className="w-3.5 h-3.5" /> Add &quot;{customerName.trim()}&quot;
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Phone (Optional)"
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                />
                {customerId && (
                  <button
                    type="button"
                    onClick={() => openCustomerLedger(customerId)}
                    className="px-2 py-1.5 text-[10px] font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-lg whitespace-nowrap"
                  >
                    Ledger
                  </button>
                )}
              </div>
            </div>

            {/* Row 4: ONLY shown when GST or IGST is selected */}
            {taxType !== 'UNREGISTERED' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                <div>
                  <div className="flex items-center justify-between mb-0.5">
                    <span className="text-[10px] font-semibold text-slate-500">Customer GSTIN</span>
                    <a
                      href={GST_PORTAL_SEARCH_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[10px] font-semibold text-indigo-600 underline"
                    >
                      Verify ↗
                    </a>
                  </div>
                  <input
                    type="text"
                    maxLength={15}
                    placeholder="32AAAAA0000A1Z5"
                    value={customerGstin}
                    onChange={(e) => setCustomerGstin(e.target.value.toUpperCase())}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs uppercase"
                  />
                  {gstinCheck && (
                    <p
                      className={`text-[10px] mt-0.5 font-medium ${
                        gstinCheck.valid ? 'text-emerald-600' : 'text-red-600'
                      }`}
                    >
                      {gstinCheck.message}
                    </p>
                  )}
                </div>

                <div>
                  <span className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                    E-Way Bill No.
                  </span>
                  <input
                    type="text"
                    placeholder="E-Way Bill No."
                    value={ewayBillNo}
                    onChange={(e) => setEwayBillNo(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <span className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                    Vehicle No.
                  </span>
                  <input
                    type="text"
                    placeholder="KL-08-AB-1234"
                    value={vehicleNo}
                    onChange={(e) => setVehicleNo(e.target.value.toUpperCase())}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs uppercase"
                  />
                </div>
              </div>
            )}

            {/* Line Items */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wide">Items</h2>
                <div className="flex items-center gap-2">
                  {taxType !== 'UNREGISTERED' && (
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.5"
                        placeholder="GST %"
                        value={customTaxInput}
                        onChange={(e) => setCustomTaxInput(e.target.value)}
                        className="w-16 px-2 py-1 border border-slate-300 rounded-lg text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomTax}
                        className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold rounded-lg"
                      >
                        + Slab
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={addItem}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-xs font-semibold text-indigo-600 rounded-lg"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Item
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                {items.map((item) => {
                  const top5Stock = products
                    .filter((p) =>
                      p.name.toLowerCase().includes(item.name.trim().toLowerCase())
                    )
                    .slice(0, 5);

                  return (
                    <div key={item.id} className="grid grid-cols-12 gap-1.5 items-center">
                      <div
                        className={`${
                          taxType === 'UNREGISTERED'
                            ? 'col-span-6 md:col-span-7'
                            : 'col-span-4 md:col-span-5'
                        } relative`}
                      >
                        <input
                          type="text"
                          placeholder="Item name"
                          value={item.name}
                          onFocus={() => setActiveItemId(item.id)}
                          onBlur={() => setTimeout(() => setActiveItemId(null), 180)}
                          onChange={(e) => {
                            const val = e.target.value;
                            const exact = products.find(
                              (p) => p.name.toLowerCase() === val.trim().toLowerCase()
                            );
                            setItems((prev) =>
                              prev.map((row) =>
                                row.id === item.id
                                  ? {
                                      ...row,
                                      name: val,
                                      ...(exact
                                        ? {
                                            price: row.price || exact.sellPrice || exact.costPrice,
                                            taxRate: exact.taxRate ?? row.taxRate ?? 0,
                                          }
                                        : {}),
                                    }
                                  : row
                              )
                            );
                            setActiveItemId(item.id);
                          }}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                        />

                        {activeItemId === item.id && top5Stock.length > 0 && (
                          <div className="absolute z-20 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg overflow-hidden">
                            {top5Stock.map((p) => (
                              <button
                                key={p.id}
                                type="button"
                                onMouseDown={() => {
                                  setItems((prev) =>
                                    prev.map((row) =>
                                      row.id === item.id
                                        ? {
                                            ...row,
                                            name: p.name,
                                            price: p.sellPrice || p.costPrice,
                                            taxRate: p.taxRate ?? 0,
                                          }
                                        : row
                                    )
                                  );
                                  setActiveItemId(null);
                                }}
                                className="w-full text-left px-2.5 py-1.5 text-xs hover:bg-indigo-50 flex items-center justify-between border-b border-slate-100 last:border-0"
                              >
                                <span className="font-medium text-slate-800 truncate">
                                  {p.name}
                                </span>
                                <span className="text-slate-500 whitespace-nowrap ml-2">
                                  Qty: <strong>{p.stockQty}</strong> • {profile.currency}
                                  {(p.sellPrice || p.costPrice).toFixed(2)}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <input
                        type="number"
                        min={1}
                        placeholder="Qty"
                        value={item.qty}
                        onChange={(e) => updateItem(item.id, 'qty', Number(e.target.value))}
                        className="col-span-2 px-2 py-1.5 border border-slate-300 rounded-lg text-xs text-right"
                      />
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        placeholder="Price"
                        value={item.price}
                        onChange={(e) => updateItem(item.id, 'price', Number(e.target.value))}
                        className="col-span-3 md:col-span-2 px-2 py-1.5 border border-slate-300 rounded-lg text-xs text-right"
                      />

                      {taxType !== 'UNREGISTERED' && (
                        <select
                          value={item.taxRate ?? 0}
                          onChange={(e) => updateItem(item.id, 'taxRate', Number(e.target.value))}
                          className="col-span-2 px-1.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                        >
                          {rates.map((r) => (
                            <option key={r} value={r}>
                              {r}%
                            </option>
                          ))}
                        </select>
                      )}

                      <div className="col-span-1 flex items-center justify-end">
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          className="p-1.5 text-slate-400 hover:text-red-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Totals & Notes */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                  Notes / Terms
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div className="bg-slate-50/80 p-3 rounded-xl space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-600">Subtotal</span>
                  <span className="font-semibold">
                    {profile.currency}
                    {taxCalc.subtotal.toFixed(2)}
                  </span>
                </div>

                {taxType === 'GST' && (
                  <>
                    <div className="flex justify-between text-slate-600">
                      <span>CGST</span>
                      <span>
                        {profile.currency}
                        {taxCalc.cgst.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>SGST</span>
                      <span>
                        {profile.currency}
                        {taxCalc.sgst.toFixed(2)}
                      </span>
                    </div>
                  </>
                )}

                {taxType === 'IGST' && (
                  <div className="flex justify-between text-slate-600">
                    <span>IGST</span>
                    <span>
                      {profile.currency}
                      {taxCalc.igst.toFixed(2)}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-600">Discount ({profile.currency.trim()})</span>
                  <input
                    type="number"
                    min={0}
                    value={discount}
                    onChange={(e) => setDiscount(Number(e.target.value))}
                    className="w-20 px-2 py-0.5 border border-slate-300 rounded bg-white text-right text-xs"
                  />
                </div>

                <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-bold text-slate-900">
                  <span>Grand Total</span>
                  <span className="text-indigo-600">
                    {profile.currency}
                    {taxCalc.grandTotal.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Saved Invoices History */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <History className="w-4 h-4 text-indigo-600" />
                Saved Bills ({filteredInvoices.length})
              </h2>

              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                <input
                  type="text"
                  placeholder="Search name or bill no..."
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  className="w-full pl-8 pr-2.5 py-1 border border-slate-300 rounded-lg text-xs"
                />
              </div>
            </div>

            {filteredInvoices.length === 0 ? (
              <p className="text-xs text-slate-400 py-3 text-center">No matching bills found.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredInvoices.map((rec) => (
                  <div
                    key={rec.id}
                    className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                        <span>
                          {rec.docNumber} — {rec.customerName}
                        </span>
                        <span className="px-1.5 py-0.5 text-[10px] font-bold bg-indigo-50 text-indigo-700 rounded-full">
                          {rec.taxType ?? 'UNREGISTERED'}
                        </span>
                        {rec.paymentStatus === 'CREDIT' && (
                          <span className="px-1.5 py-0.5 text-[10px] font-bold bg-red-100 text-red-700 rounded-full">
                            CREDIT
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {rec.docType} • {rec.date} • {profile.currency}
                        {rec.grandTotal.toFixed(2)}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {rec.customerId && (
                        <button
                          type="button"
                          onClick={() => openCustomerLedger(rec.customerId)}
                          className="px-2 py-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-md"
                        >
                          Ledger
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => loadInvoice(rec)}
                        className="px-2.5 py-1 text-[11px] font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-md"
                      >
                        Load
                      </button>
                      <button
                        type="button"
                        onClick={() => rec.id && db.invoices.delete(rec.id)}
                        className="p-1 text-slate-400 hover:text-red-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}