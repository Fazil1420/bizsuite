import { useState } from 'react';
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
import { db, type InvoiceRecord, type CustomerRecord } from '../db/db';
import CustomerLedger from '../components/CustomerLedger';

interface LineItem {
  id: string;
  name: string;
  qty: number;
  price: number;
}

const makeDocNo = (type: 'INVOICE' | 'QUOTATION') =>
  `${type === 'INVOICE' ? 'INV' : 'QTN'}-${Math.floor(1000 + Math.random() * 9000)}`;

export default function InvoiceMaker() {
  const { profile } = useShopProfile();
  const [activeTab, setActiveTab] = useState<'billing' | 'ledger'>('billing');
  const [ledgerCustomerId, setLedgerCustomerId] = useState<number | null>(null);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [docType, setDocType] = useState<'INVOICE' | 'QUOTATION'>('INVOICE');
  const [docNumber, setDocNumber] = useState(() => makeDocNo('INVOICE'));
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [paymentStatus, setPaymentStatus] = useState<'PAID' | 'CREDIT'>('PAID');

  // Customer selection & creation
  const [customerId, setCustomerId] = useState<number | undefined>(undefined);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [showCustomerMenu, setShowCustomerMenu] = useState(false);

  const [taxRate, setTaxRate] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [notes, setNotes] = useState('Thank you for your business!');
  const [items, setItems] = useState<LineItem[]>([
    { id: crypto.randomUUID(), name: '', qty: 1, price: 0 },
  ]);
  const [savedNotice, setSavedNotice] = useState(false);
  const [historySearch, setHistorySearch] = useState('');

  const customers = useLiveQuery(() => db.customers.orderBy('name').toArray()) ?? [];
  const savedInvoices =
    useLiveQuery(() => db.invoices.orderBy('createdAt').reverse().toArray()) ?? [];

  const matchingCustomers = customers.filter((c) =>
    c.name.toLowerCase().includes(customerName.trim().toLowerCase())
  );
  const exactCustomerMatch = customers.find(
    (c) => c.name.toLowerCase() === customerName.trim().toLowerCase()
  );

  const filteredInvoices = savedInvoices.filter(
    (rec) =>
      rec.customerName.toLowerCase().includes(historySearch.toLowerCase()) ||
      rec.docNumber.toLowerCase().includes(historySearch.toLowerCase())
  );

  const createNewInvoice = () => {
    setEditingId(null);
    setDocType('INVOICE');
    setDocNumber(makeDocNo('INVOICE'));
    setDate(new Date().toISOString().split('T')[0]);
    setPaymentStatus('PAID');
    setCustomerId(undefined);
    setCustomerName('');
    setCustomerPhone('');
    setTaxRate(0);
    setDiscount(0);
    setNotes('Thank you for your business!');
    setItems([{ id: crypto.randomUUID(), name: '', qty: 1, price: 0 }]);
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
    setItems([...items, { id: crypto.randomUUID(), name: '', qty: 1, price: 0 }]);
  };

  const removeItem = (id: string) => {
    if (items.length === 1) return;
    setItems(items.filter((item) => item.id !== id));
  };

  const updateItem = (id: string, field: keyof LineItem, value: string | number) => {
    setItems(items.map((item) => (item.id === id ? { ...item, [field]: value } : item)));
  };

  const subtotal = items.reduce((sum, item) => sum + item.qty * item.price, 0);
  const taxAmount = (subtotal * taxRate) / 100;
  const grandTotal = Math.max(0, subtotal + taxAmount - discount);

  const pdfCurrency = profile.currency === '₹' ? 'Rs. ' : profile.currency;

  const saveToHistory = async () => {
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

    const record: InvoiceRecord = {
      ...(editingId ? { id: editingId } : {}),
      docType,
      docNumber,
      date,
      customerId: resolvedCustomerId,
      customerName: customerName.trim() || 'Walk-in Customer',
      customerPhone: customerPhone.trim(),
      paymentStatus: docType === 'INVOICE' ? paymentStatus : undefined,
      items,
      taxRate,
      discount,
      notes,
      grandTotal,
      createdAt: Date.now(),
    };

    const savedId = await db.invoices.put(record);
    if (typeof savedId === 'number') setEditingId(savedId);

    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const loadInvoice = (rec: InvoiceRecord) => {
    setEditingId(rec.id ?? null);
    setDocType(rec.docType);
    setDocNumber(rec.docNumber);
    setDate(rec.date);
    setPaymentStatus(rec.paymentStatus ?? 'PAID');
    setCustomerId(rec.customerId);
    setCustomerName(rec.customerName === 'Walk-in Customer' ? '' : rec.customerName);
    setCustomerPhone(rec.customerPhone);
    setItems(rec.items);
    setTaxRate(rec.taxRate);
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
    let y = 18;

    if (profile.logoDataUrl) {
      try {
        doc.addImage(profile.logoDataUrl, 'PNG', 14, 12, 22, 22);
      } catch {
        // Ignore invalid image formats
      }
    }

    const textX = profile.logoDataUrl ? 40 : 14;
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text(profile.name || 'My Store', textX, y);

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100);
    if (profile.address) doc.text(profile.address, textX, y + 6);
    if (profile.phone) doc.text(`Phone: ${profile.phone}`, textX, y + 11);
    if (profile.taxId) doc.text(`Tax ID: ${profile.taxId}`, textX, y + 16);

    doc.setTextColor(79, 70, 229);
    doc.setFontSize(20);
    doc.setFont('helvetica', 'bold');
    doc.text(docType, 196, 18, { align: 'right' });

    doc.setTextColor(60);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`No: ${docNumber}`, 196, 25, { align: 'right' });
    doc.text(`Date: ${date}`, 196, 31, { align: 'right' });
    if (docType === 'INVOICE') {
      doc.setFont('helvetica', 'bold');
      doc.text(`Status: ${paymentStatus}`, 196, 37, { align: 'right' });
    }

    y = 46;
    doc.setDrawColor(226, 232, 240);
    doc.line(14, y - 4, 196, y - 4);
    doc.setFont('helvetica', 'bold');
    doc.text('Bill To:', 14, y + 2);
    doc.setFont('helvetica', 'normal');
    doc.text(customerName || 'Walk-in Customer', 14, y + 8);
    if (customerPhone) doc.text(`Phone: ${customerPhone}`, 14, y + 14);

    autoTable(doc, {
      startY: y + 20,
      head: [['#', 'Item Description', 'Qty', 'Price', 'Total']],
      body: items.map((item, idx) => [
        idx + 1,
        item.name || 'Item',
        item.qty,
        `${pdfCurrency}${item.price.toFixed(2)}`,
        `${pdfCurrency}${(item.qty * item.price).toFixed(2)}`,
      ]),
      headStyles: { fillColor: [79, 70, 229] },
      styles: { fontSize: 9 },
      columnStyles: {
        0: { cellWidth: 12 },
        2: { halign: 'right', cellWidth: 20 },
        3: { halign: 'right', cellWidth: 32 },
        4: { halign: 'right', cellWidth: 35 },
      },
    });

    const finalY =
      ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 60) + 10;
    doc.setFontSize(10);
    doc.text(`Subtotal:`, 140, finalY);
    doc.text(`${pdfCurrency}${subtotal.toFixed(2)}`, 196, finalY, { align: 'right' });

    let nextY = finalY + 6;
    if (taxRate > 0) {
      doc.text(`Tax (${taxRate}%):`, 140, nextY);
      doc.text(`${pdfCurrency}${taxAmount.toFixed(2)}`, 196, nextY, { align: 'right' });
      nextY += 6;
    }
    if (discount > 0) {
      doc.text(`Discount:`, 140, nextY);
      doc.text(`-${pdfCurrency}${discount.toFixed(2)}`, 196, nextY, { align: 'right' });
      nextY += 6;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(`Grand Total:`, 140, nextY + 2);
    doc.text(`${pdfCurrency}${grandTotal.toFixed(2)}`, 196, nextY + 2, { align: 'right' });

    if (notes) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(100);
      doc.text(`Notes: ${notes}`, 14, nextY + 16);
    }

    doc.save(`${docType.toLowerCase()}-${docNumber}.pdf`);
  };

  return (
    <div className="space-y-6">
      {/* Header + Tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <FileText className="w-6 h-6 text-indigo-600" />
            Invoice & Customer Ledger
          </h1>
          <p className="text-sm text-slate-500">
            Create cash/credit bills, manage customers, and record credit receipts.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1 bg-slate-200/70 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab('billing')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition ${
              activeTab === 'billing' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-600'
            }`}
          >
            Invoice Maker
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ledger')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition ${
              activeTab === 'ledger' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-600'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" /> Customer Ledger
          </button>
        </div>
      </div>

      {activeTab === 'ledger' ? (
        <CustomerLedger initialCustomerId={ledgerCustomerId} />
      ) : (
        <>
          {/* Action Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={createNewInvoice}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg transition"
            >
              <FilePlus className="w-4 h-4 text-indigo-600" />
              Create New
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={saveToHistory}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold rounded-lg transition"
              >
                {savedNotice ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                {savedNotice ? 'Saved!' : editingId ? 'Update' : 'Save'}
              </button>
              <button
                type="button"
                onClick={generatePDF}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm transition"
              >
                <Download className="w-4 h-4" />
                Download PDF
              </button>
            </div>
          </div>

          <div className="bg-white p-5 md:p-6 rounded-xl border border-slate-200 shadow-sm space-y-6">
            {/* Document Type, Payment Mode & Meta */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Document Type
                </label>
                <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-lg">
                  {(['INVOICE', 'QUOTATION'] as const).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setDocType(type)}
                      className={`py-1.5 text-xs font-semibold rounded-md transition ${
                        docType === type ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>

              {docType === 'INVOICE' && (
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Payment Mode
                  </label>
                  <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setPaymentStatus('PAID')}
                      className={`py-1.5 text-xs font-semibold rounded-md transition ${
                        paymentStatus === 'PAID'
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      PAID
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentStatus('CREDIT')}
                      className={`py-1.5 text-xs font-semibold rounded-md transition ${
                        paymentStatus === 'CREDIT'
                          ? 'bg-red-600 text-white shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      CREDIT
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Document No.
                </label>
                <input
                  type="text"
                  value={docNumber}
                  onChange={(e) => setDocNumber(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Date</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
            </div>

            {/* Customer Box with Create & Select */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
              <div className="relative">
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-slate-500">
                    Customer Name {paymentStatus === 'CREDIT' && <span className="text-red-500">*</span>}
                  </label>
                  {customerId && (
                    <button
                      type="button"
                      onClick={() => openCustomerLedger(customerId)}
                      className="text-[11px] font-semibold text-indigo-600 hover:underline"
                    >
                      View Ledger / Put Receipt →
                    </button>
                  )}
                </div>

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
                  placeholder="Type to search or create customer..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />

                {showCustomerMenu && (matchingCustomers.length > 0 || customerName.trim()) && (
                  <div className="absolute z-20 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-52 overflow-y-auto">
                    {matchingCustomers.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onMouseDown={() => handleSelectCustomer(c)}
                        className="w-full text-left px-3 py-2 text-sm hover:bg-indigo-50 flex justify-between items-center"
                      >
                        <span className="font-medium text-slate-800">{c.name}</span>
                        <span className="text-xs text-slate-400">{c.phone}</span>
                      </button>
                    ))}
                    {customerName.trim() && !exactCustomerMatch && (
                      <button
                        type="button"
                        onMouseDown={handleCreateCustomerFromBox}
                        className="w-full text-left px-3 py-2.5 text-xs font-semibold text-indigo-600 bg-indigo-50/70 hover:bg-indigo-100 flex items-center gap-1.5 border-t border-slate-100"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        Create Customer "{customerName.trim()}"
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Customer Phone (Optional)
                </label>
                <input
                  type="text"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
            </div>

            {paymentStatus === 'CREDIT' && docType === 'INVOICE' && (
              <div className="p-3 bg-amber-50 border border-amber-200/70 rounded-lg text-xs text-amber-800 flex flex-wrap items-center justify-between gap-2">
                <span>
                  This <strong>Credit Bill</strong> will be posted to{' '}
                  <strong>{customerName.trim() || 'the customer'}</strong>'s Ledger when you click{' '}
                  <strong>Save</strong>.
                </span>
                {customerId && (
                  <button
                    type="button"
                    onClick={() => openCustomerLedger(customerId)}
                    className="font-bold text-indigo-700 underline"
                  >
                    Put Receipt Now
                  </button>
                )}
              </div>
            )}

            {/* Line Items */}
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-700">Items</h2>
                <button
                  type="button"
                  onClick={addItem}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  <Plus className="w-4 h-4" /> Add Item
                </button>
              </div>

              <div className="space-y-2">
                {items.map((item) => (
                  <div key={item.id} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      placeholder="Item name"
                      value={item.name}
                      onChange={(e) => updateItem(item.id, 'name', e.target.value)}
                      className="col-span-5 md:col-span-6 px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                    <input
                      type="number"
                      min={1}
                      placeholder="Qty"
                      value={item.qty}
                      onChange={(e) => updateItem(item.id, 'qty', Number(e.target.value))}
                      className="col-span-2 px-2 py-2 border border-slate-300 rounded-lg text-sm text-right"
                    />
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      placeholder="Price"
                      value={item.price}
                      onChange={(e) => updateItem(item.id, 'price', Number(e.target.value))}
                      className="col-span-3 px-2 py-2 border border-slate-300 rounded-lg text-sm text-right"
                    />
                    <div className="col-span-2 md:col-span-1 flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        className="p-2 text-slate-400 hover:text-red-500"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Totals & Notes */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-100">
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Notes / Terms
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="bg-slate-50 p-4 rounded-xl space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-600">Subtotal</span>
                  <span className="font-medium">
                    {profile.currency}
                    {subtotal.toFixed(2)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-600">Tax (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={taxRate}
                    onChange={(e) => setTaxRate(Number(e.target.value))}
                    className="w-24 px-2 py-1 border border-slate-300 rounded bg-white text-right"
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-600">Discount ({profile.currency.trim()})</span>
                  <input
                    type="number"
                    min={0}
                    value={discount}
                    onChange={(e) => setDiscount(Number(e.target.value))}
                    className="w-24 px-2 py-1 border border-slate-300 rounded bg-white text-right"
                  />
                </div>

                <div className="flex justify-between pt-3 border-t border-slate-200 text-base font-bold text-slate-900">
                  <span>Grand Total</span>
                  <span className="text-indigo-600">
                    {profile.currency}
                    {grandTotal.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Saved Invoices History + Search by Name */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                <History className="w-4 h-4 text-indigo-600" />
                Saved Invoices & Quotations ({filteredInvoices.length})
              </h2>

              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search by name or bill no..."
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 border border-slate-300 rounded-lg text-xs"
                />
              </div>
            </div>

            {filteredInvoices.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No matching bills found.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredInvoices.map((rec) => (
                  <div
                    key={rec.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-sm"
                  >
                    <div>
                      <div className="font-semibold text-slate-800 flex items-center gap-2">
                        <span>
                          {rec.docNumber} — {rec.customerName}
                        </span>
                        {rec.paymentStatus === 'CREDIT' && (
                          <span className="px-2 py-0.5 text-[10px] font-bold bg-red-100 text-red-700 rounded-full">
                            CREDIT
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500">
                        {rec.docType} • {rec.date} • {profile.currency}
                        {rec.grandTotal.toFixed(2)}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {rec.customerId && (
                        <button
                          type="button"
                          onClick={() => openCustomerLedger(rec.customerId)}
                          className="px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-md"
                        >
                          Ledger
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => loadInvoice(rec)}
                        className="px-3 py-1 text-xs font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-md"
                      >
                        Load
                      </button>
                      <button
                        type="button"
                        onClick={() => rec.id && db.invoices.delete(rec.id)}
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
        </>
      )}
    </div>
  );
}