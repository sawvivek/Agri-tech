import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { apiRequest } from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [meta, setMeta] = useState(null);
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [reconnecting, setReconnecting] = useState(false);

  const refreshHealthAndSession = useCallback(async () => {
    try {
      setReconnecting(true);
      const [metaData, healthRes] = await Promise.all([
        apiRequest('/api/meta').catch(() => null),
        fetch('/api/health', { credentials: 'include' })
          .then(async (r) => ({ ok: r.ok, status: r.status, body: await r.json().catch(() => null) }))
          .catch(() => ({ ok: false, status: 0, body: null }))
      ]);

      if (metaData) setMeta(metaData);
      if (healthRes?.body) {
        setHealth(healthRes.body);
      } else {
        setHealth({
          status: 'server_unreachable',
          database: {
            connected: false,
            schemaReady: false,
            setupHint: 'Backend server is not responding on port 4000. Start it with: npm run dev:server'
          }
        });
      }

      if (healthRes?.body?.database?.connected && healthRes?.body?.database?.schemaReady) {
        const me = await apiRequest('/api/auth/me').catch(() => ({ authenticated: false, user: null }));
        setUser(me.authenticated ? me.user : null);
      } else {
        setUser(null);
      }
    } finally {
      setReconnecting(false);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshHealthAndSession();
    const onOnline = () => {
      setIsOnline(true);
      refreshHealthAndSession();
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [refreshHealthAndSession]);

  const login = async ({ identifierType, identifier, password }) => {
    const data = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { identifierType, identifier, password }
    });
    setUser(data.user);
    return data;
  };

  const register = async (payload) => {
    const data = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: payload
    });
    setUser(data.user);
    return data;
  };

  const logout = async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' });
    setUser(null);
  };

  const updatePreferences = async (patch) => {
    if (!user) return null;
    const data = await apiRequest('/api/auth/preferences', {
      method: 'PATCH',
      body: patch
    });
    setUser(data.user);
    return data.user;
  };

  const resetDemo = async (target = 'filled') => {
    const data = await apiRequest('/api/auth/demo/reset', {
      method: 'POST',
      body: { target, confirm: true }
    });
    if (data.user) setUser(data.user);
    return data;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        meta,
        health,
        loading,
        isOnline,
        reconnecting,
        refreshHealthAndSession,
        login,
        register,
        logout,
        updatePreferences,
        resetDemo
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
