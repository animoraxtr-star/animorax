import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { requestJson } from '@/lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    try {
      const data = await requestJson('/api/auth/me', {
        method: 'GET',
      });
      setUser(data.user);
    } catch (error) {
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  useEffect(() => {
    if (typeof document === 'undefined') {
      return;
    }

    const storedLanguage = typeof window !== 'undefined' ? window.localStorage.getItem('animorax_lang') : null;
    const nextLanguage = user?.preferredLanguage === 'en' ? 'en' : storedLanguage === 'en' ? 'en' : 'tr';

    document.documentElement.lang = nextLanguage;
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('animorax_lang', nextLanguage);
    }
  }, [user?.preferredLanguage]);

  const login = useCallback(async (payload) => {
    const data = await requestJson('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (data.user) {
      setUser(data.user);
    }
    return data;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await requestJson('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (data.user && !data.requiresVerification) {
      setUser(data.user);
    }
    return data;
  }, []);

  const googleLogin = useCallback(async (credential) => {
    const data = await requestJson('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential }),
    });
    if (data.user) {
      setUser(data.user);
    }
    return data;
  }, []);

  const logout = useCallback(async () => {
    await requestJson('/api/auth/logout', {
      method: 'POST',
    });
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      login,
      register,
      googleLogin,
      logout,
      refreshSession,
    }),
    [user, isLoading, login, register, googleLogin, logout, refreshSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth yalnizca AuthProvider icinde kullanilabilir.');
  }

  return context;
}
