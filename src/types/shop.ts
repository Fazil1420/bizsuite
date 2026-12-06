export interface ShopProfile {
  name: string;
  address: string;
  phone: string;
  taxId: string;
  currency: string; // e.g., "₹", "$", "€", "AED "
  logoDataUrl: string | null;
}

export const DEFAULT_SHOP_PROFILE: ShopProfile = {
  name: 'My Store',
  address: '',
  phone: '',
  taxId: '',
  currency: '₹',
  logoDataUrl: null,
};