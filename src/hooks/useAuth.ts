import { useState, useEffect } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';

const GUEST_KEY = 'bizsuite_guest_mode_v1';

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isGuest, setIsGuest] = useState<boolean>(
    () => localStorage.getItem(GUEST_KEY) === 'true'
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const signInWithGoogle = async () => {
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      localStorage.removeItem(GUEST_KEY);
      setIsGuest(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      setError(msg);
    }
  };

  const continueOffline = () => {
    localStorage.setItem(GUEST_KEY, 'true');
    setIsGuest(true);
  };

  const logout = async () => {
    await signOut(auth);
    localStorage.removeItem(GUEST_KEY);
    setIsGuest(false);
  };

  return {
    user,
    loading,
    isGuest,
    error,
    signInWithGoogle,
    continueOffline,
    logout,
  };
}