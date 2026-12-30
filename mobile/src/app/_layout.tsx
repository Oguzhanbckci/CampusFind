import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { AnimatedIntroOverlay } from '@/components/branding/AnimatedIntroOverlay';
import { SmartAlertBanner } from '@/components/notifications/SmartAlertBanner';
import { AuthProvider } from '@/context/AuthContext';
import { NotificationsProvider } from '@/context/NotificationsContext';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  useEffect(() => {
    void SplashScreen.hideAsync();
  }, []);

  return (
    <AuthProvider>
      <NotificationsProvider>
        <ThemeProvider value={isDark ? DarkTheme : DefaultTheme}>
          <StatusBar style={isDark ? 'light' : 'dark'} />
          <Stack
            screenOptions={{
              headerStyle: {
                backgroundColor: isDark ? '#0B1222' : '#FFFFFF',
              },
              headerTintColor: isDark ? '#F8FAFC' : '#0F172A',
              headerTitleStyle: {
                fontWeight: '800',
                fontSize: 16,
              },
              headerShadowVisible: false,
            }}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen
              name="auth"
              options={{ presentation: 'modal', title: 'CampusFind Hesabı' }}
            />
            <Stack.Screen
              name="account/my-items"
              options={{ title: 'İlanlarım', headerBackTitle: 'Hesabım' }}
            />
            <Stack.Screen
              name="account/messages"
              options={{ title: 'Mesaj Kutusu', headerBackTitle: 'Hesabım' }}
            />
            <Stack.Screen
              name="items/[id]"
              options={{ title: 'İlan Detayı', headerBackTitle: 'Geri' }}
            />
            <Stack.Screen
              name="claims/[id]"
              options={{ title: 'Sohbet & Teslim', headerBackTitle: 'Mesajlar' }}
            />
          </Stack>
          <SmartAlertBanner />
          <AnimatedIntroOverlay />
        </ThemeProvider>
      </NotificationsProvider>
    </AuthProvider>
  );
}
