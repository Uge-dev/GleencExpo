import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppTheme } from '@/hooks/use-app-theme';
import { GText } from '@/components/gleenc/text';

export function CompletionScreen({ title, message, primary, onPrimary, secondary, onSecondary }: {
  title: string; message: string; primary: string; onPrimary: () => void;
  secondary?: string; onSecondary?: () => void;
}) {
  const { colors } = useAppTheme();
  return <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
    <Animated.View entering={ZoomIn.springify().damping(13)} style={[styles.icon, { backgroundColor: colors.successLight }]}>
      <Ionicons name="checkmark" size={56} color={colors.success}/>
    </Animated.View>
    <Animated.View entering={FadeInDown.delay(180)} style={styles.copy}>
      <GText weight="bold" style={[styles.title, { color: colors.text }]}>{title}</GText>
      <GText tone="muted" style={styles.message}>{message}</GText>
    </Animated.View>
    <Animated.View entering={FadeInDown.delay(350)} style={styles.actions}>
      <Pressable accessibilityRole="button" onPress={onPrimary} style={[styles.primary, { backgroundColor: colors.primary }]}><GText weight="bold" style={{ color: '#FFFFFF' }}>{primary}</GText><Ionicons name="arrow-forward" size={20} color="#FFFFFF"/></Pressable>
      {secondary && onSecondary ? <Pressable accessibilityRole="button" onPress={onSecondary} style={[styles.secondary, { borderColor: colors.border }]}><GText weight="bold">{secondary}</GText></Pressable> : null}
    </Animated.View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({ screen: { flex: 1, justifyContent: 'center', padding: 28, gap: 24 }, icon: { width: 114, height: 114, borderRadius: 57, justifyContent: 'center', alignItems: 'center', alignSelf: 'center' }, copy: { gap: 12, alignItems: 'center' }, title: { fontSize: 30, textAlign: 'center' }, message: { fontSize: 15, lineHeight: 23, textAlign: 'center' }, actions: { gap: 12, marginTop: 14 }, primary: { minHeight: 54, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }, secondary: { minHeight: 52, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' } });
