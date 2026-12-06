export default function PrivacyPolicy() {
  const lastUpdated = 'December 2026';

  return (
    <div className="max-w-3xl bg-white p-6 md:p-8 rounded-xl border border-slate-200 shadow-sm space-y-5 text-sm text-slate-700 leading-relaxed">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Privacy Policy</h1>
        <p className="text-xs text-slate-500 mt-1">Last updated: {lastUpdated}</p>
      </div>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">1. Offline-First Data Storage</h2>
        <p>
          BizSuite Tools is designed to work completely offline. Your shop profile, invoices,
          quotations, customer ledgers, receipts, and daily cash tallies are stored locally on your
          device (using your browser&apos;s localStorage and IndexedDB). We do not upload, read, or
          sell your business records on any external server.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">2. Backups</h2>
        <p>
          You can export your data at any time as a JSON backup file to your own device or cloud
          storage. If you choose to connect Google Drive backup in the future, backups are stored
          solely inside your own Google Drive account.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">3. Advertising & Analytics</h2>
        <p>
          To keep BizSuite free, the web version may display ads served by Google AdSense and the
          Android app may display ads served by Google AdMob. These third-party ad partners may use
          cookies or device advertising IDs to serve relevant ads in accordance with Google&apos;s
          Privacy Policy.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">4. Your Control</h2>
        <p>
          Because all data lives on your device, you can delete individual invoices, receipts, or
          cash tallies at any time, or clear your browser/app storage to remove all records
          permanently.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">5. Contact Us</h2>
        <p>
          If you have any questions about this Privacy Policy, please contact us at{' '}
          <a href="mailto:support@yourdomain.com" className="text-indigo-600 hover:underline">
            support@yourdomain.com
          </a>
          .
        </p>
      </section>
    </div>
  );
}