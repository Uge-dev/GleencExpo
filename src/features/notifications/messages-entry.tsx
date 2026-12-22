import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GText } from '@/components/gleenc/text';
import { useAppTheme } from '@/hooks/use-app-theme';

export function MessagesEntry({ unreadCount, onPress }: { unreadCount: number; onPress: () => void }) {
  const { colors } = useAppTheme();
  const count = Math.max(0, unreadCount || 0);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={count ? `Messages, ${count} unread` : 'Messages'}
      onPress={onPress}
      style={({ pressed }) => [activityListStyles.row, { borderBottomColor: colors.border, opacity: pressed ? 0.65 : 1 }]}>
      <View style={[activityListStyles.icon, { backgroundColor: colors.primary }]}>
        <Ionicons name="flash" size={26} color="#FFFFFF"/>
      </View>
      <GText weight="bold" style={styles.title}>Messages</GText>
      {count > 0 ? (
        <View style={[styles.badge, { backgroundColor: colors.primary }]}>
          <GText tone="white" weight="bold" style={{ fontSize: 12 }}>{count > 99 ? '99+' : count}</GText>
        </View>
      ) : null}
      <Ionicons name="chevron-forward" size={18} color={colors.textMuted}/>
    </Pressable>
  );
}

export const activityListStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 76, paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth },
  icon: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
});

const styles = StyleSheet.create({
  title: { flex: 1, fontSize: 16 },
  badge: { minWidth: 24, height: 24, paddingHorizontal: 6, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
