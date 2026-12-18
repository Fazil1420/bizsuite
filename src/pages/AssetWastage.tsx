import { useState, useEffect } from 'react';
import { Building2, AlertTriangle, Save, Check, Trash2, TrendingDown } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type TaxType } from '../db/db';
import { useShopProfile } from '../hooks/useShopProfile';
import { useTaxRates } from '../hooks/useTaxRates';

const ASSET_CATEGORIES = [
  'Furniture & Fixtures',
  'Computers & Billing POS',
  'Refrigerator / Freezer',
  'Machinery & Equipment',
  'Vehicles',
  'Building / Interiors',
  'Other Asset',
];

export default function AssetsWastage({ mode }: { mode?: 'assets' | 'wastage' }) {
  const { profile } = useShopProfile();
  const [activeTab, setActiveTab] = useState<'assets' | 'wastage'>(mode ?? 'assets');

  // Fixed Asset Form
  const [assetName, setAssetName] = useState('');
  const [assetCategory, setAssetCategory] = useState(ASSET_CATEGORIES[0]);
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().split('T')[0]);
  const [cost, setCost] = useState<number>(0);
  const [depRate, setDepRate] = useState<number>(10);
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'UPI' | 'BANK'>('BANK');
  const [assetSaved, setAssetSaved] = useState(false);
  const { rates } = useTaxRates();
  const [taxType, setTaxType] = useState<TaxType>('UNREGISTERED');
  const [taxRate, setTaxRate] = useState<number>(18);

  const effectiveTaxRate = taxType === 'UNREGISTERED' ? 0 : taxRate;
  const assetTaxTotal = Number(((cost * effectiveTaxRate) / 100).toFixed(2));
  const assetCgst = taxType === 'GST' ? Number((assetTaxTotal / 2).toFixed(2)) : 0;
  const assetSgst = taxType === 'GST' ? Number((assetTaxTotal / 2).toFixed(2)) : 0;
  const assetIgst = taxType === 'IGST' ? assetTaxTotal : 0;
  const assetGrandTotal = Number((cost + assetTaxTotal).toFixed(2));

  // Wastage Form
  const [wasteDate, setWasteDate] = useState(new Date().toISOString().split('T')[0]);
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [wasteQty, setWasteQty] = useState<number>(1);
  const [wasteReason, setWasteReason] = useState('Expired / Damaged');
  const [wasteSaved, setWasteSaved] = useState(false);

  const assets = useLiveQuery(() => db.fixedAssets.orderBy('createdAt').reverse().toArray()) ?? [];
  const wastages = useLiveQuery(() => db.wastages.orderBy('createdAt').reverse().toArray()) ?? [];
  const products = useLiveQuery(() => db.products.orderBy('name').toArray()) ?? [];

  const totalAssetNetValue = assets.reduce((s, a) => s + Math.max(0, a.cost - a.accumulatedDep), 0);
  const totalWastageLoss = wastages.reduce((s, w) => s + w.totalLoss, 0);

  const handleSaveAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assetName.trim() || cost <= 0) return;

    await db.fixedAssets.add({
      name: assetName.trim(),
      category: assetCategory,
      purchaseDate,
      cost,
      taxType,
      taxRate: effectiveTaxRate,
      cgst: assetCgst,
      sgst: assetSgst,
      igst: assetIgst,
      grandTotal: assetGrandTotal,
      depreciationRate: depRate,
      accumulatedDep: 0,
      paymentMode,
      createdAt: Date.now(),
    });

    setAssetName('');
    setCost(0);
    setTaxType('UNREGISTERED');
    setAssetSaved(true);
    setTimeout(() => setAssetSaved(false), 2000);
  };

  const applyAnnualDepreciation = async (id: number, assetCost: number, currentDep: number, rate: number) => {
    const remaining = Math.max(0, assetCost - currentDep);
    if (remaining <= 0) return;
    const yearlyDep = Math.min(remaining, Number(((assetCost * rate) / 100).toFixed(2)));
    await db.fixedAssets.update(id, {
      accumulatedDep: Number((currentDep + yearlyDep).toFixed(2)),
    });
  };

  const handleSaveWastage = async (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find((p) => p.id === Number(selectedProductId));
    if (!prod?.id || wasteQty <= 0) return;

    const totalLoss = wasteQty * prod.costPrice;

    await db.transaction('rw', [db.wastages, db.products], async () => {
      await db.wastages.add({
        date: wasteDate,
        productId: prod.id,
        productName: prod.name,
        qty: wasteQty,
        costPerUnit: prod.costPrice,
        totalLoss,
        reason: wasteReason.trim() || 'Damaged',
        createdAt: Date.now(),
      });

      await db.products.update(prod.id!, {
        stockQty: Math.max(0, prod.stockQty - wasteQty),
        updatedAt: Date.now(),
      });
    });

    setSelectedProductId('');
    setWasteQty(1);
    setWasteSaved(true);
    setTimeout(() => setWasteSaved(false), 2000);
  };

  const deleteWastage = async (id: number, productId?: number, qty?: number) => {
    await db.transaction('rw', [db.wastages, db.products], async () => {
      if (productId && qty) {
        const prod = await db.products.get(productId);
        if (prod?.id) {
          await db.products.update(prod.id, {
            stockQty: prod.stockQty + qty,
            updatedAt: Date.now(),
          });
        }
      }
      await db.wastages.delete(id);
    });
  };

  useEffect(() => {
    if (mode) setActiveTab(mode);
  }, [mode]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-slate-900 flex items-center gap-2">
            {activeTab === 'wastage' ? (
              <>
                <AlertTriangle className="w-6 h-6 text-rose-600" />
                Wastage &amp; Damage
              </>
            ) : (
              <>
                <Building2 className="w-6 h-6 text-indigo-600" />
                Fixed Assets
              </>
            )}
          </h1>
          <p className="text-xs md:text-sm text-slate-500">
            {activeTab === 'wastage'
              ? 'Record damaged or expired stock write-offs.'
              : 'Track shop assets, tax, and depreciation.'}
          </p>
        </div>

      {!mode && (
        <div className="grid grid-cols-2 gap-1 bg-slate-200/70 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab('assets')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition ${
              activeTab === 'assets' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-600'
            }`}
          >
            Fixed Assets ({assets.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('wastage')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition ${
              activeTab === 'wastage' ? 'bg-white text-rose-600 shadow-sm' : 'text-slate-600'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" /> Wastage ({wastages.length})
          </button>
        </div>
      )}
      </div>

      {activeTab === 'assets' ? (
        <div className="space-y-4">
          <form
            onSubmit={handleSaveAsset}
            className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4"
          >
            <h2 className="text-sm font-semibold text-slate-700">Add Fixed Asset</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <input
                type="text"
                placeholder="Asset Name (e.g., Display Fridge, Billing PC)"
                value={assetName}
                onChange={(e) => setAssetName(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
                required
              />
              <select
                value={assetCategory}
                onChange={(e) => setAssetCategory(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
              >
                {ASSET_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
                required
              />
              <input
                type="number"
                min={1}
                step="0.01"
                placeholder={`Purchase Cost (${profile.currency.trim()})`}
                value={cost || ''}
                onChange={(e) => setCost(Number(e.target.value))}
                className="px-3 py-2 border border-slate-300 rounded-lg text-sm font-semibold"
                required
              />
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={100}
                  placeholder="Dep %"
                  value={depRate}
                  onChange={(e) => setDepRate(Number(e.target.value))}
                  className="w-24 px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
                <span className="text-xs text-slate-500">% / yr Depreciation</span>
              </div>
              <div className="flex gap-2">
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value as 'CASH' | 'UPI' | 'BANK')}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                >
                  <option value="BANK">Bank</option>
                  <option value="UPI">UPI</option>
                  <option value="CASH">Cash</option>
                </select>
                <button
                  type="submit"
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg"
                >
                  {assetSaved ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                  {assetSaved ? 'Saved!' : 'Add Asset'}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <select
                value={taxType}
                onChange={(e) => setTaxType(e.target.value as TaxType)}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white font-semibold"
              >
                <option value="UNREGISTERED">No Tax (Unregistered)</option>
                <option value="GST">GST (CGST + SGST)</option>
                <option value="IGST">IGST</option>
              </select>

              {taxType !== 'UNREGISTERED' && (
                <select
                  value={taxRate}
                  onChange={(e) => setTaxRate(Number(e.target.value))}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                >
                  {rates.map((r) => (
                    <option key={r} value={r}>
                      {r}% {taxType}
                    </option>
                  ))}
                </select>
              )}

              {cost > 0 && taxType !== 'UNREGISTERED' && (
                <span className="text-xs text-slate-600">
                  {taxType === 'GST'
                    ? `CGST: ${profile.currency}${assetCgst.toFixed(2)} • SGST: ${profile.currency}${assetSgst.toFixed(2)}`
                    : `IGST: ${profile.currency}${assetIgst.toFixed(2)}`}{' '}
                  • <strong className="text-indigo-600">Total: {profile.currency}{assetGrandTotal.toFixed(2)}</strong>
                </span>
              )}
            </div>
          </form>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3">
            <div className="flex justify-between items-center">
              <h2 className="text-sm font-semibold text-slate-700">Asset Register</h2>
              <div className="text-xs text-slate-500">
                Net Book Value:{' '}
                <strong className="text-indigo-600 text-sm">
                  {profile.currency}{totalAssetNetValue.toFixed(2)}
                </strong>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b text-xs text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5">Asset / Date</th>
                    <th className="px-3 py-2.5 text-right">Cost</th>
                    <th className="px-3 py-2.5 text-right">Depreciation</th>
                    <th className="px-3 py-2.5 text-right">Net Value</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {assets.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-8 text-center text-xs text-slate-400">
                        No fixed assets added yet.
                      </td>
                    </tr>
                  ) : (
                    assets.map((a) => (
                      <tr key={a.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-slate-800">{a.name}</div>
                          <div className="text-[11px] text-slate-500">
                            {a.category} • {a.purchaseDate} • {a.depreciationRate}%/yr
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {profile.currency}{a.cost.toFixed(2)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-amber-700">
                          {profile.currency}{a.accumulatedDep.toFixed(2)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold text-indigo-600">
                          {profile.currency}{Math.max(0, a.cost - a.accumulatedDep).toFixed(2)}
                        </td>
                        <td className="px-3 py-2.5 text-right space-x-1 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              a.id &&
                              applyAnnualDepreciation(a.id, a.cost, a.accumulatedDep, a.depreciationRate)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-md"
                            title="Post 1 Year Depreciation"
                          >
                            <TrendingDown className="w-3 h-3" /> +1 Yr Dep
                          </button>
                          <button
                            type="button"
                            onClick={() => a.id && db.fixedAssets.delete(a.id)}
                            className="p-1.5 text-slate-400 hover:text-red-500 align-middle"
                          >
                            <Trash2 className="w-3.5 h-3.5 inline" />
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
      ) : (
        <div className="space-y-4">
          <form
            onSubmit={handleSaveWastage}
            className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4"
          >
            <h2 className="text-sm font-semibold text-slate-700">
              Record Stock Wastage / Damage (Auto-deducts from Stock)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <input
                type="date"
                value={wasteDate}
                onChange={(e) => setWasteDate(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
                required
              />
              <select
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className="sm:col-span-2 px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                required
              >
                <option value="">Select stock item...</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (Stock: {p.stockQty} • Cost: {profile.currency}{p.costPrice})
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                placeholder="Qty"
                value={wasteQty}
                onChange={(e) => setWasteQty(Number(e.target.value))}
                className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
                required
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg"
              >
                {wasteSaved ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                {wasteSaved ? 'Recorded!' : 'Record Wastage'}
              </button>
            </div>
            <input
              type="text"
              placeholder="Reason (e.g., Expired, Torn packet, Spoiled)"
              value={wasteReason}
              onChange={(e) => setWasteReason(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </form>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3">
            <div className="flex justify-between items-center">
              <h2 className="text-sm font-semibold text-slate-700">Wastage History</h2>
              <div className="text-xs text-slate-500">
                Total Loss:{' '}
                <strong className="text-rose-600 text-sm">
                  {profile.currency}{totalWastageLoss.toFixed(2)}
                </strong>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b text-xs text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5">Date</th>
                    <th className="px-3 py-2.5">Item &amp; Reason</th>
                    <th className="px-3 py-2.5 text-right">Qty</th>
                    <th className="px-3 py-2.5 text-right">Loss Value</th>
                    <th className="px-2 py-2.5"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {wastages.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-8 text-center text-xs text-slate-400">
                        No wastage recorded.
                      </td>
                    </tr>
                  ) : (
                    wastages.map((w) => (
                      <tr key={w.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5 text-xs text-slate-600">{w.date}</td>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-slate-800">{w.productName}</div>
                          <div className="text-[11px] text-slate-500">{w.reason}</div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-medium">{w.qty}</td>
                        <td className="px-3 py-2.5 text-right font-bold text-rose-600">
                          {profile.currency}{w.totalLoss.toFixed(2)}
                        </td>
                        <td className="px-2 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => w.id && deleteWastage(w.id, w.productId, w.qty)}
                            className="p-1 text-slate-400 hover:text-red-500"
                            title="Delete & restore stock"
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
      )}
    </div>
  );
}