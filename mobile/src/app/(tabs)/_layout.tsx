import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { Platform, StyleSheet, View, useColorScheme } from 'react-native';

import { getAppPalette } from '@/constants/ui-theme';
import { useNotifications } from '@/context/NotificationsContext';

export default function TabsLayout() {
  const isDark = useColorScheme() === 'dark';
  const palette = getAppPalette(isDark);
  const { unreadCount } = useNotifications();

  const activeColor = palette.primary;
  const inactiveColor = isDark ? '#7C8BA1' : '#64748B';

  const resolveIconColor = (color: unknown, focused: boolean): string =>
    typeof color === 'string' ? color : focused ? activeColor : inactiveColor;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: activeColor,
        tabBarInactiveTintColor: inactiveColor,
        tabBarStyle: {
          backgroundColor: palette.card,
          borderTopColor: palette.border,
          borderTopWidth: 1,
          height: Platform.OS === 'ios' ? 86 : 66,
          paddingTop: 6,
          paddingBottom: Platform.OS === 'ios' ? 24 : 8,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Keşfet',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'compass' : 'compass-outline'}
              color={resolveIconColor(color, focused)}
              size={23}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="campus-map"
        options={{
          title: 'Harita',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'map' : 'map-outline'}
              color={resolveIconColor(color, focused)}
              size={22}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="create"
        options={{
          title: 'İlan Ver',
          tabBarIcon: ({ focused }) => (
            <View
              style={[
                styles.createFab,
                {
                  backgroundColor: focused ? '#DC2626' : palette.primary,
                },
              ]}>
              <Ionicons name="add" color="#FFFFFF" size={24} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="notifications"
        options={{
          title: 'Bildirimler',
          tabBarBadge: unreadCount > 0 ? unreadCount : undefined,
          tabBarBadgeStyle: {
            backgroundColor: '#DC2626',
            color: '#FFFFFF',
            fontSize: 10,
            fontWeight: '800',
          },
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'notifications' : 'notifications-outline'}
              color={resolveIconColor(color, focused)}
              size={22}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Hesabım',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'person' : 'person-outline'}
              color={resolveIconColor(color, focused)}
              size={22}
            />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  createFab: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -4,
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 8,
    elevation: 4,
  },
});
