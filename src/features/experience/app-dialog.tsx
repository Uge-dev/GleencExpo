import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GText } from '@/components/gleenc/text';
import { useAppTheme } from '@/hooks/use-app-theme';

type DialogButton = { text?: string; style?: 'default' | 'cancel' | 'destructive'; onPress?: () => void };
type Dialog = { title: string; message?: string; buttons: DialogButton[] };
let present: ((dialog: Dialog) => void) | null = null;
const pending: Dialog[] = [];

/** App-owned alerts use one consistent sheet on Android and iOS. OS permissions remain system dialogs. */
export function showDialog(title: string, message?: string, buttons?: DialogButton[]) {
  const dialog = { title, message, buttons: buttons?.length ? buttons : [{ text: 'OK' }] };
  if (present) present(dialog);
  else pending.push(dialog);
}

export function AppDialogHost() {
  const { colors } = useAppTheme();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  useEffect(() => {
    present = setDialog;
    if (pending.length) setDialog(pending.shift() || null);
    return () => { present = null; };
  }, []);
  function dismiss(button?: DialogButton) {
    setDialog(pending.shift() || null);
    if (button?.onPress) Promise.resolve().then(button.onPress).catch(() => undefined);
  }
  return <Modal visible={!!dialog} transparent animationType="fade" onRequestClose={() => dismiss()} statusBarTranslucent>
    <View style={styles.backdrop}>
      <Pressable accessibilityLabel="Dismiss dialog" onPress={() => dismiss()} style={StyleSheet.absoluteFill}/>
      <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={[styles.icon, { backgroundColor: colors.surfaceSecondary }]}><Ionicons name="sparkles-outline" size={26} color={colors.primary}/></View>
        <GText weight="bold" style={[styles.title, { color: colors.text }]}>{dialog?.title}</GText>
        {dialog?.message ? <ScrollView style={{ maxHeight: 200 }}><GText style={[styles.message, { color: colors.textMuted }]}>{dialog.message}</GText></ScrollView> : null}
        <View style={styles.actions}>{dialog?.buttons.map((button, index) => {
          const primary = index === (dialog.buttons.length - 1) && button.style !== 'cancel';
          return <Pressable key={`${button.text || 'OK'}-${index}`} accessibilityRole="button" onPress={() => dismiss(button)} style={[styles.action, { backgroundColor: button.style === 'destructive' ? colors.error : primary ? colors.primary : colors.surfaceSecondary }]}><GText weight="bold" style={{ color: button.style === 'destructive' || primary ? '#fff' : colors.text }}>{button.text || 'OK'}</GText></Pressable>;
        })}</View>
      </View>
    </View>
  </Modal>;
}
const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,.58)', alignItems: 'center', justifyContent: 'center', padding: 22 },
  panel: { width: '100%', maxWidth: 380, borderWidth: 1, borderRadius: 25, padding: 21, gap: 12, alignItems: 'center' },
  icon: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 19, textAlign: 'center' },
  message: { fontSize: 14, lineHeight: 21, textAlign: 'center' },
  actions: { alignSelf: 'stretch', flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginTop: 7 },
  action: { flexGrow: 1, minWidth: 90, minHeight: 45, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 13 },
});
