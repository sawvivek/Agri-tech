import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest } from '../api/client.js';
import { useAuth } from './AuthContext.jsx';

const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [preferences, setPreferences] = useState({
    urgentEnabled: true,
    attentionEnabled: true,
    infoEnabled: true,
    favourableEnabled: true,
    toastEnabled: true
  });
  const [toasts, setToasts] = useState([]);

  const refreshNotifications = useCallback(async () => {
    if (!user) {
      setItems([]);
      setUnreadCount(0);
      return;
    }
    try {
      const data = await apiRequest('/api/notifications');
      setItems(data.items || []);
      setUnreadCount(Number(data.unreadCount || 0));
      if (data.preferences) setPreferences(data.preferences);
    } catch (_err) {
      // Handled gracefully by offline / DB banners
    }
  }, [user]);

  useEffect(() => {
    refreshNotifications();
  }, [refreshNotifications]);

  const pushToast = useCallback((toast) => {
    const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    setToasts((prev) => [...prev.slice(-2), { id, category: toast.category || 'info', ...toast }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 6000);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const markRead = async (id) => {
    const data = await apiRequest(`/api/notifications/${id}/read`, { method: 'POST' });
    setItems(data.items || []);
    setUnreadCount(Number(data.unreadCount || 0));
  };

  const markAllRead = async () => {
    const data = await apiRequest('/api/notifications/read-all', { method: 'POST' });
    setItems(data.items || []);
    setUnreadCount(Number(data.unreadCount || 0));
  };

  const dismissNotification = async (id) => {
    const data = await apiRequest(`/api/notifications/${id}/dismiss`, { method: 'POST' });
    setItems(data.items || []);
    setUnreadCount(Number(data.unreadCount || 0));
  };

  const savePreferences = async (nextPrefs) => {
    const data = await apiRequest('/api/notifications/preferences', {
      method: 'PUT',
      body: nextPrefs
    });
    if (data.preferences) setPreferences(data.preferences);
  };

  return (
    <NotificationContext.Provider
      value={{
        items,
        unreadCount,
        preferences,
        toasts,
        pushToast,
        dismissToast,
        refreshNotifications,
        markRead,
        markAllRead,
        dismissNotification,
        savePreferences
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  return useContext(NotificationContext);
}
