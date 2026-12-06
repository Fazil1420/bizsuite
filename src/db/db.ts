import Dexie, { type EntityTable } from 'dexie';

export interface CustomerRecord {
  id?: number;
  name: string;
  phone: string;
  createdAt: number;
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

export interface CashTallyRecord {
  id?: number;
  date: string;
  counts: Record<number, number>;
  openingCash: number;
  totalSales: number;
  upiCardSales: number;
  expenses: number;
  expectedCash: number;
  actualCash: number;
  variance: number;
  createdAt: number;
}

const db = new Dexie('BizSuiteDB') as Dexie & {
  invoices: EntityTable<InvoiceRecord, 'id'>;
  cashTallies: EntityTable<CashTallyRecord, 'id'>;
  customers: EntityTable<CustomerRecord, 'id'>;
  receipts: EntityTable<ReceiptRecord, 'id'>;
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

export { db };

const PROFILE_KEY = 'bizsuite_shop_profile_v1';

export async function exportBackupJSON() {
  const [invoices, cashTallies, customers, receipts] = await Promise.all([
    db.invoices.toArray(),
    db.cashTallies.toArray(),
    db.customers.toArray(),
    db.receipts.toArray(),
  ]);
  const shopProfile = localStorage.getItem(PROFILE_KEY);

  const payload = {
    app: 'BizSuite',
    version: 2,
    exportedAt: new Date().toISOString(),
    shopProfile: shopProfile ? JSON.parse(shopProfile) : null,
    customers,
    invoices,
    receipts,
    cashTallies,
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

  await db.transaction('rw', [db.invoices, db.cashTallies, db.customers, db.receipts], async () => {
    await db.invoices.clear();
    await db.cashTallies.clear();
    await db.customers.clear();
    await db.receipts.clear();

    if (Array.isArray(data.customers) && data.customers.length > 0) {
      await db.customers.bulkAdd(data.customers);
    }
    if (Array.isArray(data.invoices) && data.invoices.length > 0) {
      await db.invoices.bulkAdd(data.invoices);
    }
    if (Array.isArray(data.receipts) && data.receipts.length > 0) {
      await db.receipts.bulkAdd(data.receipts);
    }
    if (Array.isArray(data.cashTallies) && data.cashTallies.length > 0) {
      await db.cashTallies.bulkAdd(data.cashTallies);
    }
  });

  return {
    invoices: data.invoices?.length ?? 0,
    tallies: data.cashTallies?.length ?? 0,
  };
}