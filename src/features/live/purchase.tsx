import { showDialog } from '@/features/experience/app-dialog';
import { LocationLgaPicker } from './product-delivery-picker';
import { PRODUCT_DELIVERY_UNAVAILABLE, deliveryCoverageError } from './delivery-location';
import { useEffect, useMemo, useRef,useState } from 'react';
import { Image, Modal, Pressable, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '@/services/api';
import { getApiErrorMessage } from '@/services/api-client';
import type { Product, Selection, Quote, Checkout } from '@/services/gleenc-api';
import { useAuth } from '@/hooks/use-auth';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useLive, useServerQuery, object, rows } from './state';
import { Page, Card, Heading, Button, Input, Chips, GText, Action, QueryState, Member, Money, Notice, Toggle } from './ui';
import { pendingKey } from './pending';
import * as WebBrowser from 'expo-web-browser';
import { CompletionScreen } from '@/features/experience/completion-screen';
function sellerGroups<T>(items: T[], info: (row: T) => { id: string; name: string }) {
  const groups = new Map<string, { id: string; name: string; items: T[] }>();
  for (const item of items) {
    const { id, name } = info(item);
    if (!groups.has(id)) groups.set(id, { id, name, items: [] });
    groups.get(id)!.items.push(item);
  }
  return [...groups.values()];
}
export function OrderBuilder({ productId, postId, offerId, initialQuantity = 1, initialSelection, onClose }: {
    productId: string;
    postId?: string;
    offerId?: string;
    initialQuantity?: number;
    initialSelection?: Selection;
    onClose?: () => void;
}) {
    const {user}=useAuth();const [quoteError,setQuoteError]=useState('');const live = useLive(), router = useRouter(), productQuery = useServerQuery(() => api.products.get(productId), 'ordering:' + productId), product = productQuery.data;
    const [quantityText, setQuantityText] = useState(String(initialQuantity)), [variantId, setVariant] = useState(initialSelection?.variantId || ''), [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({}), [components, setComponents] = useState<Record<string, number>>(Object.fromEntries((initialSelection?.components || []).map(c => [c.id, c.quantity]))), [quote, setQuote] = useState<Quote | null>(null), [added, setAdded] = useState<string | null>(null);
    const [separateShipment, setSeparateShipment] = useState(false);
    useEffect(() => { if (!separateShipment) return; const timer = setTimeout(() => setSeparateShipment(false), 6000); return () => clearTimeout(timer); }, [separateShipment]);
    const quantity = Number(quantityText);
    const quantityValid = /^\d+$/.test(quantityText) && quantity >= 1 && quantity <= Number(product?.stock || 0);
    useEffect(() => { if (product?.ordering?.components?.length && !initialSelection)
        setComponents(Object.fromEntries(product.ordering.components.filter(c => (c.min || 0) > 0).map(c => [c.id, c.min!]))); }, [product?.id]);
    useEffect(() => { setQuote(null); setAdded(null); setSeparateShipment(false); }, [quantity, variantId, components, productId]);
    const variantLabels = (v: NonNullable<Product['variants']>[number]) => v.labels || { ...(v.size ? { Size: v.size } : {}), ...(v.color ? { Color: v.color } : {}) };
    const optionNames = [...new Set((product?.variants || []).flatMap(variant => Object.keys(variantLabels(variant))))];
    useEffect(() => {
        const existing = product?.variants?.find(variant => variant.id === variantId);
        if (existing) setSelectedOptions(variantLabels(existing));
        else if (product?.variants?.length === 1) {
            setVariant(product.variants[0].id);
            setSelectedOptions(variantLabels(product.variants[0]));
        }
    }, [product?.id, product?.version]);
    function chooseOption(name: string, value: string) {
        const next = { ...selectedOptions, [name]: value };
        setSelectedOptions(next);
        const match = product?.variants?.find(variant => optionNames.every(option => variantLabels(variant)[option] === next[option]));
        setVariant(match?.id || '');
    }
    const selection: Selection = { productId, quantity, ...(postId ? { postId } : {}), ...(offerId ? { offerId } : {}), ...(variantId ? { variantId } : {}), components: Object.entries(components).filter(([, quantity]) => quantity > 0).map(([id, quantity]) => ({ id, quantity })) };
    const selectionKey=JSON.stringify(selection),latestSelection=useRef(selectionKey);latestSelection.current=selectionKey;
    useEffect(()=>{let active=true;setQuoteError('');if(!product||!user||!quantityValid||(product.variants?.length&&!variantId))return;const timer=setTimeout(()=>{void api.quote(selection).then(result=>{if(active&&latestSelection.current===selectionKey)setQuote(result);}).catch(error=>{if(active)setQuoteError(getApiErrorMessage(error));});},350);return()=>{active=false;clearTimeout(timer);};},[selectionKey,product?.id,product?.version,user?.id,quantityValid]);
    return <Card><Heading>{product?.name || 'Choose your order'}</Heading><QueryState query={productQuery}>{product ? <>
 <GText>{product.description}</GText><Money amount={product.priceKobo}/>
 <Input label={`Quantity (${product.ordering?.unit || 'piece'})`} value={quantityText} onChange={v => { if (!/^\d*$/.test(v)) return; setQuantityText(v && Number(v) > product.stock ? String(product.stock) : v); }} numeric maxLength={6} error={!quantityValid ? `Enter 1 to ${product.stock} available ${product.ordering?.unit || 'pieces'}.` : ''}/>
 {product.variants?.length ? <>{optionNames.map(name => <View key={name} style={{ gap: 6 }}><Heading>Choose {name.toLowerCase()}</Heading><Chips items={[...new Set(product.variants!.map(variant => variantLabels(variant)[name]).filter(Boolean))]} value={selectedOptions[name] || ''} onChange={value => chooseOption(name, value)}/></View>)}</> : null}
 {product.ordering?.groups?.map(g=><GText key={g.name} tone="muted">{g.name}: choose {g.min}–{g.max} units</GText>)}{product.ordering?.components?.map(c => <View key={c.id} style={{ gap: 7 }}>{c.photoUrl?<Image source={{uri:c.photoUrl}} style={{height:160,borderRadius:14}}/>:null}<GText weight="bold">{c.name} · {c.unit}{c.required ? ' · Required' : ''}</GText><Money amount={c.priceKobo}/><GText tone="muted">{c.unitDescription}</GText><Input label={`How many ${c.unit} of ${c.name}?`} value={String(components[c.id] ?? c.min ?? 0)} onChange={v => setComponents(values => ({ ...values, [c.id]: /^\d+$/.test(v) ? Math.min(c.max ?? 99, Number(v)) : 0 }))} numeric/></View>)}
 <Notice text={quoteError}/><Action title="Refresh total" disabled={!quantityValid} run={async () => { const result = await live.perform(() => api.quote(selection)); if (result&&latestSelection.current===selectionKey){setQuote(result);setQuoteError('');} }}/>
 {quote ? <><Heading>Your total</Heading><GText>Product price</GText><Money amount={quote.sellerGrossKobo ?? quote.sellerKobo}/>{quote.commissionMode === "seller_funded" ? <GText tone="muted">Seller-funded commission is included in the product price.</GText> : quote.commissionKobo > 0 ? <><GText>Reshare markup</GText><Money amount={quote.commissionKobo}/></> : null}<GText>Platform fee</GText><Money amount={quote.platformKobo}/><Money amount={quote.totalKobo}/><GText tone="muted">Delivery charges, if applicable, are confirmed at checkout.</GText></> : null}
 <Action title={added ? 'Added to cart' : 'Add to cart'} disabled={!quote || !quantityValid || !!added} run={async () => { const result = await live.perform(() => api.cart.add(selection)); if (result) { setAdded(result.lineId); setSeparateShipment(!!result.separateShipment); } }}/>
 {separateShipment ? <GText accessibilityLiveRegion="polite" tone="muted">This product ships from a different seller, so a separate delivery charge may apply.</GText> : null}
 {added ? <><Button title="Checkout this product" onPress={() => { onClose?.(); router.push({ pathname: '/checkout', params: { lineIds: added } }); }}/><Button title="Continue browsing" secondary onPress={() => { onClose?.(); }}/></> : null}
 </> : null}</QueryState></Card>;
}
export function CartPage() {
    const { user } = useAuth();
    const live = useLive();
    const router = useRouter();
    const { colors } = useAppTheme();
    const query = useServerQuery(() => api.cart.list(), 'cart', !!user);
    const wallet = useServerQuery(() => api.wallet.get(), 'cart-wallet', !!user);
    const [selected, setSelected] = useState<string[]>([]);
    const initialized = useRef(false);
    const entries = rows(query.data);
    useEffect(() => {
      if (!query.data || initialized.current) return;
      setSelected(rows(query.data).filter(row => row.available).map(row => row.lineId));
      initialized.current = true;
    }, [query.data]);
    useEffect(() => { initialized.current = false; setSelected([]); }, [user?.id]);
    const valid = selected.filter(id => entries.some(row => row.lineId === id && row.available));
    const selectedSellerCount = new Set(entries.filter(row => valid.includes(row.lineId)).map(row => row.ownerId || row.product?.ownerId)).size;
    const total = entries.filter(row => valid.includes(row.lineId)).reduce((sum, row) => sum + Number(row.totalKobo || 0), 0);
    const changeQuantity = async (row: (typeof entries)[number], next: number) => {
      const result = await live.perform(() => api.cart.update(row.lineId, { ...row.input, quantity: next }));
      if (result) query.refresh();
    };
    return <Page title="Your cart"><Member>
      <Card><View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><View style={{ flex: 1 }}><GText tone="muted">Wallet balance</GText><Money amount={wallet.data?.availableKobo}/></View><Pressable accessibilityRole="button" accessibilityLabel="Open wallet" onPress={() => router.push('/wallet')} style={{ padding: 9, flexDirection: 'row', alignItems: 'center', gap: 5 }}><Ionicons name="wallet-outline" size={20} color={colors.primary}/><GText weight="bold" style={{ color: colors.primary }}>Wallet</GText></Pressable></View></Card>
      <QueryState query={query}>{entries.length ? sellerGroups(entries, row => ({ id: row.ownerId || row.product?.ownerId || "unavailable:"+row.lineId, name: row.product?.storeName || "Unavailable product" })).map(group => <View key={group.id} style={{ gap: 8 }}><Heading>{group.name}</Heading>{group.items.map(row => {
        const image = row.product?.media?.find((media: { kind: string; url: string }) => media.kind === 'image')?.url || row.product?.posterUrl;
        const checked = valid.includes(row.lineId);
        return <Card key={row.lineId}>
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} accessibilityLabel={`Select ${row.product?.name || 'product'}`} disabled={!row.available} onPress={() => setSelected(ids => ids.includes(row.lineId) ? ids.filter(id => id !== row.lineId) : [...ids, row.lineId])}><Ionicons name={checked ? 'checkbox' : 'square-outline'} size={27} color={checked ? colors.primary : colors.textMuted}/></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`View ${row.product?.name || 'product'} details`} onPress={() => router.push({ pathname: '/product', params: { productId: row.productId } })} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              {image ? <Image source={{ uri: image }} style={{ width: 70, height: 70, borderRadius: 9, backgroundColor: colors.surfaceSecondary }}/> : <View style={{ width: 70, height: 70, borderRadius: 9, backgroundColor: colors.surfaceSecondary, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="cube-outline" size={24} color={colors.textMuted}/></View>}
              <View style={{ flex: 1, gap: 4 }}><GText weight="bold" numberOfLines={2}>{row.product?.name || 'Product'}</GText><GText tone="muted" style={{ fontSize: 12 }}>{row.product?.storeName || 'Seller'} · {row.quantity} {row.product?.ordering?.unit || 'items'}</GText><Money amount={row.totalKobo}/></View><Ionicons name="chevron-forward" size={17} color={colors.textMuted}/>
            </Pressable>
          </View>
          {row.variant ? <GText tone="muted" style={{ fontSize: 12 }}>{Object.values(row.variant.labels || {}).join(' · ') || [row.variant.color, row.variant.size].filter(Boolean).join(' · ')}</GText> : null}
          {!row.available ? <Notice text="This item is unavailable. Review or remove it."/> : null}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Pressable accessibilityLabel="Decrease quantity" disabled={!row.available || row.quantity <= 1} onPress={() => void changeQuantity(row, row.quantity - 1)} style={{ padding: 9, opacity: row.quantity <= 1 ? .35 : 1 }}><Ionicons name="remove-circle-outline" size={25} color={colors.text}/></Pressable><GText weight="bold">{row.quantity}</GText><Pressable accessibilityLabel="Increase quantity" disabled={!row.available || row.quantity >= Number(row.product?.stock || 0)} onPress={() => void changeQuantity(row, row.quantity + 1)} style={{ padding: 9 }}><Ionicons name="add-circle-outline" size={25} color={colors.text}/></Pressable></View><Pressable accessibilityLabel="Remove from cart" onPress={() => void live.perform(() => api.cart.remove(row.lineId)).then(result => { if (result) { setSelected(ids => ids.filter(id => id !== row.lineId)); query.refresh(); } })} style={{ padding: 9 }}><Ionicons name="trash-outline" size={20} color={colors.error}/></Pressable></View>
        </Card>;
      })}</View>) : <Card><Heading>Your cart is empty</Heading><GText tone="muted">Browse products to add something you like.</GText><Button title="Discover products" onPress={() => router.push('/discover')}/></Card>}</QueryState>
      {entries.length ? <Card><View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><GText>{valid.length} selected</GText><GText weight="bold">Subtotal</GText></View><Money amount={total}/><GText tone="muted">{selectedSellerCount} seller shipment{selectedSellerCount === 1 ? "" : "s"} · Delivery confirmed at checkout</GText><Button title="Continue to checkout" disabled={!valid.length} onPress={() => router.push({ pathname: '/checkout', params: { lineIds: valid.join(',') } })}/></Card> : null}
    </Member></Page>;
}
export function CheckoutPage() {
    const { user, refreshSession } = useAuth(), live = useLive(), router = useRouter(), params = useLocalSearchParams<{
        lineIds?: string;
        productId?: string;
        postId?: string;
        quantity?: string;
        offerId?: string;
    }>();
    const [method, setMethod] = useState('paystack'), [address, setAddress] = useState({ name: user?.name || '', phone: '', address: '', city: user?.city || '', state: user?.state || '', country: 'Nigeria', lga: '' });
    const [whatsappOptIn, setWhatsappOptIn] = useState(false);
    const [alternatePhone,setAlternatePhone] = useState('');
    const [showPhoneLink, setShowPhoneLink] = useState(false);
    const [phoneSentFor, setPhoneSentFor] = useState(''), [phoneCode, setPhoneCode] = useState('');
    const cleanPhone = (raw: string) => {
      const value = raw.trim().replace(/[ ()-]/g, '');
      if (/^0[789]\d{9}$/.test(value)) return '+234' + value.slice(1);
      if (/^234[789]\d{9}$/.test(value)) return '+' + value;
      return value;
    };
    const checkoutPhone = cleanPhone(address.phone);
    const phoneValid = /^\+[1-9]\d{7,14}$/.test(checkoutPhone);
    const optionalPhoneValid = !checkoutPhone || phoneValid;
    const alternateValid = !alternatePhone.trim() || /^\+[1-9]\d{7,14}$/.test(cleanPhone(alternatePhone));
    const phoneVerified = !!user?.phoneVerified && !!user?.phoneVerifiedAt && user.phone === checkoutPhone;
    const cartQuery = useServerQuery(() => api.cart.list(), 'checkout-cart', !!user), addresses = useServerQuery(() => api.account.addresses(), 'checkout-addresses', !!user);
    const directProduct = useServerQuery(() => api.products.get(params.productId || ''), 'checkout-product:' + params.productId, !!params.productId);
    const lineIds = typeof params.lineIds === 'string' ? params.lineIds.split(',').filter(Boolean) : [];
    const entries = rows(cartQuery.data).filter(r => lineIds.includes(r.lineId));
    const direct = params.productId ? { productId: params.productId, quantity: Number(params.quantity || 1), ...(params.postId ? { postId: params.postId } : {}), ...(params.offerId ? { offerId: params.offerId } : {}) } : null;
    const unavailableDigital = entries.some(r => r.product?.kind === 'digital');
    const coverageItems = direct ? [directProduct.data] : entries.map(row => row.product);
    const coverageError = coverageItems.filter(Boolean).map(product => {
      const problem = deliveryCoverageError(product,address);
      return problem ? product.name + ': ' + problem : '';
    }).filter(Boolean);
    return <Page title="Checkout"><Member><QueryState query={cartQuery}><Card><Heading>Selected products</Heading>{sellerGroups(entries, row => ({ id: row.ownerId || row.product?.ownerId || row.lineId, name: row.product?.storeName || "Seller" })).map(group => <View key={group.id} style={{ gap: 8 }}><GText weight="bold">{group.name}</GText>{group.items.map(row => <View key={row.lineId}><GText>{row.product?.name} × {row.quantity}</GText><Money amount={row.totalKobo}/></View>)}</View>)}{direct ? <GText>Review your direct product order before payment.</GText> : null}</Card></QueryState>
 {unavailableDigital ? <Notice text="Digital products are unavailable. Remove them from your cart to continue. Past purchases remain in your digital library."/> : null}
 <Card><Heading>Delivery address</Heading><QueryState query={addresses}>{rows(addresses.data).map(a => <Button key={a.id} secondary title={`${a.label}: ${a.address}`} onPress={() => setAddress({ name: a.name, phone: a.phone || '', address: a.address, city: a.city, state: a.state, country: a.country, lga: a.lga || '' })}/>)}</QueryState>{Object.entries(address).filter(([key])=>key!=='lga').map(([key, value]) => <Input key={key} label={key === 'address' ? 'Street address' : key === 'phone' ? 'Pickup phone (optional)' : key[0].toUpperCase() + key.slice(1)} value={value} onChange={v => setAddress(a => ({ ...a, [key]: v, ...((key==='state'||key==='country')?{lga:''}:{}) }))}/>)}<LocationLgaPicker country={address.country} state={address.state} value={address.lga} onChange={lga=>setAddress(a=>({...a,lga}))}/></Card>
 <Card><Heading>Private contacts (optional)</Heading>
    <GText tone="muted">You can check out without a phone number. Gleenc sends order updates in the app. If you choose to provide a pickup number, it stays private from sellers.</GText>
    {!optionalPhoneValid ? <Notice text="Enter a valid pickup number or leave it blank."/> : null}
    {user?.phoneVerified && user.phone && checkoutPhone !== user.phone ? <Button secondary title="Use my linked phone" onPress={() => setAddress(a => ({ ...a, phone: user.phone || '' }))}/> : null}
    <Input label="Alternate pickup phone (optional)" value={alternatePhone} onChange={setAlternatePhone} maxLength={30} placeholder="Another reachable contact"/>
    {!alternateValid ? <Notice text="Enter a valid alternate number or leave it blank."/> : null}
    {phoneVerified ? <Toggle title="Allow WhatsApp order updates from Gleenc" detail="Optional: send updates to your linked phone. You can still confirm receipt in the app without WhatsApp." value={whatsappOptIn} onChange={setWhatsappOptIn}/> : <>
      <GText tone="muted">If you want WhatsApp updates, optionally link your phone. This is not required for payment or in-app receipt confirmation.</GText>
      {phoneValid && live.capabilities.phoneVerificationAvailable !== false ? <Button secondary title={showPhoneLink ? 'Hide optional phone linking' : 'Link this phone for WhatsApp (optional)'} onPress={() => setShowPhoneLink(v => !v)}/> : null}
      {showPhoneLink && phoneValid && live.capabilities.phoneVerificationAvailable !== false ? <>
        <Action title={phoneSentFor === checkoutPhone ? 'Resend SMS code' : 'Send SMS code to link phone'} run={async () => {
          await api.verification.requestPhone(checkoutPhone); setPhoneSentFor(checkoutPhone); setPhoneCode('');
        }}/>
        {phoneSentFor === checkoutPhone && phoneSentFor ? <>
          <Input label="SMS verification code" value={phoneCode} onChange={setPhoneCode} numeric maxLength={10}/>
          <Action title="Link phone" disabled={!/^\d{4,10}$/.test(phoneCode)} run={async () => { await api.verification.confirmPhone(phoneCode); await refreshSession(); live.changed(); setShowPhoneLink(false); }}/>
        </> : null}
      </> : null}
    </>}
 </Card>
 {coverageItems.filter(Boolean).map((product, index) => <GText key={product.id || index} tone="muted">{product.name}: {product.deliveryRestriction ? product.deliveryRestriction.map((p:{state:string;lgas:string[]})=>p.state).join('; ') : product.deliveryCoverage?.worldwide ? 'Worldwide delivery' : product.deliveryCoverage?.states?.length ? `${product.deliveryCoverage.states.length} Nigerian states` : product.deliveryCoverage?.countries?.join(', ') || 'Seller delivery areas unavailable'}{product.deliveryExtraAreas?.length ? ` · Also ${product.deliveryExtraAreas.map((place: any) => [place.city, place.state, place.country].filter(Boolean).join(', ')).join('; ')}` : ''}</GText>)}
 {coverageError.length ? <Notice text={coverageError.join('\n')}/> : null}
 <Card><Heading>Payment method</Heading><Chips items={['paystack', 'wallet']} value={method} onChange={setMethod}/><GText>Payment is confirmed by Gleenc’s backend. Seller proceeds stay held until fulfilment and applicable checks are complete.</GText><Action title="Review final total" disabled={!optionalPhoneValid || !alternateValid || unavailableDigital || (!direct && !lineIds.length)} run={async () => {
            if(coverageError.length){showDialog('Delivery unavailable',PRODUCT_DELIVERY_UNAVAILABLE);return;}
            if (!(await live.ensure()) || !user)
                return;
            const input = { ...(direct ? { items: [direct] } : { cartLineIds: lineIds }), address: { ...address, phone: checkoutPhone || undefined }, whatsappOptIn: whatsappOptIn && phoneVerified, ...(alternatePhone.trim()?{alternatePhone:cleanPhone(alternatePhone)}:{}), method: method as 'wallet' | 'paystack' };
            const pending = await pendingKey(user.id, 'checkout', input);
            const checkout = await live.perform(() => api.checkout.create(input, pending.key));
            if (checkout) {
                await pending.finish();
                router.replace({ pathname: '/payment', params: { id: checkout.id } });
            }
        }}/></Card></Member></Page>;
}
function PaymentItem({q}: {q: Quote}) { return <View  style={{ paddingVertical: 9 }}><GText weight="bold">{q.product.name} × {q.quantity}</GText>{q.variant ? <GText tone="muted">{Object.entries(q.variant.labels || {}).map(([key, value]) => `${key}: ${value}`).join(' · ') || [q.variant.color, q.variant.size].filter(Boolean).join(' · ')}</GText> : null}{q.components?.map(component => <GText key={component.id} tone="muted">{component.name}: {component.quantity} {component.unit}</GText>)}<Money amount={q.totalKobo}/></View>; }
export function PaymentPage() {
    const { id } = useLocalSearchParams<{
        id?: string;
    }>(), live = useLive(), router = useRouter(), query = useServerQuery(() => api.checkout.get(id || ''), 'payment:' + id, !!id);
    const checkout = query.data;
    const { colors } = useAppTheme();
    const [demoOpen, setDemoOpen] = useState(false), [demoStep, setDemoStep] = useState(0);
    const providerReady = live.capabilities.paymentsAvailable === true;
    const [clock,setClock] = useState(Date.now());
    useEffect(() => { const timer = setInterval(() => setClock(Date.now()), 1000); return () => clearInterval(timer); }, []);
    const expired = !!checkout && ["ready","failed"].includes(checkout.status) && Date.parse(checkout.expiresAt) <= clock;
    const secondsLeft = checkout ? Math.max(0, Math.ceil((Date.parse(checkout.expiresAt)-clock)/1000)) : 0;
    const after = async (value: Checkout | undefined) => { query.refresh(); if (value?.status === 'paid') {
        live.changed();
        router.replace({ pathname: '/order-success', params: { checkoutId: value.id } });
    } };
    return <Page title="Complete payment"><Member><QueryState query={query}>{checkout ? <><Card><Heading>Review your payment</Heading><GText tone="muted">Order reference: {checkout.reference}</GText>{checkout.shipments?.length ? checkout.shipments.map(shipment => <View key={shipment.sellerId} style={{ gap: 8, paddingVertical: 12 }}><Heading>{shipment.sellerName}</Heading>{shipment.items.map((q,i) => <PaymentItem key={i} q={q}/>)}<GText>Items and platform fees</GText><Money amount={shipment.itemsKobo}/><GText>Delivery fee</GText><Money amount={shipment.deliveryKobo}/><GText weight="bold">Shipment total</GText><Money amount={shipment.totalKobo}/></View>) : checkout.items.map((q,i) => <PaymentItem key={i} q={q}/>)}<GText weight="bold">Total to pay</GText><Money amount={checkout.amountKobo}/></Card><Card><Heading>{checkout.status === 'paid' ? 'Payment confirmed' : checkout.status === 'cancelled' ? 'Payment cancelled' : 'Secure payment'}</Heading><GText tone="muted">{checkout.status === 'paid' ? 'Your sellers have been notified and can prepare their shipment labels.' : 'Each original seller receives one order and a unique collection label after payment is confirmed.'}</GText><GText>Payment status: {checkout.status}</GText>{checkout.status === "ready" || checkout.status === "failed" ? <GText tone="muted">{expired ? "Reservation expired" : "Reservation: "+Math.floor(secondsLeft/60)+":"+String(secondsLeft%60).padStart(2,"0")+" remaining"}</GText> : null}{!['paid', 'cancelled', 'expired', 'refund_required'].includes(checkout.status) ? <>
 {checkout.method === 'wallet' ? <Action title="Pay from wallet" disabled={expired} run={async () => after(await live.perform(() => api.checkout.payWallet(checkout.id)))}/> : providerReady ? <Action title="Open secure payment" disabled={expired} run={async () => {
                        const next = await live.perform(() => api.checkout.initialize(checkout.id));
                        if (!next?.authorizationUrl)
                            return;
                        const url = new URL(next.authorizationUrl);
                        if (url.protocol !== 'https:' || !['checkout.paystack.com', 'paystack.com'].includes(url.hostname))
                            throw new Error('The payment provider returned an untrusted payment address.');
                        await WebBrowser.openBrowserAsync(next.authorizationUrl);
                        await after(await live.perform(() => api.checkout.verify(checkout.id)));
                    }}/>: <><Notice text="Paystack test payments are not configured on this backend. Preview the transfer screens below; no money moves and no seller order is created."/><Button title="Preview payment flow" disabled={expired} onPress={() => { setDemoStep(0); setDemoOpen(true); }}/></>}{providerReady && checkout.method !== 'wallet' ? <Action title="Check payment status" secondary run={async () => after(await live.perform(() => api.checkout.verify(checkout.id)))}/> : null}{expired ? <Button secondary title="Return to cart" onPress={() => router.replace("/cart")}/> : null}<Action title="Cancel checkout" secondary run={async () => { await live.perform(() => api.checkout.cancel(checkout.id)); query.refresh(); }}/>
 </> : <Button title="View orders" onPress={() => router.push('/orders')}/>}</Card></> : null}</QueryState></Member><Modal visible={demoOpen} transparent animationType="slide" onRequestClose={() => setDemoOpen(false)}><View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0008' }}><View style={{ padding: 22, paddingBottom: 36, gap: 14, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: colors.surface }}><GText weight="bold" style={{ fontSize: 20, color: colors.text }}>Demo bank transfer</GText><GText style={{ color: colors.textMuted }}>This is a preview only. Do not send money. No account number or payment instruction is generated.</GText><GText weight="bold" style={{ color: colors.text }}>{demoStep === 0 ? '1 · Review the checkout amount' : demoStep === 1 ? '2 · Awaiting a bank transfer' : '3 · Preview finished'}</GText><Money amount={checkout?.amountKobo}/><GText style={{ color: colors.textMuted }}>{demoStep === 2 ? 'A real order appears only after Gleenc verifies a real Paystack test or live payment.' : 'In the real flow, Paystack supplies the transfer details and confirms the result to Gleenc.'}</GText><Button title={demoStep === 2 ? 'Close preview' : 'Next step'} onPress={() => demoStep === 2 ? setDemoOpen(false) : setDemoStep(step => step + 1)}/><Button title="Cancel" secondary onPress={() => setDemoOpen(false)}/></View></View></Modal></Page>;
}
export function OrderSuccessPage() { const router = useRouter(); return <CompletionScreen title="Payment confirmed" message="Each seller receives a separate order and collection QR for all their items. Confirm each shipment only after you receive its complete product group." primary="Track my order" onPrimary={() => router.replace('/orders')} secondary="Start browsing" onSecondary={() => router.replace('/home')}/>; }
