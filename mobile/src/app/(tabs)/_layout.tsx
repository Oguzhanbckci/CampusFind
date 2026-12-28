import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useColorScheme } from 'react-native';

import { useNotifications } from '@/context/NotificationsContext';

export default function TabsLayout() {
  const isDark = useColorScheme() === 'dark';
  const { unreadCount } = useNotifications();

  const activeColor = isDark ? '#60A5FA' : '#2563EB';
  const inactiveColor = isDark ? '#94A3B8' : '#64748B';
  const barBg = isDark ? '#0F172A' : '#FFFFFF';
  const barBorder = isDark ? '#1E293B' : '#E2E8F0';

  const resolveIconColor = (color: unknown, focused: boolean): string =>
    typeof color === 'string' ? color : focused ? activeColor : inactiveColor;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: activeColor,
        tabBarInactiveTintColor: inactiveColor,
        tabBarStyle: { backgroundColor: barBg, borderTopColor: barBorder },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Keşfet',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'search' : 'search-outline'} color={resolveIconColor(color, focused)} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="campus-map"
        options={{
          title: 'Harita',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'map' : 'map-outline'} color={resolveIconColor(color, focused)} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="create"
        options={{
          title: 'İlan Ver',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'add-circle' : 'add-circle-outline'} color={resolveIconColor(color, focused)} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="notifications"
        options={{
          title: 'Bildirimler',
          tabBarBadge: unreadCount > 0 ? unreadCount : undefined,
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'notifications' : 'notifications-outline'} color={resolveIconColor(color, focused)} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Hesabım',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'person-circle' : 'person-circle-outline'} color={resolveIconColor(color, focused)} size={size} />
          ),
        }}
      />
    </Tabs>
  );
}
