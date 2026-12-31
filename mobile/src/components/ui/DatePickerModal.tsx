import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from 'react-native';

import { getAppPalette, getCardShadow } from '@/constants/ui-theme';

interface DatePickerModalProps {
  visible: boolean;
  selectedDate: string;
  onSelectDate: (isoDate: string) => void;
  onClose: () => void;
}

const MONTH_NAMES_TR = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];

const WEEKDAYS_TR = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function DatePickerModal({
  visible,
  selectedDate,
  onSelectDate,
  onClose,
}: DatePickerModalProps) {
  const isDark = useColorScheme() === 'dark';
  const palette = getAppPalette(isDark);
  const cardShadow = getCardShadow(isDark);

  const today = new Date();
  const todayIso = toIsoDate(today.getFullYear(), today.getMonth(), today.getDate());

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());

  useEffect(() => {
    if (visible && /^\d{4}-\d{2}-\d{2}$/.test(selectedDate)) {
      const [y, m] = selectedDate.split('-').map(Number);
      if (y && m) {
        setViewYear(y);
        setViewMonth(m - 1);
      }
    }
  }, [visible, selectedDate]);

  const firstDayJs = new Date(viewYear, viewMonth, 1).getDay();
  const startOffset = (firstDayJs + 6) % 7; // Pazartesi=0
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const cells: (number | null)[] = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);

  function goPrevMonth() {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function goNextMonth() {
    const isCurrentMonth =
      viewYear === today.getFullYear() && viewMonth === today.getMonth();
    if (isCurrentMonth) return;
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  const canGoNext =
    viewYear < today.getFullYear() ||
    (viewYear === today.getFullYear() && viewMonth < today.getMonth());

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[
            styles.sheet,
            { backgroundColor: palette.card, borderColor: palette.border },
            cardShadow,
          ]}
          onPress={(e) => e.stopPropagation()}>
          <View style={styles.headerRow}>
            <Pressable
              onPress={goPrevMonth}
              hitSlop={10}
              style={[styles.navBtn, { backgroundColor: palette.chipBg }]}>
              <Ionicons name="chevron-back" size={18} color={palette.text} />
            </Pressable>
            <Text style={[styles.monthTitle, { color: palette.text }]}>
              {MONTH_NAMES_TR[viewMonth]} {viewYear}
            </Text>
            <Pressable
              onPress={goNextMonth}
              disabled={!canGoNext}
              hitSlop={10}
              style={[
                styles.navBtn,
                { backgroundColor: palette.chipBg, opacity: canGoNext ? 1 : 0.35 },
              ]}>
              <Ionicons name="chevron-forward" size={18} color={palette.text} />
            </Pressable>
          </View>

          <View style={styles.weekdaysRow}>
            {WEEKDAYS_TR.map((wd) => (
              <Text key={wd} style={[styles.weekdayText, { color: palette.muted }]}>
                {wd}
              </Text>
            ))}
          </View>

          <View style={styles.grid}>
            {cells.map((day, idx) => {
              if (day === null) {
                return <View key={`empty-${idx}`} style={styles.dayCell} />;
              }
              const iso = toIsoDate(viewYear, viewMonth, day);
              const isSelected = iso === selectedDate;
              const isFuture = iso > todayIso;
              const isToday = iso === todayIso;
              return (
                <Pressable
                  key={iso}
                  disabled={isFuture}
                  onPress={() => {
                    onSelectDate(iso);
                    onClose();
                  }}
                  style={[
                    styles.dayCell,
                    isSelected && { backgroundColor: palette.primary },
                    !isSelected && isToday && { borderWidth: 1.5, borderColor: palette.primary },
                  ]}>
                  <Text
                    style={[
                      styles.dayText,
                      {
                        color: isSelected
                          ? '#FFFFFF'
                          : isFuture
                            ? palette.muted
                            : palette.text,
                        opacity: isFuture ? 0.35 : 1,
                        fontWeight: isSelected || isToday ? '800' : '600',
                      },
                    ]}>
                    {day}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            onPress={onClose}
            style={[styles.closeBtn, { borderColor: palette.border }]}>
            <Text style={[styles.closeBtnText, { color: palette.muted }]}>Kapat</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(7, 12, 26, 0.58)',
    justifyContent: 'center',
    padding: 20,
  },
  sheet: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  navBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  weekdaysRow: {
    flexDirection: 'row',
  },
  weekdayText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11.5,
    fontWeight: '700',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.285%',
    aspectRatio: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: {
    fontSize: 13.5,
  },
  closeBtn: {
    borderRadius: 13,
    borderWidth: 1,
    paddingVertical: 11,
    alignItems: 'center',
    marginTop: 2,
  },
  closeBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
});
