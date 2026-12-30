import type { ComponentProps } from 'react';
import { Platform, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export type IoniconName = ComponentProps<typeof Ionicons>['name'];

// eslint-disable-next-line @typescript-eslint/no-require-imports
export const KASTAMONU_UNI_LOGO = require('../../assets/images/kastamonu-uni-logo.png');

export interface CategoryVisual {
  icon: IoniconName;
  accent: string;
  softLight: string;
  softDark: string;
}

export const CATEGORY_VISUALS: Record<string, CategoryVisual> = {
  elektronik: {
    icon: 'headset-outline',
    accent: '#4F46E5',
    softLight: '#EEF2FF',
    softDark: '#1E1B4B',
  },
  kisisel: {
    icon: 'wallet-outline',
    accent: '#D97706',
    softLight: '#FEF3C7',
    softDark: '#451A03',
  },
  canta_giyim: {
    icon: 'bag-handle-outline',
    accent: '#7C3AED',
    softLight: '#F5F3FF',
    softDark: '#2E1065',
  },
  egitim: {
    icon: 'book-outline',
    accent: '#0284C7',
    softLight: '#E0F2FE',
    softDark: '#0C4A6E',
  },
  diger: {
    icon: 'water-outline',
    accent: '#0D9488',
    softLight: '#CCFBF1',
    softDark: '#134E4A',
  },
};

export function getCategoryVisual(mainCategory: string): CategoryVisual {
  const alias =
    mainCategory === 'canta'
      ? 'canta_giyim'
      : mainCategory === 'cuzdan_kart'
        ? 'kisisel'
        : mainCategory;
  return (
    CATEGORY_VISUALS[alias] ?? {
      icon: 'cube-outline',
      accent: '#2563EB',
      softLight: '#EFF6FF',
      softDark: '#172554',
    }
  );
}

export const COLOR_HEX_MAP: Record<string, string> = {
  siyah: '#111827',
  beyaz: '#F8FAFC',
  koyu_gri: '#374151',
  gri: '#9CA3AF',
  gumus: '#CBD5E1',
  lacivert: '#1E3A8A',
  mavi: '#2563EB',
  turkuaz: '#06B6D4',
  yesil: '#10B981',
  sari: '#FACC15',
  turuncu: '#F97316',
  kirmizi: '#EF4444',
  bordo: '#881337',
  pembe: '#EC4899',
  mor: '#8B5CF6',
  bej: '#E7D8C9',
  kahverengi: '#78350F',
  altin: '#D97706',
};

export function getAppPalette(isDark: boolean) {
  return isDark
    ? {
        bg: '#070C18',
        card: '#10182B',
        elevated: '#162038',
        border: '#1F2D4A',
        text: '#F8FAFC',
        muted: '#94A3B8',
        primary: '#3B82F6',
        primarySoft: '#172554',
        crimson: '#EF4444',
        crimsonSoft: '#450A0A',
        emerald: '#10B981',
        emeraldSoft: '#064E3B',
        amber: '#F59E0B',
        amberSoft: '#451A03',
        inputBg: '#0B1222',
        trackBg: '#0B1222',
        chipBg: '#17223B',
        heroBg: '#0D1528',
        heroBorder: '#243456',
      }
    : {
        bg: '#F3F6FC',
        card: '#FFFFFF',
        elevated: '#FFFFFF',
        border: '#E4EAF4',
        text: '#0F172A',
        muted: '#5B6B82',
        primary: '#2563EB',
        primarySoft: '#EFF6FF',
        crimson: '#DC2626',
        crimsonSoft: '#FEF2F2',
        emerald: '#059669',
        emeraldSoft: '#ECFDF5',
        amber: '#D97706',
        amberSoft: '#FFFBEB',
        inputBg: '#F8FAFD',
        trackBg: '#E9EEF7',
        chipBg: '#EDF2F9',
        heroBg: '#0B1328',
        heroBorder: '#1E2D52',
      };
}

export function getCardShadow(isDark: boolean): ViewStyle {
  if (Platform.OS === 'web') {
    return {
      boxShadow: isDark
        ? '0px 8px 24px rgba(0, 0, 0, 0.35)'
        : '0px 8px 22px rgba(15, 23, 42, 0.06)',
    } as ViewStyle;
  }
  return {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: isDark ? 0.32 : 0.06,
    shadowRadius: 14,
    elevation: 3,
  };
}
