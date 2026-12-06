import { useState } from 'react';
import { Upload, Trash2, Check, Download, RotateCcw } from 'lucide-react';
import { useShopProfile } from '../hooks/useShopProfile';
import { exportBackupJSON, importBackupJSON } from '../db/db';

const CURRENCIES = ['₹', '$', '€', '£', 'AED ', 'SAR '];

export default function Settings() {
  const { profile, setProfile } = useShopProfile();
  const [saved, setSaved] = useState(false);
  const [backupMsg, setBackupMsg] = useState('');

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setProfile({ ...profile, logoDataUrl: reader.result as string });
    };
    reader.readAsDataURL(file);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const handleExport = async () => {
    await exportBackupJSON();
    setBackupMsg('Backup file downloaded.');
    setTimeout(() => setBackupMsg(''), 3000);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await importBackupJSON(file);
      setBackupMsg(`Restored ${res.invoices} invoices and ${res.tallies} cash tallies. Reloading...`);
      setTimeout(() => window.location.reload(), 1200);
    } catch {
      setBackupMsg('Failed to restore: please select a valid BizSuite backup JSON file.');
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Shop Profile</h1>
        <p className="text-sm text-slate-500">
          Saved offline on your device. Automatically appears on your invoices and price tags.
        </p>
      </div>

      <form onSubmit={handleSave} className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-5">
        <div className="flex items-center gap-4">
          <div className="w-20 h-20 rounded-xl border border-dashed border-slate-300 flex items-center justify-center overflow-hidden bg-slate-50">
            {profile.logoDataUrl ? (
              <img src={profile.logoDataUrl} alt="Shop Logo" className="w-full h-full object-contain" />
            ) : (
              <span className="text-xs text-slate-400">No Logo</span>
            )}
          </div>
          <div className="space-y-2">
            <label className="inline-flex items-center gap-2 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium rounded-lg cursor-pointer transition">
              <Upload className="w-4 h-4" />
              Upload Logo
              <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
            </label>
            {profile.logoDataUrl && (
              <button
                type="button"
                onClick={() => setProfile({ ...profile, logoDataUrl: null })}
                className="ml-2 inline-flex items-center gap-1 text-xs text-red-600 hover:underline"
              >
                <Trash2 className="w-3.5 h-3.5" /> Remove
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Shop / Business Name</label>
            <input
              type="text"
              value={profile.name}
              onChange={(e) => setProfile({ ...profile, name: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
              placeholder="e.g., FreshMart Traders"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Default Currency</label>
            <select
              value={profile.currency}
              onChange={(e) => setProfile({ ...profile, currency: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>{c.trim()}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Phone Number</label>
            <input
              type="text"
              value={profile.phone}
              onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
              placeholder="+91 98765 43210"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Tax ID / GSTIN (Optional)</label>
            <input
              type="text"
              value={profile.taxId}
              onChange={(e) => setProfile({ ...profile, taxId: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
              placeholder="22AAAAA0000A1Z5"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Shop Address</label>
          <textarea
            rows={2}
            value={profile.address}
            onChange={(e) => setProfile({ ...profile, address: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
            placeholder="Main Road, City, State - PIN"
          />
        </div>

        <button
          type="submit"
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg transition"
        >
          {saved ? <Check className="w-4 h-4" /> : null}
          {saved ? 'Saved!' : 'Save Shop Profile'}
        </button>
      </form>

      {/* Data Backup & Restore */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Data Backup & Restore</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Export all your saved invoices, daily cash tallies, and shop details as a single file you can keep on Google Drive, WhatsApp, or your PC.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-sm font-semibold rounded-lg transition"
          >
            <Download className="w-4 h-4" />
            Export Backup (.json)
          </button>

          <label className="inline-flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold rounded-lg cursor-pointer transition">
            <RotateCcw className="w-4 h-4" />
            Restore Backup
            <input type="file" accept="application/json" onChange={handleImport} className="hidden" />
          </label>
        </div>

        {backupMsg && <p className="text-xs font-medium text-emerald-700">{backupMsg}</p>}
      </div>
    </div>
  );
}