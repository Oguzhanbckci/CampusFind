import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useNotifications } from '@/context/NotificationsContext';

export function SmartAlertBanner() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { activeBanner, dismissBanner, markAsRead } = useNotifications();

  if (!activeBanner) return null;

  async function handleInspect() {
    if (!activeBanner) return;
    await markAsRead(activeBanner.id);
    if (activeBanner.target_item_id) {
      router.push(`/items/${activeBanner.target_item_id}`);
    } else {
      router.push('/(tabs)/notifications');
    }
  }

  return (
    <View style={[styles.container, { top: Math.max(insets.top, 10) + 6 }]} pointerEvents="box-none">
      <Pressable onPress={() => void handleInspect()} style={styles.banner}>
        <View style={styles.iconCircle}>
          <Ionicons name="sparkles" size={18} color="#FFFFFF" />
        </View>
        <View style={styles.textCol}>
          <Text style={styles.title} numberOfLines={1}>{activeBanner.title}</Text>
          <Text style={styles.body} numberOfLines={2}>{activeBanner.body}</Text>
        </View>
        <View style={styles.actionCol}>
          <Pressable onPress={dismissBanner} hitSlop={10} style={styles.closeBtn}>
            <Ionicons name="close" size={18} color="#CBD5E1" />
          </Pressable>
          <Text style={styles.inspectText}>İncele</Text>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { position: 'absolute', left: 14, right: 14, zIndex: 999 },
  banner: {
    backgroundColor: '#0F172A',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#3B82F6',
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
  },
  iconCircle: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#2563EB', alignItems: 'center', justifyContent: 'center' },
  textCol: { flex: 1, gap: 2 },
  title: { color: '#F8FAFC', fontSize: 13, fontWeight: '800' },
  body: { color: '#CBD5E1', fontSize: 12, lineHeight: 16 },
  actionCol: { alignItems: 'flex-end', justifyContent: 'space-between', gap: 6 },
  closeBtn: { padding: 2 },
  inspectText: { color: '#60A5FA', fontSize: 11, fontWeight: '700' },
});
