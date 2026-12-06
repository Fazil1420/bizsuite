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

export default function App() {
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
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}