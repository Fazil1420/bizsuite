import { useState } from 'react';
import {
  ShoppingCart,
  Package,
  Plus,
  Trash2,
  Save,
  Check,
  UserPlus,
  Search,
  FilePlus,
} from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type InvoiceLineItem, type SupplierRecord, type TaxType } from '../db/db';
import { useShopProfile } from '../hooks/useShopProfile';
import { useTaxRates, calcTaxBreakdown } from '../hooks/useTaxRates';

const makeBillNo = () => `PUR-${Math.floor(1000 + Math.random() * 9000)}`;

export default function PurchaseStock() {
  const { profile } = useShopProfile();
  const { rates, addTaxRate } = useTaxRates();
  const [activeTab, setActiveTab] = useState<'purchase' | 'stock'>('purchase');

  // Purchase Form State
  const [billNo, setBillNo] = useState(makeBillNo);
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [paymentStatus, setPaymentStatus] = useState<'PAID' | 'CREDIT'>('PAID');
  const [taxType, setTaxType] = useState<TaxType>('GST');
  const [customTaxInput, setCustomTaxInput] = useState('');

  const [supplierId, setSupplierId] = useState<number | undefined>(undefined);
  const [supplierName, setSupplierName] = useState('');
  const [supplierPhone, setSupplierPhone] = useState('');
  const [showSupplierMenu, setShowSupplierMenu] = useState(false);
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<InvoiceLineItem[]>([
    { id: crypto.randomUUID(), name: '', qty: 1, price: 0, taxRate: 0 },
  ]);
  const [savedNotice, setSavedNotice] = useState(false);

  // Stock Form & Search State
  const [stockSearch, setStockSearch] = useState('');
  const [newProdName, setNewProdName] = useState('');
  const [newProdUnit, setNewProdUnit] = useState('pcs');
  const [newProdCost, setNewProdCost] = useState<number>(0);
  const [newProdQty, setNewProdQty] = useState<number>(0);
  const [newProdTax, setNewProdTax] = useState<number>(0);
  const [mergeFromId, setMergeFromId] = useState<string>('');
  const [mergeIntoId, setMergeIntoId] = useState<string>('');

  const suppliers = useLiveQuery(() => db.suppliers.orderBy('name').toArray()) ?? [];
  const products = useLiveQuery(() => db.products.orderBy('name').toArray()) ?? [];

  const matchingSuppliers = suppliers.filter((s) =>
    s.name.toLowerCase().includes(supplierName.trim().toLowerCase())
  );
  const exactSupplierMatch = suppliers.find(
    (s) => s.name.toLowerCase() === supplierName.trim().toLowerCase()
  );

  const filteredProducts = products.filter((p) =>
    p.name.toLowerCase().includes(stockSearch.toLowerCase())
  );

  const totalStockValue = products.reduce((sum, p) => sum + p.stockQty * p.costPrice, 0);
  const taxCalc = calcTaxBreakdown(items, taxType, 0);

  const resetPurchase = () => {
    setBillNo(makeBillNo());
    setDate(new Date().toISOString().split('T')[0]);
    setPaymentStatus('PAID');
    setTaxType('GST');
    setSupplierId(undefined);
    setSupplierName('');
    setSupplierPhone('');
    setNotes('');
    setItems([{ id: crypto.randomUUID(), name: '', qty: 1, price: 0, taxRate: 0 }]);
  };

  const handleAddCustomTax = () => {
    const val = parseFloat(customTaxInput);
    if (!Number.isNaN(val) && val >= 0 && val <= 100) {
      addTaxRate(val);
      setCustomTaxInput('');
    }
  };

  const handleSelectSupplier = (s: SupplierRecord) => {
    setSupplierId(s.id);
    setSupplierName(s.name);
    setSupplierPhone(s.phone);
    setShowSupplierMenu(false);
  };

  const handleCreateSupplier = async () => {
    const trimmed = supplierName.trim();
    if (!trimmed) return;
    const id = await db.suppliers.add({
      name: trimmed,
      phone: supplierPhone.trim(),
      createdAt: Date.now(),
    });
    if (typeof id === 'number') setSupplierId(id);
    setShowSupplierMenu(false);
  };

  const addItem = () => {
    setItems([...items, { id: crypto.randomUUID(), name: '', qty: 1, price: 0, taxRate: 0 }]);
  };

  const removeItem = (id: string) => {
    if (items.length === 1) return;
    setItems(items.filter((i) => i.id !== id));
  };

  const updateItem = (id: string, field: keyof InvoiceLineItem, value: string | number) => {
    setItems(items.map((i) => (i.id === id ? { ...i, [field]: value } : i)));
  };

  const handleItemNameChange = (id: string, value: string) => {
    const matchedProd = products.find((p) => p.name.toLowerCase() === value.trim().toLowerCase());
    setItems((prev) =>
      prev.map((i) =>
        i.id === id
          ? {
              ...i,
              name: value,
              ...(matchedProd
                ? {
                    price: i.price || matchedProd.costPrice,
                    taxRate: matchedProd.taxRate ?? i.taxRate ?? 0,
                  }
                : {}),
            }
          : i
      )
    );
  };

  const handleSavePurchase = async () => {
    const validItems = items.filter((i) => i.name.trim() && i.qty > 0);
    if (validItems.length === 0) return;

    let resolvedSupplierId = supplierId;
    if (!resolvedSupplierId && supplierName.trim()) {
      const existing = suppliers.find(
        (s) => s.name.toLowerCase() === supplierName.trim().toLowerCase()
      );
      if (existing?.id) {
        resolvedSupplierId = existing.id;
      } else {
        const newId = await db.suppliers.add({
          name: supplierName.trim(),
          phone: supplierPhone.trim(),
          createdAt: Date.now(),
        });
        if (typeof newId === 'number') resolvedSupplierId = newId;
      }
    }

    const breakdown = calcTaxBreakdown(validItems, taxType, 0);

    await db.transaction('rw', [db.purchases, db.products], async () => {
      await db.purchases.add({
        billNo,
        date,
        supplierId: resolvedSupplierId,
        supplierName: supplierName.trim() || 'Local Supplier',
        supplierPhone: supplierPhone.trim(),
        paymentStatus,
        taxType,
        items: validItems,
        taxableTotal: breakdown.subtotal,
        cgstTotal: breakdown.cgst,
        sgstTotal: breakdown.sgst,
        igstTotal: breakdown.igst,
        notes,
        grandTotal: breakdown.grandTotal,
        createdAt: Date.now(),
      });

      // Auto-update stock & save item's GST rate for Invoice Maker
      const allProds = await db.products.toArray();
      for (const item of validItems) {
        const itemTax = taxType === 'UNREGISTERED' ? 0 : item.taxRate ?? 0;
        const match = allProds.find(
          (p) => p.name.toLowerCase() === item.name.trim().toLowerCase()
        );
        if (match?.id) {
          await db.products.update(match.id, {
            stockQty: match.stockQty + item.qty,
            costPrice: item.price > 0 ? item.price : match.costPrice,
            taxRate: itemTax,
            updatedAt: Date.now(),
          });
        } else {
          await db.products.add({
            name: item.name.trim(),
            unit: 'pcs',
            costPrice: item.price,
            sellPrice: item.price,
            stockQty: item.qty,
            taxRate: itemTax,
            updatedAt: Date.now(),
          });
        }
      }
    });

    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
    resetPurchase();
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProdName.trim()) return;
    await db.products.add({
      name: newProdName.trim(),
      unit: newProdUnit.trim() || 'pcs',
      costPrice: newProdCost,
      sellPrice: newProdCost,
      stockQty: newProdQty,
      taxRate: newProdTax,
      updatedAt: Date.now(),
    });
    setNewProdName('');
    setNewProdCost(0);
    setNewProdQty(0);
    setNewProdTax(0);
  };

  const adjustStock = async (id: number, currentQty: number, delta: number) => {
    await db.products.update(id, {
      stockQty: Math.max(0, currentQty + delta),
      updatedAt: Date.now(),
    });
  };

  const handleMergeStock = async () => {
    const fromId = Number(mergeFromId);
    const intoId = Number(mergeIntoId);
    if (!fromId || !intoId || fromId === intoId) return;

    const fromProd = products.find((p) => p.id === fromId);
    const intoProd = products.find((p) => p.id === intoId);
    if (!fromProd || !intoProd) return;

    const ok = window.confirm(
      `Merge "${fromProd.name}" (${fromProd.stockQty}) into "${intoProd.name}" (${intoProd.stockQty})? "${fromProd.name}" will be deleted.`
    );
    if (!ok) return;

    await db.transaction('rw', [db.products], async () => {
      await db.products.update(intoId, {
        stockQty: intoProd.stockQty + fromProd.stockQty,
        updatedAt: Date.now(),
      });
      await db.products.delete(fromId);
    });

    setMergeFromId('');
    setMergeIntoId('');
  };

  return (
    <div className="space-y-6">
      {/* Header + Tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <ShoppingCart className="w-6 h-6 text-indigo-600" />
            Local Purchase & Stock
          </h1>
          <p className="text-sm text-slate-500">
            Record GST / IGST / Unregistered purchases and auto-update stock &amp; item tax rates.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1 bg-slate-200/70 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab('purchase')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition ${
              activeTab === 'purchase' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-600'
            }`}
          >
            Local Purchase
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('stock')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition ${
              activeTab === 'stock' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-600'
            }`}
          >
            <Package className="w-3.5 h-3.5" /> Stock ({products.length})
          </button>
        </div>
      </div>

      {activeTab === 'purchase' ? (
        <div className="bg-white p-5 md:p-6 rounded-xl border border-slate-200 shadow-sm space-y-5">
          {/* Top Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={resetPurchase}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg"
            >
              <FilePlus className="w-3.5 h-3.5" /> New Purchase
            </button>
            <button
              type="button"
              onClick={handleSavePurchase}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm"
            >
              {savedNotice ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
              {savedNotice ? 'Saved & Stock Updated!' : 'Save Purchase'}
            </button>
          </div>

          {/* Payment Mode, Tax Type, Bill No, Date */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Payment Mode</label>
              <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-lg">
                <button
                  type="button"
                  onClick={() => setPaymentStatus('PAID')}
                  className={`py-1.5 text-xs font-semibold rounded-md transition ${
                    paymentStatus === 'PAID' ? 'bg-emerald-600 text-white' : 'text-slate-600'
                  }`}
                >
                  PAID
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentStatus('CREDIT')}
                  className={`py-1.5 text-xs font-semibold rounded-md transition ${
                    paymentStatus === 'CREDIT' ? 'bg-red-600 text-white' : 'text-slate-600'
                  }`}
                >
                  CREDIT
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Tax Type (India)
              </label>
              <select
                value={taxType}
                onChange={(e) => setTaxType(e.target.value as TaxType)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white font-medium"
              >
                <option value="GST">GST (CGST + SGST)</option>
                <option value="IGST">IGST (Inter-state)</option>
                <option value="UNREGISTERED">Unregistered (No Tax)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Bill / Ref No.</label>
              <input
                type="text"
                value={billNo}
                onChange={(e) => setBillNo(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Purchase Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
          </div>

          {/* Supplier Box */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div className="relative">
              <label className="block text-xs font-medium text-slate-500 mb-1">Supplier Name</label>
              <input
                type="text"
                value={supplierName}
                onFocus={() => setShowSupplierMenu(true)}
                onBlur={() => setTimeout(() => setShowSupplierMenu(false), 180)}
                onChange={(e) => {
                  setSupplierName(e.target.value);
                  setSupplierId(undefined);
                  setShowSupplierMenu(true);
                }}
                placeholder="Type to search or create supplier..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
              {showSupplierMenu && (matchingSuppliers.length > 0 || supplierName.trim()) && (
                <div className="absolute z-20 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                  {matchingSuppliers.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onMouseDown={() => handleSelectSupplier(s)}
                      className="w-full text-left px-3 py-2 text-sm hover:bg-indigo-50 flex justify-between"
                    >
                      <span className="font-medium text-slate-800">{s.name}</span>
                      <span className="text-xs text-slate-400">{s.phone}</span>
                    </button>
                  ))}
                  {supplierName.trim() && !exactSupplierMatch && (
                    <button
                      type="button"
                      onMouseDown={handleCreateSupplier}
                      className="w-full text-left px-3 py-2 text-xs font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 flex items-center gap-1.5 border-t"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      Create Supplier &quot;{supplierName.trim()}&quot;
                    </button>
                  )}
                </div>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Supplier Phone</label>
              <input
                type="text"
                value={supplierPhone}
                onChange={(e) => setSupplierPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
          </div>

          {/* Items + Inline Add GST Slab */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-700">
                Purchased Items (Auto-adds to Stock &amp; Tax Rate)
              </h2>

              <div className="flex items-center gap-2">
                {taxType !== 'UNREGISTERED' && (
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      placeholder="New GST %"
                      value={customTaxInput}
                      onChange={(e) => setCustomTaxInput(e.target.value)}
                      className="w-24 px-2 py-1 border border-slate-300 rounded-lg text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomTax}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg"
                    >
                      + Add Slab
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={addItem}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600"
                >
                  <Plus className="w-4 h-4" /> Add Item
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {items.map((item) => (
                <div key={item.id} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    list="stock-product-names"
                    placeholder="Item name"
                    value={item.name}
                    onChange={(e) => handleItemNameChange(item.id, e.target.value)}
                    className="col-span-4 md:col-span-5 px-3 py-2 border border-slate-300 rounded-lg text-sm"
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
                    placeholder="Cost"
                    value={item.price}
                    onChange={(e) => updateItem(item.id, 'price', Number(e.target.value))}
                    className="col-span-3 md:col-span-2 px-2 py-2 border border-slate-300 rounded-lg text-sm text-right"
                  />
                  <select
                    disabled={taxType === 'UNREGISTERED'}
                    value={taxType === 'UNREGISTERED' ? 0 : item.taxRate ?? 0}
                    onChange={(e) => updateItem(item.id, 'taxRate', Number(e.target.value))}
                    className="col-span-2 px-2 py-2 border border-slate-300 rounded-lg text-xs bg-white disabled:bg-slate-100"
                  >
                    {rates.map((r) => (
                      <option key={r} value={r}>
                        {r}% {taxType === 'IGST' ? 'IGST' : 'GST'}
                      </option>
                    ))}
                  </select>
                  <div className="col-span-1 flex justify-end">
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
              <datalist id="stock-product-names">
                {products.map((p) => (
                  <option key={p.id} value={p.name} />
                ))}
              </datalist>
            </div>
          </div>

          {/* Totals & Notes */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-100">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Notes</label>
              <input
                type="text"
                placeholder="Notes (Optional)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <div className="bg-slate-50 p-4 rounded-xl space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">Taxable Value</span>
                <span className="font-medium">
                  {profile.currency}{taxCalc.subtotal.toFixed(2)}
                </span>
              </div>
              {taxType === 'GST' && (
                <>
                  <div className="flex justify-between text-xs text-slate-600">
                    <span>CGST</span>
                    <span>{profile.currency}{taxCalc.cgst.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-xs text-slate-600">
                    <span>SGST</span>
                    <span>{profile.currency}{taxCalc.sgst.toFixed(2)}</span>
                  </div>
                </>
              )}
              {taxType === 'IGST' && (
                <div className="flex justify-between text-xs text-slate-600">
                  <span>IGST</span>
                  <span>{profile.currency}{taxCalc.igst.toFixed(2)}</span>
                </div>
              )}
              {taxType === 'UNREGISTERED' && (
                <div className="text-xs text-slate-400">Unregistered Dealer — 0% Tax</div>
              )}
              <div className="flex justify-between pt-2 border-t border-slate-200 text-base font-bold text-slate-900">
                <span>Grand Total</span>
                <span className="text-indigo-600">
                  {profile.currency}{taxCalc.grandTotal.toFixed(2)}
                </span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Quick Add Product */}
          <form
            onSubmit={handleAddProduct}
            className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3"
          >
            <h2 className="text-sm font-semibold text-slate-700">Add / Open Stock Item</h2>
            <div className="grid grid-cols-2 md:grid-cols-7 gap-2.5">
              <input
                type="text"
                placeholder="Product Name"
                value={newProdName}
                onChange={(e) => setNewProdName(e.target.value)}
                className="col-span-2 px-3 py-2 border border-slate-300 rounded-lg text-sm"
                required
              />
              <input
                type="text"
                placeholder="Unit (pcs/kg)"
                value={newProdUnit}
                onChange={(e) => setNewProdUnit(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
              <input
                type="number"
                min={0}
                step="0.01"
                placeholder="Cost Price"
                value={newProdCost || ''}
                onChange={(e) => setNewProdCost(Number(e.target.value))}
                className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
              <select
                value={newProdTax}
                onChange={(e) => setNewProdTax(Number(e.target.value))}
                className="px-2 py-2 border border-slate-300 rounded-lg text-xs bg-white"
              >
                {rates.map((r) => (
                  <option key={r} value={r}>
                    {r}% GST
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={0}
                placeholder="Opening Qty"
                value={newProdQty || ''}
                onChange={(e) => setNewProdQty(Number(e.target.value))}
                className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg"
              >
                Add Stock
              </button>
            </div>
          </form>

          {/* Merge Duplicate Inventory */}
          {products.length >= 2 && (
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-semibold text-slate-700">Merge Stock:</span>
              <select
                value={mergeFromId}
                onChange={(e) => setMergeFromId(e.target.value)}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
              >
                <option value="">Select duplicate (will delete)...</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.stockQty} {p.unit})
                  </option>
                ))}
              </select>
              <span className="text-xs text-slate-400">into</span>
              <select
                value={mergeIntoId}
                onChange={(e) => setMergeIntoId(e.target.value)}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
              >
                <option value="">Select main item (keeps name)...</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.stockQty} {p.unit})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleMergeStock}
                disabled={!mergeFromId || !mergeIntoId || mergeFromId === mergeIntoId}
                className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white text-xs font-semibold rounded-lg"
              >
                Merge
              </button>
            </div>
          )}

          {/* Stock List */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-700">
                  Current Stock ({filteredProducts.length} items)
                </h2>
                <p className="text-xs text-slate-500">
                  Total Stock Value:{' '}
                  <strong>
                    {profile.currency}{totalStockValue.toFixed(2)}
                  </strong>
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search item name..."
                  value={stockSearch}
                  onChange={(e) => setStockSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 border border-slate-300 rounded-lg text-xs"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b text-xs text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5">Item</th>
                    <th className="px-3 py-2.5 text-right">GST %</th>
                    <th className="px-3 py-2.5 text-right">Cost</th>
                    <th className="px-3 py-2.5 text-right">Stock Qty</th>
                    <th className="px-3 py-2.5 text-right">Value</th>
                    <th className="px-3 py-2.5 text-right">Adjust</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProducts.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2.5 font-medium text-slate-800">{p.name}</td>
                      <td className="px-3 py-2.5 text-right text-xs text-slate-600">
                        {p.taxRate ?? 0}%
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-600">
                        {profile.currency}{p.costPrice.toFixed(2)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-indigo-600">
                        {p.stockQty} {p.unit}
                      </td>
                      <td className="px-3 py-2.5 text-right font-medium">
                        {profile.currency}{(p.stockQty * p.costPrice).toFixed(2)}
                      </td>
                      <td className="px-3 py-2.5 text-right space-x-1 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => p.id && adjustStock(p.id, p.stockQty, -1)}
                          className="px-2 py-0.5 text-xs bg-slate-100 hover:bg-slate-200 rounded"
                        >
                          -1
                        </button>
                        <button
                          type="button"
                          onClick={() => p.id && adjustStock(p.id, p.stockQty, 1)}
                          className="px-2 py-0.5 text-xs bg-slate-100 hover:bg-slate-200 rounded"
                        >
                          +1
                        </button>
                        <button
                          type="button"
                          onClick={() => p.id && db.products.delete(p.id)}
                          className="p-1 text-slate-400 hover:text-red-500 align-middle"
                        >
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}