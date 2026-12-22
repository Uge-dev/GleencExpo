import { useState } from 'react';
import { Modal, Share, Pressable, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useAuth } from '@/hooks/use-auth';
import { useFeedState } from '@/features/feed/feed-state';
import type { FeedItem } from '@/features/feed/data';
import { api } from '@/services/api';
import { useLive, useServerQuery, rows } from './state';
import { Card, Heading, Button, Input, GText, Action, QueryState, Money, Notice } from './ui';
import { OrderBuilder } from './purchase';
import { pendingKey } from './pending';
function Percent({ value, onChange, max = 20 }: {
    value: number;
    onChange: (v: number) => void;
    max?: number;
}) { const { colors } = useAppTheme(), [width, setWidth] = useState(1); const update = (x: number) => onChange(Math.max(0, Math.min(max, Math.round(x / width * max)))); return <View style={{ gap: 10 }}><GText weight="bold">{value}%</GText><View accessibilityRole="adjustable" accessibilityLabel="Percentage" accessibilityValue={{ min: 0, max, now: value }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={e => onChange(Math.max(0, Math.min(max, value + (e.nativeEvent.actionName === 'increment' ? 1 : -1))))} onLayout={e => setWidth(e.nativeEvent.layout.width)} onStartShouldSetResponder={() => true} onResponderGrant={e => update(e.nativeEvent.locationX)} onResponderMove={e => update(e.nativeEvent.locationX)} style={{ height: 44, justifyContent: 'center' }}><View style={{ height: 8, borderRadius: 5, backgroundColor: colors.border }}><View style={{ height: 8, width: `${value / max * 100}%`, borderRadius: 5, backgroundColor: colors.text }}/></View><View style={{ position: 'absolute', left: `${value / max * 95}%`, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.text }}/></View></View>; }
function OfferComposer({ item, quantity, close }: { item: FeedItem; quantity: number; close: () => void }) {
  const live = useLive(), router = useRouter();
  const query = useServerQuery(() => api.products.get(item.remote!.productId), 'offer-product:' + item.id);
  const [discount, setDiscount] = useState(5), [variant, setVariant] = useState('');
  const [selected, setSelected] = useState<Record<string, number>>({});
  const [preview, setPreview] = useState<any>(null), [sent, setSent] = useState(false);
  const [requestDelivery, setRequestDelivery] = useState(false);
  const [country, setCountry] = useState('Nigeria'), [state, setState] = useState(''), [city, setCity] = useState('');
  const product = query.data;
  const components = (product?.ordering?.components || []).map(c => ({ id: c.id, quantity: selected[c.id] ?? c.min ?? 0 })).filter(c => c.quantity > 0);
  const selection = { productId: item.remote!.productId, postId: item.remote!.postId, quantity, ...(variant ? { variantId: variant } : {}), components };
  return <Card><Heading>Make an offer</Heading><GText>{item.name}</GText>
    <Percent value={discount} onChange={value => { setPreview(null); setDiscount(value); }}/><GText>Listed price</GText><Money amount={item.priceKobo * quantity}/>
    {preview ? <><Money amount={preview.totalKobo}/><GText tone="muted">Delivery is confirmed at checkout.</GText></> : null}
    <QueryState query={query}>{product?.variants?.map(v => <Button key={v.id} secondary title={(variant === v.id ? '✓ ' : '') + [v.size, v.color].filter(Boolean).join(' · ')} onPress={() => setVariant(v.id)}/>)}</QueryState>
    {product?.ordering?.components?.map(c => <Input key={c.id} label={`${c.name} (${c.unit})`} value={String(selected[c.id] ?? c.min ?? 0)} onChange={v => { setPreview(null); setSelected(values => ({ ...values, [c.id]: /^\d+$/.test(v) ? Math.min(c.max ?? 99, Number(v)) : 0 })); }} numeric/>)}
    {!product?.deliveryRestriction ? <Button secondary title={requestDelivery ? '✓ Request delivery to another area' : 'Request delivery to another area'} onPress={() => setRequestDelivery(value => !value)}/> : <GText tone="muted">This product has fixed delivery areas. The seller can update them in the product editor.</GText>}
    {requestDelivery && !product?.deliveryRestriction ? <><Input label="Country" value={country} onChange={setCountry}/><Input label="State or region" value={state} onChange={setState}/><Input label="City (optional)" value={city} onChange={setCity}/><GText tone="muted">If the seller approves, this product becomes available to everyone in that area at the confirmed delivery fee.</GText></> : null}
    <Action title="Calculate offer total" secondary run={async () => { const result = await live.perform(() => api.offers.preview({ ...selection, discountPercent: discount })); if (result) setPreview(result); }}/>
    <Action title={sent ? 'Offer sent' : 'Send offer'} disabled={sent || !product} run={async () => {
      if (!product) return;
      if (requestDelivery && !product.deliveryRestriction && (!country.trim() || (country.trim().toLowerCase() === 'nigeria' && !state.trim()))) throw new Error('Enter the country and state for your delivery request.');
      const result = await live.perform(() => api.offers.create({ ...selection, discountPercent: discount, ...(requestDelivery && !product.deliveryRestriction ? { deliveryRequest: { country: country.trim(), state: state.trim(), city: city.trim() } } : {}) }));
      if (result) { setSent(true); close(); router.push({ pathname: '/offer', params: { id: String(result.id) } }); }
    }}/>
  </Card>;
}
function ReshareComposer({ item, close }: {
    item: FeedItem;
    close: () => void;
}) {
  const live = useLive(), { refreshFeed } = useFeedState(), [percent, setPercent] = useState(10);
  const reference = useServerQuery(() => api.products.get(item.remote!.productId), 'reshare-reference:' + item.id);
  const affiliate = reference.data?.affiliateCommissionPercent || 0;
  const sellerFunded = affiliate >= 5 && affiliate <= 10;
  return <Card><Heading>Reshare and earn</Heading><GText>{item.name}</GText><GText>The original seller fulfils the order. Your commission remains held until release checks complete.</GText>
    <QueryState query={reference}>{reference.data ? <>{sellerFunded ? <><GText weight="bold">{affiliate}% seller-funded commission</GText><GText tone="muted">The seller pays your commission. The buyer's product price stays the same.</GText></> : <><Percent max={10} value={percent} onChange={setPercent}/><GText>Maximum markup: 10%</GText></>}<GText tone="muted">Buyer product price</GText><Money amount={reference.data.priceKobo + (sellerFunded ? 0 : Math.floor(reference.data.priceKobo * percent / 100))}/></> : null}</QueryState>
    <Action title="Publish reshare" disabled={!reference.data || reference.data.reshareEnabled === false} run={async () => { const result = await live.perform(() => api.posts.reshare(item.remote!.postId, { markupPercent: sellerFunded ? 0 : percent })); if (result) { await refreshFeed(); close(); } }}/></Card>;
}
function ShareComposer({ item, close }: {
    item: FeedItem;
    close: () => void;
}) { const {refreshFeed}=useFeedState();const { user } = useAuth(), live = useLive(), threads = useServerQuery(() => api.chat.list({ limit: 100 }), 'share-threads', !!user); return <Card><Heading>Share this product</Heading><GText>Sharing forwards the existing post. It does not change its price or create a commission.</GText><Action title="Share to another app" run={async () => { const base = String(live.capabilities.frontendUrl || ''); const url = new URL(base); if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)))
    throw new Error('The public sharing address is unavailable.'); url.pathname = '/products/' + encodeURIComponent(item.remote!.productId); url.search = new URLSearchParams({ post: item.remote!.postId }).toString(); const result = await Share.share({ message: item.name + '\n' + url.toString() }); if (result.action === Share.sharedAction && user){await live.perform(() => api.posts.event(item.remote!.postId, 'share'));await refreshFeed();} }}/><QueryState query={threads}>{rows(threads.data).map(t => <Action key={t.id} secondary title={'Send to ' + t.participant.name} run={async () => { if (!user)
    return; const body = { productId: item.remote!.productId, postId: item.remote!.postId }; const pending = await pendingKey(user.id, 'forward:' + t.id, body); const result = await live.perform(() => api.chat.send(t.id, body, pending.key)); if (result) {
    await pending.finish();
    await live.perform(() => api.posts.event(item.remote!.postId, 'share'));await refreshFeed();
    close();
} }}/>)}</QueryState></Card>; }
export function LiveFeedSheets() { const feed = useFeedState(), { colors } = useAppTheme(); const item = feed.purchaseTarget?.item || feed.reshareTarget || feed.shareTarget; const close = () => { feed.closePurchase(); feed.closeReshare(); feed.closeShare(); }; if (!item?.remote)
    return null; return <Modal transparent visible animationType="slide" onRequestClose={close}><View style={{ flex: 1, backgroundColor: '#0009', justifyContent: 'flex-end' }}><View style={{ maxHeight: '92%', backgroundColor: colors.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, paddingBottom: 30 }}><Pressable onPress={close} accessibilityLabel="Close product action" style={{ alignSelf: 'flex-end', padding: 10 }}><Ionicons name="close" size={24} color={colors.text}/></Pressable><ScrollView keyboardShouldPersistTaps="handled">{feed.purchaseTarget?.kind === 'quantity' ? <OrderBuilder productId={item.remote.productId} postId={item.remote.postId} initialQuantity={feed.purchaseTarget.quantity} onClose={close}/> : feed.purchaseTarget?.kind === 'offer' ? <OfferComposer item={item} quantity={feed.purchaseTarget.quantity} close={close}/> : feed.reshareTarget ? <ReshareComposer item={item} close={close}/> : <ShareComposer item={item} close={close}/>}</ScrollView></View></View></Modal>; }
