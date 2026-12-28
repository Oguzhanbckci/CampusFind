import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { SmartAlertBanner } from '@/components/notifications/SmartAlertBanner';
import { AuthProvider } from '@/context/AuthContext';
import { NotificationsProvider } from '@/context/NotificationsContext';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();

  useEffect(() => {
    void SplashScreen.hideAsync();
  }, []);

  return (
    <AuthProvider>
      <NotificationsProvider>
        <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
          <Stack>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen
              name="auth"
              options={{ presentation: 'modal', title: 'Giriş Yap / Kayıt Ol' }}
            />
            <Stack.Screen
              name="items/[id]"
              options={{ title: 'İlan Detayı', headerBackTitle: 'Geri' }}
            />
            <Stack.Screen
              name="claims/[id]"
              options={{ title: 'Doğrulama & Teslim', headerBackTitle: 'Geri' }}
            />
          </Stack>
          <SmartAlertBanner />
        </ThemeProvider>
      </NotificationsProvider>
    </AuthProvider>
  );
}
