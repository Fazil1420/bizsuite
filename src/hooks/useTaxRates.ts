import { useState, useEffect } from 'react';
import type { InvoiceLineItem } from '../db/db';

export type TaxType = 'GST' | 'IGST' | 'UNREGISTERED';

const TAX_RATES_KEY = 'bizsuite_tax_rates_v1';
const DEFAULT_RATES = [0, 5, 12, 18, 28];

export function useTaxRates() {
  const [rates, setRates] = useState<number[]>(() => {
    try {
      const saved = localStorage.getItem(TAX_RATES_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_RATES;
  });

  useEffect(() => {
    localStorage.setItem(TAX_RATES_KEY, JSON.stringify(rates));
  }, [rates]);

  const addTaxRate = (rate: number) => {
    if (Number.isNaN(rate) || rate < 0 || rate > 100) return;
    setRates((prev) => {
      if (prev.includes(rate)) return prev;
      return [...prev, rate].sort((a, b) => a - b);
    });
  };

  return { rates, addTaxRate };
}

export function calcTaxBreakdown(
  items: InvoiceLineItem[],
  taxType: TaxType,
  discount = 0
) {
  let subtotal = 0;
  let totalTax = 0;

  for (const item of items) {
    const lineBase = item.qty * item.price;
    subtotal += lineBase;
    if (taxType !== 'UNREGISTERED') {
      const rate = item.taxRate ?? 0;
      totalTax += (lineBase * rate) / 100;
    }
  }

  const cgst = taxType === 'GST' ? totalTax / 2 : 0;
  const sgst = taxType === 'GST' ? totalTax / 2 : 0;
  const igst = taxType === 'IGST' ? totalTax : 0;
  const grandTotal = Math.max(0, subtotal + totalTax - discount);

  return {
    subtotal,
    totalTax,
    cgst,
    sgst,
    igst,
    grandTotal,
  };
}