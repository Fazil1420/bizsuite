import { useState } from 'react';
import { Tag, Plus, Trash2, Download } from 'lucide-react';
import jsPDF from 'jspdf';
import { useShopProfile } from '../hooks/useShopProfile';

interface PriceTagItem {
  id: string;
  name: string;
  unit: string;
  mrp: number;
  offerPrice: number;
  badge: string;
}

export default function PriceTagMaker() {
  const { profile } = useShopProfile();
  const [tags, setTags] = useState<PriceTagItem[]>([
    {
      id: crypto.randomUUID(),
      name: 'Basmati Rice Premium',
      unit: '1 kg',
      mrp: 140,
      offerPrice: 115,
      badge: 'SPECIAL OFFER',
    },
  ]);

  const addTag = () => {
    setTags([
      ...tags,
      {
        id: crypto.randomUUID(),
        name: '',
        unit: '1 pc',
        mrp: 0,
        offerPrice: 0,
        badge: 'OFFER',
      },
    ]);
  };

  const removeTag = (id: string) => {
    if (tags.length === 1) return;
    setTags(tags.filter((t) => t.id !== id));
  };

  const updateTag = (id: string, field: keyof PriceTagItem, value: string | number) => {
    setTags(tags.map((t) => (t.id === id ? { ...t, [field]: value } : t)));
  };

  const pdfCurrency = profile.currency === '₹' ? 'Rs. ' : profile.currency;

  const generatePDF = () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const cols = 2;
    const rows = 4;
    const marginX = 12;
    const marginY = 12;
    const gap = 6;
    const cardW = (210 - marginX * 2 - gap * (cols - 1)) / cols; // ~90mm
    const cardH = (297 - marginY * 2 - gap * (rows - 1)) / rows; // ~63.75mm

    tags.forEach((tag, index) => {
      if (index > 0 && index % (cols * rows) === 0) {
        doc.addPage();
      }

      const pos = index % (cols * rows);
      const col = pos % cols;
      const row = Math.floor(pos / cols);
      const x = marginX + col * (cardW + gap);
      const y = marginY + row * (cardH + gap);

      // Outer cut border
      doc.setDrawColor(148, 163, 184);
      doc.setLineDashPattern([2, 2], 0);
      doc.rect(x, y, cardW, cardH);
      doc.setLineDashPattern([], 0);

      // Header bar
      doc.setFillColor(79, 70, 229);
      doc.rect(x, y, cardW, 11, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text((tag.badge || 'OFFER').toUpperCase(), x + 4, y + 7);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text(profile.name || 'My Store', x + cardW - 4, y + 7, { align: 'right' });

      // Product Name & Unit
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text(tag.name || 'Product Name', x + cardW / 2, y + 22, {
        align: 'center',
        maxWidth: cardW - 8,
      });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text(tag.unit || '', x + cardW / 2, y + 28, { align: 'center' });

      // Offer Price
      doc.setTextColor(220, 38, 38);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(26);
      doc.text(`${pdfCurrency}${tag.offerPrice.toFixed(2)}`, x + cardW / 2, y + 45, {
        align: 'center',
      });

      // MRP & Savings
      const savings = Math.max(0, tag.mrp - tag.offerPrice);
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 116, 139);
      if (tag.mrp > tag.offerPrice) {
        doc.text(
          `MRP: ${pdfCurrency}${tag.mrp.toFixed(2)}   |   SAVE ${pdfCurrency}${savings.toFixed(2)}`,
          x + cardW / 2,
          y + 56,
          { align: 'center' }
        );
      }
    });

    doc.save('shelf-price-tags.pdf');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Tag className="w-6 h-6 text-indigo-600" />
            Shelf Price Tag Maker
          </h1>
          <p className="text-sm text-slate-500">
            Generate printable A4 offer cards and retail shelf labels (8 per page).
          </p>
        </div>

        <button
          onClick={generatePDF}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg shadow-sm transition"
        >
          <Download className="w-4 h-4" />
          Download A4 PDF
        </button>
      </div>

      {/* Input List */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-700">Products ({tags.length})</h2>
          <button
            onClick={addTag}
            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
          >
            <Plus className="w-4 h-4" /> Add Tag
          </button>
        </div>

        <div className="space-y-3">
          {tags.map((tag) => (
            <div
              key={tag.id}
              className="grid grid-cols-12 gap-2 items-center p-3 bg-slate-50 rounded-lg border border-slate-200/70"
            >
              <input
                type="text"
                placeholder="Product Name"
                value={tag.name}
                onChange={(e) => updateTag(tag.id, 'name', e.target.value)}
                className="col-span-12 md:col-span-4 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
              />
              <input
                type="text"
                placeholder="Unit (e.g. 1 kg)"
                value={tag.unit}
                onChange={(e) => updateTag(tag.id, 'unit', e.target.value)}
                className="col-span-4 md:col-span-2 px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-sm"
              />
              <input
                type="number"
                placeholder="MRP"
                value={tag.mrp || ''}
                onChange={(e) => updateTag(tag.id, 'mrp', Number(e.target.value))}
                className="col-span-4 md:col-span-2 px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-sm text-right"
              />
              <input
                type="number"
                placeholder="Offer Price"
                value={tag.offerPrice || ''}
                onChange={(e) => updateTag(tag.id, 'offerPrice', Number(e.target.value))}
                className="col-span-4 md:col-span-2 px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-sm text-right font-semibold text-red-600"
              />
              <input
                type="text"
                placeholder="Badge"
                value={tag.badge}
                onChange={(e) => updateTag(tag.id, 'badge', e.target.value)}
                className="col-span-10 md:col-span-1 px-2 py-2 bg-white border border-slate-300 rounded-lg text-xs"
              />
              <div className="col-span-2 md:col-span-1 flex justify-end">
                <button
                  onClick={() => removeTag(tag.id)}
                  className="p-2 text-slate-400 hover:text-red-500"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Live Preview */}
      <div>
        <h2 className="text-sm font-semibold text-slate-700 mb-3">Live Tag Preview</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {tags.map((tag) => {
            const savings = Math.max(0, tag.mrp - tag.offerPrice);
            return (
              <div
                key={tag.id}
                className="bg-white border-2 border-dashed border-slate-300 rounded-xl overflow-hidden shadow-sm"
              >
                <div className="bg-indigo-600 text-white px-4 py-2 flex justify-between items-center text-xs font-bold">
                  <span>{(tag.badge || 'OFFER').toUpperCase()}</span>
                  <span className="font-normal opacity-90">{profile.name || 'My Store'}</span>
                </div>
                <div className="p-5 text-center space-y-1">
                  <div className="text-lg font-bold text-slate-900 truncate">
                    {tag.name || 'Product Name'}
                  </div>
                  <div className="text-xs text-slate-500">{tag.unit}</div>
                  <div className="text-3xl font-extrabold text-red-600 py-1">
                    {profile.currency}{tag.offerPrice.toFixed(2)}
                  </div>
                  {tag.mrp > tag.offerPrice && (
                    <div className="text-xs text-slate-500 flex items-center justify-center gap-2">
                      <span className="line-through">
                        MRP {profile.currency}{tag.mrp.toFixed(2)}
                      </span>
                      <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 font-semibold rounded-full">
                        SAVE {profile.currency}{savings.toFixed(2)}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}