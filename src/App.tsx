import { BrowserRouter, Routes, Route } from 'react-router';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Settings from './pages/Settings';
import InvoiceMaker from './pages/InvoiceMaker';
import MarginCalc from './pages/MarginCalc';
import PriceTagMaker from './pages/PriceTagMaker';
import CashCounter from './pages/CashCounter';
import PrivacyPolicy from './pages/PrivacyPolicy';
import About from './pages/About';
import PurchaseStock from './pages/PurchaseStock';
import Reports from './pages/Reports';
import Expenses from './pages/Expenses';
import FinancialStatements from './pages/FinancialStatements';
import AssetWastage from './pages/AssetWastage';
import { useAuth } from './hooks/useAuth';
import LoginScreen from './components/LoginScreen';



export default function App() {

  const { user, loading, isGuest, error, signInWithGoogle, continueOffline } = useAuth();

if (loading) {
  return (
    <div className="min-h-screen flex items-center justify-center text-sm font-semibold text-slate-500">
      Loading BizSuite...
    </div>
  );
}

if (!user && !isGuest) {
  return (
    <LoginScreen
      onGoogleLogin={signInWithGoogle}
      onContinueOffline={continueOffline}
      error={error}
    />
  );
}
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/invoice-generator" element={<InvoiceMaker />} />
          <Route path="/margin-calculator" element={<MarginCalc />} />
          <Route path="/price-tag-maker" element={<PriceTagMaker />} />
          <Route path="/cash-counter" element={<CashCounter />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/privacy-policy" element={<PrivacyPolicy />} />
          <Route path="/about" element={<About />} />
          <Route path="/purchase-stock" element={<PurchaseStock />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/expenses" element={<Expenses />} />
          <Route path="/accounts" element={<FinancialStatements />} />
          <Route path="/assets-wastage" element={<AssetWastage />} />
          <Route path="/fixed-assets" element={<AssetWastage mode="assets" />} />
          <Route path="/wastage" element={<AssetWastage mode="wastage" />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}