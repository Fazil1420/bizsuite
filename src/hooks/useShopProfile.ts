import { useState, useEffect } from 'react';
import { type ShopProfile, DEFAULT_SHOP_PROFILE } from '../types/shop';

const STORAGE_KEY = 'bizsuite_shop_profile_v1';

export function useShopProfile() {
  const [profile, setProfile] = useState<ShopProfile>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? { ...DEFAULT_SHOP_PROFILE, ...JSON.parse(saved) } : DEFAULT_SHOP_PROFILE;
    } catch {
      return DEFAULT_SHOP_PROFILE;
    }
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  }, [profile]);

  return { profile, setProfile };
}