import { useState, useMemo } from 'react';
import { Search, Receipt, Download, Copy, Check, Trash2, UserPlus } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type CustomerRecord } from '../db/db';
import { useShopProfile } from '../hooks/useShopProfile';

interface LedgerRow {
  key: string;
  id?: number;
  type: 'BILL' | 'RECEIPT';
  date: string;
  refNo: string;
  particulars: string;
  debit: number;
  credit: number;
  balance: number;
  createdAt: number;
}

interface Props {
  initialCustomerId?: number | null;
}

export default function CustomerLedger({ initialCustomerId = null }: Props) {
  const { profile } = useShopProfile();
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(initialCustomerId);
  const [copied, setCopied] = useState(false);

  // Quick Add Customer
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');

  // Receipt Form
  const [receiptDate, setReceiptDate] = useState(new Date().toISOString().split('T')[0]);
  const [receiptAmount, setReceiptAmount] = useState<number>(0);
  const [receiptMode, setReceiptMode] = useState<'CASH' | 'UPI' | 'BANK'>('CASH');
  const [receiptNote, setReceiptNote] = useState('');

  const customers = useLiveQuery(() => db.customers.orderBy('name').toArray()) ?? [];
  const allInvoices = useLiveQuery(() => db.invoices.toArray()) ?? [];
  const allReceipts = useLiveQuery(() => db.receipts.toArray()) ?? [];

  // Calculate balance for every customer
  const customerBalances = useMemo(() => {
    const map = new Map<number, { debit: number; credit: number; balance: number }>();
    for (const c of customers) {
      if (c.id) map.set(c.id, { debit: 0, credit: 0, balance: 0 });
    }
    for (const inv of allInvoices) {
      if (inv.docType === 'INVOICE' && inv.paymentStatus === 'CREDIT' && inv.customerId) {
        const cur = map.get(inv.customerId);
        if (cur) cur.debit += inv.grandTotal;
      }
    }
    for (const rec of allReceipts) {
      const cur = map.get(rec.customerId);
      if (cur) cur.credit += rec.amount;
    }
    for (const [id, val] of map.entries()) {
      map.set(id, { ...val, balance: val.debit - val.credit });
    }
    return map;
  }, [customers, allInvoices, allReceipts]);

  const filteredCustomers = customers.filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.phone.toLowerCase().includes(search.toLowerCase())
  );

  const selectedCustomer: CustomerRecord | undefined = customers.find((c) => c.id === selectedId);

  // Build chronological ledger sheet for selected customer
  const ledgerRows = useMemo<LedgerRow[]>(() => {
    if (!selectedCustomer?.id) return [];

    const raw: Omit<LedgerRow, 'balance'>[] = [];

    for (const inv of allInvoices) {
      if (
        inv.docType === 'INVOICE' &&
        inv.paymentStatus === 'CREDIT' &&
        inv.customerId === selectedCustomer.id
      ) {
        raw.push({
          key: `bill-${inv.id}`,
          id: inv.id,
          type: 'BILL',
          date: inv.date,
          refNo: inv.docNumber,
          particulars: `Credit Invoice (${inv.items.length} items)`,
          debit: inv.grandTotal,
          credit: 0,
          createdAt: inv.createdAt,
        });
      }
    }

    for (const rec of allReceipts) {
      if (rec.customerId === selectedCustomer.id) {
        raw.push({
          key: `rcpt-${rec.id}`,
          id: rec.id,
          type: 'RECEIPT',
          date: rec.date,
          refNo: rec.receiptNo,
          particulars: `Receipt (${rec.mode})${rec.note ? ` — ${rec.note}` : ''}`,
          debit: 0,
          credit: rec.amount,
          createdAt: rec.createdAt,
        });
      }
    }

    raw.sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);

    let running = 0;
    return raw.map((row) => {
      running += row.debit - row.credit;
      return { ...row, balance: running };
    });
  }, [selectedCustomer, allInvoices, allReceipts]);

  const summary = selectedCustomer?.id
    ? customerBalances.get(selectedCustomer.id) ?? { debit: 0, credit: 0, balance: 0 }
    : { debit: 0, credit: 0, balance: 0 };

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const id = await db.customers.add({
      name: newName.trim(),
      phone: newPhone.trim(),
      createdAt: Date.now(),
    });
    setNewName('');
    setNewPhone('');
    if (typeof id === 'number') setSelectedId(id);
  };

  const handlePutReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer?.id || receiptAmount <= 0) return;

    await db.receipts.add({
      customerId: selectedCustomer.id,
      customerName: selectedCustomer.name,
      receiptNo: `RCPT-${Math.floor(1000 + Math.random() * 9000)}`,
      date: receiptDate,
      amount: receiptAmount,
      mode: receiptMode,
      note: receiptNote.trim(),
      createdAt: Date.now(),
    });

    setReceiptAmount(0);
    setReceiptNote('');
  };

  const pdfCurrency = profile.currency === '₹' ? 'Rs. ' : profile.currency;

  const downloadLedgerPDF = () => {
    if (!selectedCustomer) return;
    const doc = new jsPDF();

    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text(`${profile.name || 'My Store'} - Customer Ledger`, 14, 18);

    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Customer: ${selectedCustomer.name}`, 14, 26);
    if (selectedCustomer.phone) doc.text(`Phone: ${selectedCustomer.phone}`, 14, 32);
    doc.text(`Generated: ${new Date().toISOString().split('T')[0]}`, 196, 26, { align: 'right' });

    autoTable(doc, {
      startY: 38,
      head: [['Date', 'Ref No.', 'Particulars', 'Debit (Bill)', 'Credit (Paid)', 'Balance']],
      body: ledgerRows.map((r) => [
        r.date,
        r.refNo,
        r.particulars,
        r.debit > 0 ? `${pdfCurrency}${r.debit.toFixed(2)}` : '-',
        r.credit > 0 ? `${pdfCurrency}${r.credit.toFixed(2)}` : '-',
        `${pdfCurrency}${r.balance.toFixed(2)}`,
      ]),
      headStyles: { fillColor: [79, 70, 229] },
      styles: { fontSize: 8.5 },
      columnStyles: {
        3: { halign: 'right' },
        4: { halign: 'right' },
        5: { halign: 'right', fontStyle: 'bold' },
      },
    });

    const finalY =
      ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 60) + 10;
    doc.setFontSize(10);
    doc.text(`Total Credit Bills: ${pdfCurrency}${summary.debit.toFixed(2)}`, 14, finalY);
    doc.text(`Total Receipts: ${pdfCurrency}${summary.credit.toFixed(2)}`, 14, finalY + 6);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(`Closing Balance Due: ${pdfCurrency}${summary.balance.toFixed(2)}`, 14, finalY + 14);

    doc.save(`ledger-${selectedCustomer.name.toLowerCase().replace(/\s+/g, '-')}.pdf`);
  };

  const copyWhatsAppStatement = async () => {
    if (!selectedCustomer) return;
    const lines = [
      `*${profile.name || 'My Store'} — Account Statement*`,
      `Customer: ${selectedCustomer.name}`,
      `Total Credit Bills: ${profile.currency}${summary.debit.toFixed(2)}`,
      `Total Paid: ${profile.currency}${summary.credit.toFixed(2)}`,
      `*Balance Due: ${profile.currency}${summary.balance.toFixed(2)}*`,
      '',
      'Recent Entries:',
      ...ledgerRows
        .slice(-10)
        .map(
          (r) =>
            `${r.date} | ${r.refNo} | ${
              r.debit > 0
                ? `Bill +${profile.currency}${r.debit.toFixed(2)}`
                : `Paid -${profile.currency}${r.credit.toFixed(2)}`
            } | Bal: ${profile.currency}${r.balance.toFixed(2)}`
        ),
    ];
    await navigator.clipboard.writeText(lines.join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Customer List & Quick Create */}
      <div className="lg:col-span-4 space-y-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search customer..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>

          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {filteredCustomers.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No customers yet.</p>
            ) : (
              filteredCustomers.map((c) => {
                const bal = c.id ? customerBalances.get(c.id)?.balance ?? 0 : 0;
                const active = selectedId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => c.id && setSelectedId(c.id)}
                    className={`w-full text-left py-2.5 px-2.5 rounded-lg flex items-center justify-between transition ${
                      active ? 'bg-indigo-50 text-indigo-700' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-sm truncate">{c.name}</div>
                      {c.phone && <div className="text-xs text-slate-500">{c.phone}</div>}
                    </div>
                    <div
                      className={`text-xs font-bold whitespace-nowrap ml-2 ${
                        bal > 0 ? 'text-red-600' : 'text-emerald-600'
                      }`}
                    >
                      {profile.currency}
                      {bal.toFixed(2)}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Quick Add Customer */}
        <form
          onSubmit={handleAddCustomer}
          className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-2.5"
        >
          <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
            <UserPlus className="w-4 h-4 text-indigo-600" /> Add New Customer
          </div>
          <input
            type="text"
            placeholder="Customer Name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            required
          />
          <input
            type="text"
            placeholder="Phone (Optional)"
            value={newPhone}
            onChange={(e) => setNewPhone(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
          <button
            type="submit"
            className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition"
          >
            Create Customer
          </button>
        </form>
      </div>

      {/* Right: Ledger Sheet + Receipt Entry */}
      <div className="lg:col-span-8 space-y-4">
        {!selectedCustomer ? (
          <div className="bg-white p-10 rounded-xl border border-slate-200 shadow-sm text-center text-slate-500 text-sm">
            Select a customer on the left to view their ledger sheet and record credit receipts.
          </div>
        ) : (
          <>
            {/* Header & Summary */}
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{selectedCustomer.name}</h2>
                  {selectedCustomer.phone && (
                    <p className="text-xs text-slate-500">{selectedCustomer.phone}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={copyWhatsAppStatement}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied!' : 'WhatsApp'}
                  </button>
                  <button
                    type="button"
                    onClick={downloadLedgerPDF}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
                  >
                    <Download className="w-3.5 h-3.5" /> Ledger PDF
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="bg-slate-50 p-3 rounded-lg">
                  <div className="text-[11px] text-slate-500">Total Credit Bills</div>
                  <div className="text-base font-bold text-slate-900">
                    {profile.currency}
                    {summary.debit.toFixed(2)}
                  </div>
                </div>
                <div className="bg-emerald-50 p-3 rounded-lg">
                  <div className="text-[11px] text-emerald-700">Total Receipts</div>
                  <div className="text-base font-bold text-emerald-700">
                    {profile.currency}
                    {summary.credit.toFixed(2)}
                  </div>
                </div>
                <div className={`p-3 rounded-lg ${summary.balance > 0 ? 'bg-red-50' : 'bg-emerald-50'}`}>
                  <div className="text-[11px] text-slate-600">Balance Due</div>
                  <div
                    className={`text-base font-bold ${
                      summary.balance > 0 ? 'text-red-600' : 'text-emerald-700'
                    }`}
                  >
                    {profile.currency}
                    {summary.balance.toFixed(2)}
                  </div>
                </div>
              </div>
            </div>

            {/* Put Receipt Form */}
            <form
              onSubmit={handlePutReceipt}
              className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3"
            >
              <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
                <Receipt className="w-4 h-4 text-emerald-600" />
                Put Payment Receipt (Against Credit)
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <input
                  type="date"
                  value={receiptDate}
                  onChange={(e) => setReceiptDate(e.target.value)}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  required
                />
                <input
                  type="number"
                  min={0.01}
                  step="0.01"
                  placeholder="Amount"
                  value={receiptAmount || ''}
                  onChange={(e) => setReceiptAmount(Number(e.target.value))}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm font-semibold"
                  required
                />
                <select
                  value={receiptMode}
                  onChange={(e) => setReceiptMode(e.target.value as 'CASH' | 'UPI' | 'BANK')}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                >
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="BANK">Bank Transfer</option>
                </select>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-lg transition"
                >
                  Save Receipt
                </button>
              </div>
              <input
                type="text"
                placeholder="Note (Optional, e.g. Part payment for INV-1024)"
                value={receiptNote}
                onChange={(e) => setReceiptNote(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
              />
            </form>

            {/* Ledger Table */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Ref / Particulars</th>
                    <th className="px-4 py-3 text-right">Debit (Bill)</th>
                    <th className="px-4 py-3 text-right">Credit (Paid)</th>
                    <th className="px-4 py-3 text-right">Balance</th>
                    <th className="px-2 py-3"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ledgerRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-400">
                        No credit bills or receipts recorded for this customer yet.
                      </td>
                    </tr>
                  ) : (
                    ledgerRows.map((row) => (
                      <tr key={row.key} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 whitespace-nowrap text-xs text-slate-600">
                          {row.date}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-slate-800 text-xs">{row.refNo}</div>
                          <div className="text-[11px] text-slate-500">{row.particulars}</div>
                        </td>
                        <td className="px-4 py-2.5 text-right font-medium text-red-600 whitespace-nowrap">
                          {row.debit > 0 ? `${profile.currency}${row.debit.toFixed(2)}` : '-'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-medium text-emerald-600 whitespace-nowrap">
                          {row.credit > 0 ? `${profile.currency}${row.credit.toFixed(2)}` : '-'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold text-slate-900 whitespace-nowrap">
                          {profile.currency}
                          {row.balance.toFixed(2)}
                        </td>
                        <td className="px-2 py-2.5 text-right">
                          {row.type === 'RECEIPT' && row.id && (
                            <button
                              type="button"
                              onClick={() => row.id && db.receipts.delete(row.id)}
                              title="Delete receipt"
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
  );
}