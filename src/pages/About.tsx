import { FileText, Percent, Tag, Banknote, ShieldCheck } from 'lucide-react';

export default function About() {
  return (
    <div className="max-w-3xl space-y-6">
      <div className="bg-white p-6 md:p-8 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <h1 className="text-2xl font-bold text-slate-900">About BizSuite Tools</h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          BizSuite Tools is a free, offline-first utility suite built for retail shops,
          supermarkets, wholesalers, and freelancers. It replaces slow spreadsheets and paper
          notebooks with fast, counter-ready tools that work on both desktop and mobile—even
          without an internet connection.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          <div className="p-3.5 bg-slate-50 rounded-lg flex items-start gap-3">
            <FileText className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-sm text-slate-900">Invoice & Customer Ledger</div>
              <p className="text-xs text-slate-500">
                Create A4 PDF bills, track credit customers, and record payment receipts.
              </p>
            </div>
          </div>

          <div className="p-3.5 bg-slate-50 rounded-lg flex items-start gap-3">
            <Percent className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-sm text-slate-900">Margin & Tax Calculator</div>
              <p className="text-xs text-slate-500">
                Check profit margins, discounts, and inclusive/exclusive GST splits.
              </p>
            </div>
          </div>

          <div className="p-3.5 bg-slate-50 rounded-lg flex items-start gap-3">
            <Tag className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-sm text-slate-900">Shelf Price Tag Maker</div>
              <p className="text-xs text-slate-500">
                Print A4 offer cards and retail shelf labels (8 tags per sheet).
              </p>
            </div>
          </div>

          <div className="p-3.5 bg-slate-50 rounded-lg flex items-start gap-3">
            <Banknote className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-sm text-slate-900">Daily Cash Counter</div>
              <p className="text-xs text-slate-500">
                Count denominations and reconcile cash, UPI/Card, and credit sales daily.
              </p>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 flex items-center gap-2 text-xs text-slate-500">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          100% client-side processing — your business numbers never leave your device.
        </div>
      </div>
    </div>
  );
}