import { useState } from 'react';
import { Percent, RotateCcw } from 'lucide-react';
import { useShopProfile } from '../hooks/useShopProfile';

const TAX_PRESETS = [5, 12, 18, 28];

export default function MarginCalc() {
  const { profile } = useShopProfile();
  const [tab, setTab] = useState<'margin' | 'tax'>('margin');

  // Margin Calculator State
  const [costPrice, setCostPrice] = useState<number>(100);
  const [sellingPrice, setSellingPrice] = useState<number>(150);
  const [discountPct, setDiscountPct] = useState<number>(0);

  // Tax Calculator State
  const [taxAmountInput, setTaxAmountInput] = useState<number>(1000);
  const [taxRate, setTaxRate] = useState<number>(18);
  const [taxMode, setTaxMode] = useState<'exclusive' | 'inclusive'>('exclusive');

  // Margin Math
  const finalSelling = sellingPrice * (1 - discountPct / 100);
  const profit = finalSelling - costPrice;
  const marginPct = finalSelling > 0 ? (profit / finalSelling) * 100 : 0;
  const markupPct = costPrice > 0 ? (profit / costPrice) * 100 : 0;

  // Tax Math
  const baseAmount =
    taxMode === 'exclusive'
      ? taxAmountInput
      : taxAmountInput / (1 + taxRate / 100);
  const taxValue =
    taxMode === 'exclusive'
      ? (taxAmountInput * taxRate) / 100
      : taxAmountInput - baseAmount;
  const totalWithTax =
    taxMode === 'exclusive' ? taxAmountInput + taxValue : taxAmountInput;

  const resetCurrent = () => {
    if (tab === 'margin') {
      setCostPrice(0);
      setSellingPrice(0);
      setDiscountPct(0);
    } else {
      setTaxAmountInput(0);
      setTaxRate(18);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Percent className="w-6 h-6 text-indigo-600" />
            Margin, Markup & Tax Calculator
          </h1>
          <p className="text-sm text-slate-500">
            Check profit margins, discount impact, and inclusive/exclusive tax instantly.
          </p>
        </div>

        <button
          onClick={resetCurrent}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset
        </button>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 gap-1 bg-slate-200/70 p-1 rounded-xl max-w-md">
        <button
          onClick={() => setTab('margin')}
          className={`py-2 text-sm font-semibold rounded-lg transition ${
            tab === 'margin' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-600'
          }`}
        >
          Profit & Margin
        </button>
        <button
          onClick={() => setTab('tax')}
          className={`py-2 text-sm font-semibold rounded-lg transition ${
            tab === 'tax' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-600'
          }`}
        >
          GST / Tax Split
        </button>
      </div>

      {tab === 'margin' ? (
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Cost Price ({profile.currency.trim()})
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={costPrice || ''}
                onChange={(e) => setCostPrice(Number(e.target.value))}
                className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Selling Price / MRP ({profile.currency.trim()})
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={sellingPrice || ''}
                onChange={(e) => setSellingPrice(Number(e.target.value))}
                className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Discount (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                step="0.1"
                value={discountPct || ''}
                onChange={(e) => setDiscountPct(Number(e.target.value))}
                className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm font-medium"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-4 border-t border-slate-100">
            <div className="bg-slate-50 p-4 rounded-xl">
              <div className="text-xs text-slate-500">Final Selling</div>
              <div className="text-xl font-bold text-slate-900 mt-1">
                {profile.currency}{finalSelling.toFixed(2)}
              </div>
            </div>

            <div className={`p-4 rounded-xl ${profit >= 0 ? 'bg-emerald-50' : 'bg-red-50'}`}>
              <div className="text-xs text-slate-600">{profit >= 0 ? 'Net Profit' : 'Net Loss'}</div>
              <div className={`text-xl font-bold mt-1 ${profit >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                {profile.currency}{profit.toFixed(2)}
              </div>
            </div>

            <div className="bg-indigo-50 p-4 rounded-xl">
              <div className="text-xs text-indigo-700">Profit Margin</div>
              <div className="text-xl font-bold text-indigo-700 mt-1">
                {marginPct.toFixed(2)}%
              </div>
            </div>

            <div className="bg-slate-50 p-4 rounded-xl">
              <div className="text-xs text-slate-500">Markup</div>
              <div className="text-xl font-bold text-slate-900 mt-1">
                {markupPct.toFixed(2)}%
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Amount ({profile.currency.trim()})
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={taxAmountInput || ''}
                onChange={(e) => setTaxAmountInput(Number(e.target.value))}
                className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Tax Mode
              </label>
              <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-lg">
                <button
                  onClick={() => setTaxMode('exclusive')}
                  className={`py-2 text-xs font-semibold rounded-md transition ${
                    taxMode === 'exclusive' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Add Tax (Exclusive)
                </button>
                <button
                  onClick={() => setTaxMode('inclusive')}
                  className={`py-2 text-xs font-semibold rounded-md transition ${
                    taxMode === 'inclusive' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Remove Tax (Inclusive)
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-2">Tax Rate (%)</label>
            <div className="flex flex-wrap items-center gap-2">
              {TAX_PRESETS.map((rate) => (
                <button
                  key={rate}
                  onClick={() => setTaxRate(rate)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition ${
                    taxRate === rate
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {rate}%
                </button>
              ))}
              <input
                type="number"
                min={0}
                max={100}
                step="0.1"
                value={taxRate}
                onChange={(e) => setTaxRate(Number(e.target.value))}
                className="w-24 px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-medium"
                placeholder="Custom %"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-4 border-t border-slate-100">
            <div className="bg-slate-50 p-4 rounded-xl">
              <div className="text-xs text-slate-500">Base / Net Amount</div>
              <div className="text-xl font-bold text-slate-900 mt-1">
                {profile.currency}{baseAmount.toFixed(2)}
              </div>
            </div>

            <div className="bg-amber-50 p-4 rounded-xl">
              <div className="text-xs text-amber-800">
                Total Tax ({taxRate}%)
              </div>
              <div className="text-xl font-bold text-amber-700 mt-1">
                {profile.currency}{taxValue.toFixed(2)}
              </div>
              <div className="text-[11px] text-amber-700/80 mt-0.5">
                Half split: {profile.currency}{(taxValue / 2).toFixed(2)} × 2
              </div>
            </div>

            <div className="bg-indigo-50 p-4 rounded-xl">
              <div className="text-xs text-indigo-700">Gross Total</div>
              <div className="text-xl font-bold text-indigo-700 mt-1">
                {profile.currency}{totalWithTax.toFixed(2)}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}