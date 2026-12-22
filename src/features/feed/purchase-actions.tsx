import { showDialog } from '@/features/experience/app-dialog';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GText } from '@/components/gleenc/text';
import { useAppTheme } from '@/hooks/use-app-theme';
import { PURCHASE_API_VERSION, useFeedState } from './feed-state';
import type { FeedItem } from './data';

/** Quantity selection belongs to Add to Cart; this is only the private price offer. */
export function PurchaseActions({ item, quantity = 1, overlay = false }: { item: FeedItem; quantity?: number; overlay?: boolean }) {
  const { colors } = useAppTheme();
  const feed = useFeedState();
  const ink = overlay ? '#FFFFFF' : colors.text;
  function openOffer() {
    // An older provider must not dispatch to the wrong page or throw an
    // undefined-function error after only the component has been replaced.
    if (feed.purchaseApiVersion !== PURCHASE_API_VERSION || typeof feed.openPurchase !== 'function') {
      showDialog('Reload the app', 'The product controls have updated. Fully close the app and reconnect to the restarted development server.');
      return;
    }
    feed.openPurchase('offer', item, quantity);
  }
  if (item.remote && !item.remote.offersEnabled) return null;
  if (item.plan?.allowOffers === false) return null;
  return <View style={[styles.row, overlay ? styles.overlayRow : null]}>
    <Pressable accessibilityRole="button" accessibilityLabel="Bargain price" disabled={!item.stock} hitSlop={6}
      onPress={openOffer} style={({ pressed }) => [styles.button, overlay && styles.overlayButton, { backgroundColor: overlay ? 'rgba(255,255,255,0.18)' : colors.surfaceSecondary, opacity: !item.stock ? .45 : pressed ? .8 : 1, transform: [{ scale: pressed ? .98 : 1 }] }]}>
      <Ionicons name="pricetag-outline" size={overlay ? 16 : 20} color={ink} /><GText weight="bold" style={{ color: ink, fontSize: overlay ? 12 : 14, lineHeight: overlay ? 17 : 20 }}>Bargain price</GText>
    </Pressable>
  </View>;
}
const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', marginVertical: 5 }, overlayRow: { marginTop: 8, marginBottom: 6 }, button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 38, paddingHorizontal: 11, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.22)' }, overlayButton: { minHeight: 31, paddingHorizontal: 8, gap: 4 } });
