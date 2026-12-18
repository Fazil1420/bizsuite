import Dexie, { type EntityTable } from 'dexie';

export interface CustomerRecord {
  id?: number;
  name: string;
  phone: string;
  createdAt: number;
}

export interface SupplierRecord {
  id?: number;
  name: string;
  phone: string;
  createdAt: number;
}

export interface ProductRecord {
  id?: number;
  name: string;
  unit: string;
  costPrice: number;
  sellPrice: number;
  stockQty: number;
  updatedAt: number;
}

export interface InvoiceLineItem {
  id: string;
  name: string;
  qty: number;
  price: number;
}

export interface InvoiceRecord {
  id?: number;
  docType: 'INVOICE' | 'QUOTATION';
  docNumber: string;
  date: string;
  customerId?: number;
  customerName: string;
  customerPhone: string;
  paymentStatus?: 'PAID' | 'CREDIT';
  items: InvoiceLineItem[];
  taxRate: number;
  discount: number;
  notes: string;
  grandTotal: number;
  createdAt: number;
  customerGstin?: string;
  ewayBillNo?: string;
  vehicleNo?: string;
}

export interface PurchaseRecord {
  id?: number;
  billNo: string;
  date: string;
  supplierId?: number;
  supplierName: string;
  supplierPhone: string;
  paymentStatus: 'PAID' | 'CREDIT';
  items: InvoiceLineItem[];
  notes: string;
  grandTotal: number;
  createdAt: number;
}

export interface ReceiptRecord {
  id?: number;
  customerId: number;
  customerName: string;
  receiptNo: string;
  date: string;
  amount: number;
  mode: 'CASH' | 'UPI' | 'BANK';
  note: string;
  createdAt: number;
}

export interface SupplierPaymentRecord {
  id?: number;
  supplierId: number;
  supplierName: string;
  paymentNo: string;
  date: string;
  amount: number;
  mode: 'CASH' | 'UPI' | 'BANK';
  note: string;
  createdAt: number;
}

export interface CashTallyRecord {
  id?: number;
  date: string;
  counts: Record<number, number>;
  openingCash: number;
  totalSales: number;
  creditSales?: number;
  upiCardSales: number;
  expenses: number;
  expectedCash: number;
  actualCash: number;
  variance: number;
  createdAt: number;
}

export type TaxType = 'GST' | 'IGST' | 'UNREGISTERED';

export interface ProductRecord {
  id?: number;
  name: string;
  unit: string;
  costPrice: number;
  sellPrice: number;
  stockQty: number;
  taxRate?: number;
  updatedAt: number;
}

export interface InvoiceLineItem {
  id: string;
  name: string;
  qty: number;
  price: number;
  taxRate?: number;
}

export interface InvoiceRecord {
  id?: number;
  docType: 'INVOICE' | 'QUOTATION';
  docNumber: string;
  date: string;
  customerId?: number;
  customerName: string;
  customerPhone: string;
  paymentStatus?: 'PAID' | 'CREDIT';
  taxType?: TaxType;
  items: InvoiceLineItem[];
  taxRate: number;
  discount: number;
  taxableTotal?: number;
  cgstTotal?: number;
  sgstTotal?: number;
  igstTotal?: number;
  notes: string;
  grandTotal: number;
  createdAt: number;
}

export interface PurchaseRecord {
  id?: number;
  billNo: string;
  date: string;
  supplierId?: number;
  supplierName: string;
  supplierPhone: string;
  paymentStatus: 'PAID' | 'CREDIT';
  taxType?: TaxType;
  items: InvoiceLineItem[];
  taxableTotal?: number;
  cgstTotal?: number;
  sgstTotal?: number;
  igstTotal?: number;
  notes: string;
  grandTotal: number;
  createdAt: number;
}

export interface ExpenseRecord {
  id?: number;
  voucherNo: string;
  date: string;
  category: string;
  description: string;
  paymentMode: 'CASH' | 'UPI' | 'BANK';
  taxType: TaxType;
  taxRate: number;
  taxableAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  grandTotal: number;
  createdAt: number;
  tdsRate?: number;
  tdsAmount?: number;
}

export interface FixedAssetRecord {
  id?: number;
  name: string;
  category: string;
  purchaseDate: string;
  cost: number; // Base / Taxable value
  taxType?: TaxType;
  taxRate?: number;
  cgst?: number;
  sgst?: number;
  igst?: number;
  grandTotal?: number; // Cost + Tax
  depreciationRate: number;
  accumulatedDep: number;
  paymentMode: 'CASH' | 'UPI' | 'BANK';
  createdAt: number;
}

export interface WastageRecord {
  id?: number;
  date: string;
  productId?: number;
  productName: string;
  qty: number;
  costPerUnit: number;
  totalLoss: number;
  reason: string;
  createdAt: number;
}

const db = new Dexie('BizSuiteDB') as Dexie & {
  invoices: EntityTable<InvoiceRecord, 'id'>;
  cashTallies: EntityTable<CashTallyRecord, 'id'>;
  customers: EntityTable<CustomerRecord, 'id'>;
  receipts: EntityTable<ReceiptRecord, 'id'>;
  suppliers: EntityTable<SupplierRecord, 'id'>;
  purchases: EntityTable<PurchaseRecord, 'id'>;
  supplierPayments: EntityTable<SupplierPaymentRecord, 'id'>;
  products: EntityTable<ProductRecord, 'id'>;
  expenses: EntityTable<ExpenseRecord, 'id'>;
  fixedAssets: EntityTable<FixedAssetRecord, 'id'>;
  wastages: EntityTable<WastageRecord, 'id'>;
};

db.version(1).stores({
  invoices: '++id, docNumber, date, customerName, createdAt',
  cashTallies: '++id, date, createdAt',
});

db.version(2).stores({
  invoices: '++id, docNumber, date, customerName, customerId, paymentStatus, createdAt',
  cashTallies: '++id, date, createdAt',
  customers: '++id, name, phone, createdAt',
  receipts: '++id, customerId, date, createdAt',
});

db.version(3).stores({
  invoices: '++id, docNumber, date, customerName, customerId, paymentStatus, createdAt',
  cashTallies: '++id, date, createdAt',
  customers: '++id, name, phone, createdAt',
  receipts: '++id, customerId, date, createdAt',
  suppliers: '++id, name, phone, createdAt',
  purchases: '++id, billNo, date, supplierId, supplierName, paymentStatus, createdAt',
  supplierPayments: '++id, supplierId, date, createdAt',
  products: '++id, name, stockQty, updatedAt',
});

db.version(4).stores({
  invoices: '++id, docNumber, date, customerName, customerId, paymentStatus, taxType, createdAt',
  cashTallies: '++id, date, createdAt',
  customers: '++id, name, phone, createdAt',
  receipts: '++id, customerId, date, createdAt',
  suppliers: '++id, name, phone, createdAt',
  purchases: '++id, billNo, date, supplierId, supplierName, paymentStatus, taxType, createdAt',
  supplierPayments: '++id, supplierId, date, createdAt',
  products: '++id, name, stockQty, taxRate, updatedAt',
});

db.version(5).stores({
  invoices: '++id, docNumber, date, customerName, customerId, paymentStatus, taxType, createdAt',
  cashTallies: '++id, date, createdAt',
  customers: '++id, name, phone, createdAt',
  receipts: '++id, customerId, date, createdAt',
  suppliers: '++id, name, phone, createdAt',
  purchases: '++id, billNo, date, supplierId, supplierName, paymentStatus, taxType, createdAt',
  supplierPayments: '++id, supplierId, date, createdAt',
  products: '++id, name, stockQty, taxRate, updatedAt',
  expenses: '++id, voucherNo, date, category, taxType, createdAt',
});

db.version(6).stores({
  invoices: '++id, docNumber, date, customerName, customerId, paymentStatus, taxType, createdAt',
  cashTallies: '++id, date, createdAt',
  customers: '++id, name, phone, createdAt',
  receipts: '++id, customerId, date, createdAt',
  suppliers: '++id, name, phone, createdAt',
  purchases: '++id, billNo, date, supplierId, supplierName, paymentStatus, taxType, createdAt',
  supplierPayments: '++id, supplierId, date, createdAt',
  products: '++id, name, stockQty, taxRate, updatedAt',
  expenses: '++id, voucherNo, date, category, taxType, createdAt',
  fixedAssets: '++id, name, category, purchaseDate, createdAt',
  wastages: '++id, date, productId, productName, createdAt',
});

export { db };

const PROFILE_KEY = 'bizsuite_shop_profile_v1';

export async function exportBackupJSON() {
  const [
    invoices,
    cashTallies,
    customers,
    receipts,
    suppliers,
    purchases,
    supplierPayments,
    products,
    expenses,
    fixedAssets,
    wastages,
  ] = await Promise.all([
    db.invoices.toArray(),
    db.cashTallies.toArray(),
    db.customers.toArray(),
    db.receipts.toArray(),
    db.suppliers.toArray(),
    db.purchases.toArray(),
    db.supplierPayments.toArray(),
    db.products.toArray(),
    db.expenses.toArray(),
    db.fixedAssets.toArray(),
    db.wastages.toArray(),
  ]);
  const shopProfile = localStorage.getItem(PROFILE_KEY);

  const payload = {
    app: 'BizSuite',
    version: 3,
    exportedAt: new Date().toISOString(),
    shopProfile: shopProfile ? JSON.parse(shopProfile) : null,
    customers,
    invoices,
    receipts,
    suppliers,
    purchases,
    supplierPayments,
    products,
    cashTallies,
    expenses,
    fixedAssets,
    wastages, 
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `bizsuite-backup-${new Date().toISOString().split('T')[0]}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function importBackupJSON(file: File): Promise<{ invoices: number; tallies: number }> {
  const text = await file.text();
  const data = JSON.parse(text);

  if (data.app !== 'BizSuite') {
    throw new Error('Invalid BizSuite backup file.');
  }

  if (data.shopProfile) {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(data.shopProfile));
  }

  await db.transaction(
    'rw',
    [
      db.invoices,
      db.cashTallies,
      db.customers,
      db.receipts,
      db.suppliers,
      db.purchases,
      db.supplierPayments,
      db.products,
      db.expenses,
      db.fixedAssets,
      db.wastages
    ],
    async () => {
      await Promise.all([
        db.invoices.clear(),
        db.cashTallies.clear(),
        db.customers.clear(),
        db.receipts.clear(),
        db.suppliers.clear(),
        db.purchases.clear(),
        db.supplierPayments.clear(),
        db.products.clear(),
        db.expenses.clear(),
        db.fixedAssets.clear(),
        db.wastages.clear(),
      ]);

      if (Array.isArray(data.customers) && data.customers.length) await db.customers.bulkAdd(data.customers);
      if (Array.isArray(data.invoices) && data.invoices.length) await db.invoices.bulkAdd(data.invoices);
      if (Array.isArray(data.receipts) && data.receipts.length) await db.receipts.bulkAdd(data.receipts);
      if (Array.isArray(data.suppliers) && data.suppliers.length) await db.suppliers.bulkAdd(data.suppliers);
      if (Array.isArray(data.purchases) && data.purchases.length) await db.purchases.bulkAdd(data.purchases);
      if (Array.isArray(data.supplierPayments) && data.supplierPayments.length) {
        await db.supplierPayments.bulkAdd(data.supplierPayments);
      }
      if (Array.isArray(data.products) && data.products.length) await db.products.bulkAdd(data.products);
      if (Array.isArray(data.cashTallies) && data.cashTallies.length) {
        await db.cashTallies.bulkAdd(data.cashTallies);
      }
      if (Array.isArray(data.expenses) && data.expenses.length) {
        await db.expenses.bulkAdd(data.expenses);
      }

      if (Array.isArray(data.fixedAssets) && data.fixedAssets.length) {
        await db.fixedAssets.bulkAdd(data.fixedAssets); 
      }
      if (Array.isArray(data.wastages) && data.wastages.length) {
        await db.wastages.bulkAdd(data.wastages);
      }
    }
  );

  return {
    invoices: data.invoices?.length ?? 0,
    tallies: data.cashTallies?.length ?? 0,
  };
}

export async function getNextDocNumber(type: 'INVOICE' | 'QUOTATION'): Promise<string> {
  const prefix = type === 'INVOICE' ? 'INV' : 'QTN';
  const all = await db.invoices.where('docNumber').startsWith(`${prefix}-`).toArray();

  let maxNum = 0;
  for (const inv of all) {
    const match = inv.docNumber.match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${prefix}-${String(maxNum + 1).padStart(4, '0')}`;
}
