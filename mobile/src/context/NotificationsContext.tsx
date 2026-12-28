import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { useAuth } from '@/context/AuthContext';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/services/api';
import {
  configureLocalNotificationHandler,
  ensureNotificationPermission,
  triggerLocalMatchNotification,
} from '@/services/localNotifications';
import { supabase } from '@/services/supabase';
import type { NotificationRecord } from '@/types/api.types';

interface NotificationsContextValue {
  notifications: NotificationRecord[];
  unreadCount: number;
  loading: boolean;
  activeBanner: NotificationRecord | null;
  refreshNotifications: (silent?: boolean) => Promise<void>;
  markAsRead: (notificationId: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  dismissBanner: () => void;
}

const NotificationsContext = createContext<NotificationsContextValue | null>(null);
const FALLBACK_POLL_MS = 12_000;

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { session, profile, isAuthenticated } = useAuth();
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeBanner, setActiveBanner] = useState<NotificationRecord | null>(null);

  const knownIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const refreshNotifications = useCallback(
    async (silent = false) => {
      if (!session?.access_token) {
        setNotifications([]);
        knownIdsRef.current.clear();
        initializedRef.current = false;
        return;
      }

      if (!silent) setLoading(true);
      try {
        const list = await fetchNotifications(session.access_token);
        setNotifications(list);

        if (!initializedRef.current) {
          knownIdsRef.current = new Set(list.map((n) => n.id));
          initializedRef.current = true;
          return;
        }

        const freshUnread = list.filter(
          (item) => !item.is_read && !knownIdsRef.current.has(item.id)
        );
        for (const item of list) {
          knownIdsRef.current.add(item.id);
        }

        if (freshUnread.length > 0) {
          const newest = freshUnread[0];
          setActiveBanner(newest);
          void triggerLocalMatchNotification(newest.title, newest.body, {
            notificationId: newest.id,
            targetItemId: newest.target_item_id ?? null,
          });
        }
      } catch {
        // Baglanti koparsa mevcut listeyi koru
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [session?.access_token]
  );

  useEffect(() => {
    configureLocalNotificationHandler();
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !session?.access_token || !profile?.id) {
      setNotifications([]);
      setActiveBanner(null);
      knownIdsRef.current.clear();
      initializedRef.current = false;
      return;
    }

    void ensureNotificationPermission();
    void refreshNotifications(false);

    const interval = setInterval(() => {
      void refreshNotifications(true);
    }, FALLBACK_POLL_MS);

    const channel = supabase
      ? supabase
          .channel(`notifications-user-${profile.id}`)
          .on(
            'postgres_changes',
            {
              event: 'INSERT',
              schema: 'public',
              table: 'notifications',
              filter: `user_id=eq.${profile.id}`,
            },
            () => {
              void refreshNotifications(true);
            }
          )
          .subscribe()
      : null;

    return () => {
      clearInterval(interval);
      if (channel && supabase) void supabase.removeChannel(channel);
    };
  }, [isAuthenticated, profile?.id, refreshNotifications, session?.access_token]);

  const markAsRead = useCallback(
    async (notificationId: string) => {
      setNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, is_read: true } : n))
      );
      if (activeBanner?.id === notificationId) setActiveBanner(null);
      if (!session?.access_token) return;
      try {
        await markNotificationRead(session.access_token, notificationId);
      } catch {
        void refreshNotifications(true);
      }
    },
    [activeBanner?.id, refreshNotifications, session?.access_token]
  );

  const markAllAsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setActiveBanner(null);
    if (!session?.access_token) return;
    try {
      await markAllNotificationsRead(session.access_token);
    } catch {
      void refreshNotifications(true);
    }
  }, [refreshNotifications, session?.access_token]);

  const dismissBanner = useCallback(() => setActiveBanner(null), []);

  return (
    <NotificationsContext.Provider
      value={{
        notifications,
        unreadCount,
        loading,
        activeBanner,
        refreshNotifications,
        markAsRead,
        markAllAsRead,
        dismissBanner,
      }}>
      {children}
    </NotificationsContext.Provider>
  );
}

export function useNotifications(): NotificationsContextValue {
  const ctx = useContext(NotificationsContext);
  if (!ctx) throw new Error('useNotifications yalnızca NotificationsProvider içinde kullanılabilir.');
  return ctx;
}
