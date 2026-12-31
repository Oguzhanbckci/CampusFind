import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

const rawSupabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? '';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';

export function normalizeSupabaseUrl(raw: string): string {
  return raw
    .trim()
    .replace(/\/+(rest|auth|storage|realtime)\/v1\/?$/i, '')
    .replace(/\/+$/, '');
}

const looksLikePlaceholder = (value: string): boolean =>
  !value || value.includes('YOUR_PROJECT_ID') || value.includes('YOUR_SUPABASE_ANON_KEY');

const supabaseUrl = normalizeSupabaseUrl(rawSupabaseUrl);

export const SUPABASE_PROJECT_URL = supabaseUrl;
export const SUPABASE_ANON_KEY = supabaseAnonKey;

export const isSupabaseConfigured: boolean =
  !looksLikePlaceholder(supabaseUrl) && !looksLikePlaceholder(supabaseAnonKey);

const isWebServerRender = Platform.OS === 'web' && typeof window === 'undefined';

const ssrSafeStorage = {
  getItem: async (key: string): Promise<string | null> => {
    if (isWebServerRender) return null;
    if (Platform.OS === 'web') {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return null;
      }
    }
    return AsyncStorage.getItem(key);
  },
  setItem: async (key: string, value: string): Promise<void> => {
    if (isWebServerRender) return;
    if (Platform.OS === 'web') {
      try {
        window.localStorage.setItem(key, value);
      } catch {
        // Tarayici depolama kisitliysa yoksay
      }
      return;
    }
    await AsyncStorage.setItem(key, value);
  },
  removeItem: async (key: string): Promise<void> => {
    if (isWebServerRender) return;
    if (Platform.OS === 'web') {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // Tarayici depolama kisitliysa yoksay
      }
      return;
    }
    await AsyncStorage.removeItem(key);
  },
};

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        storage: ssrSafeStorage,
        autoRefreshToken: !isWebServerRender,
        persistSession: !isWebServerRender,
        detectSessionInUrl: false,
      },
    })
  : null;
