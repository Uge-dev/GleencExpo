import {DateTimeFields} from '@/features/forms/date-time-fields';
import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { api } from '@/services/api';
import { useAuth } from '@/hooks/use-auth';
import { useLive, useServerQuery, object, rows } from './state';
import { Page, Card, Heading, Input, Row, Button, Chips, GText, Action, QueryState, Member, Money, Notice, naira, Toggle } from './ui';
import { pickUpload, saveBlob } from './media';
import { pendingKey } from './pending';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { DeliveryQR } from '@/features/commerce/delivery-qr';
import { shareDeliveryLabel } from '@/features/commerce/delivery-label';
const deliveryStageLabel = (pkg: Record<string, any>) => ({
    awaiting_availability: 'Awaiting stock confirmation', unavailable: 'Stock issue',
    available: 'Product available', packed: 'Packaged', dispatched: 'On the way',
    arrived: 'Arrived', confirmed: 'Handover verified',
  } as Record<string, string>)[pkg.progressStage || pkg.status] || 'Preparing';
export function OrdersPage({ sales = false }: {
    sales?: boolean;
}) {
    const { user } = useAuth(), router = useRouter(), [offset, setOffset] = useState(0);
    const query = useServerQuery(() => api.orders.list({ side: sales ? 'sales' : 'purchases', limit: 30, offset }), 'orders:' + sales + offset, !!user);
    const checkouts = useServerQuery(() => api.checkout.list({ limit: 30 }), 'my-checkouts', !!user && !sales);
    const pending = (checkouts.data || []).filter(row => ['ready', 'initializing', 'failed'].includes(row.status) && Date.parse(row.expiresAt) > Date.now());
    return <Page title={sales ? 'Seller orders' : 'Your orders'}><Member>
      {!sales && pending.length ? <Card><Heading>Finish payment</Heading><GText tone="muted">These checkouts are visible only to you. Sellers see an order after Gleenc confirms payment.</GText>{pending.map(row => <View key={row.id} style={{ gap: 5, paddingVertical: 10 }}><GText weight="bold">{row.items.map(item => item.product.name).join(', ')}</GText><Money amount={row.amountKobo}/><Button title="Continue payment" onPress={() => router.push({ pathname: '/payment', params: { id: row.id } })}/></View>)}</Card> : null}
      <QueryState query={query}>{rows(query.data).length ? rows(query.data).map(order => <Card key={order.id}>
        <GText tone="muted">{sales ? `Paid order from ${order.buyerName || 'buyer'}` : 'Your purchase'} · {new Date(order.createdAt).toLocaleString()}</GText>
        <Heading>{[...new Set(rows(order.items).map(line => line.product?.name || 'Product'))].join(', ')}</Heading>
        <GText>{rows(order.items).reduce((sum, line) => sum + Number(line.quantity || 0), 0)} items · {rows(order.items).some(line => line.inspectionEndsAt && Date.parse(line.inspectionEndsAt) > Date.now() && !line.refundState) ? 'Inspection active' : order.status === 'completed' ? 'Received' : order.status === 'dispatched' ? 'On the way' : 'Preparing'}</GText>
        <GText weight="bold">Payment confirmed · {order.paymentMethod || 'Gleenc'}</GText><Money amount={order.amountKobo}/>
        <Button title={sales ? 'Prepare and track order' : 'Track and confirm receipt'} onPress={() => router.push({ pathname: '/order-details', params: { id: order.id } })}/>
      </Card>) : <Card><Heading>{sales ? 'No paid sales yet' : 'No paid orders yet'}</Heading><GText tone="muted">{sales ? 'A sale appears here after Gleenc confirms the buyer’s payment.' : 'Your purchases appear here after payment is confirmed.'}</GText></Card>}</QueryState>
      {rows(query.data).length === 30 ? <Button secondary title="Next page" onPress={() => setOffset(v => v + 30)}/> : null}
      {offset ? <Button secondary title="Previous page" onPress={() => setOffset(v => Math.max(0, v - 30))}/> : null}
      <Button title="Order issues" secondary onPress={() => router.push('/issues')}/>
    </Member></Page>;
}
export function OrderDetailsPage() { const { id } = useLocalSearchParams<{
    id?: string;
}>() , { user } = useAuth(), live = useLive(), router = useRouter();
    const query = useServerQuery(() => api.orders.get(id || ''), 'order:' + id, !!user && !!id);
    const order = object(query.data), seller = order.sellerId === user?.id;
    const lines = rows(order.items), packages = lines.flatMap(line => rows(line.packages));
    const bundle = object(order.deliveryBundle);
    const bundleProducts = rows(bundle.products).map(p=>({id:String(p.id),name:String(p.name),quantity:Number(p.quantity)}));
    const unpaid = order.paymentStatus && order.paymentStatus !== 'confirmed';
    return <Page title="Order details"><Member><QueryState query={query}>{order.id ? <>
      <Card><Heading>{seller ? 'Sale confirmed' : 'Your paid order'}</Heading>
        <GText tone="muted">Order {order.id}</GText><GText weight="bold">{unpaid ? 'Payment under review' : 'Payment confirmed by Gleenc'} · {order.paymentMethod || 'Gleenc'}</GText>
        <Money amount={order.amountKobo}/><GText>{seller ? `Buyer: ${order.buyerName || 'Buyer'}` : order.status === 'completed' ? 'Delivery complete' : `Status: ${order.status}`}</GText>
        {!unpaid ? <GText tone="muted">{object(order.address).address}, {object(order.address).city}</GText> : null}
        {seller && !unpaid && !packages.length && lines.some(line => line.product?.kind !== 'digital' && !line.refundState) ? <Action title="Create product labels" run={async () => { await live.perform(() => api.orders.prepare(order.id)); query.refresh(); }}/> : null}
        {!seller ? <Row title="Payment receipt" icon="receipt-outline" onPress={() => router.push({ pathname: '/receipt', params: { id: order.id } })}/> : null}
      </Card>
      {bundle.required && !unpaid ? <Card><Heading>One delivery QR for this seller order</Heading>
        <GText>All purchased products from this seller must arrive before the buyer verifies the complete order.</GText>
        {bundleProducts.map((p,index)=><GText key={p.id+':'+index}>{p.name} × {p.quantity}</GText>)}
        {seller ? bundle.code ? <><DeliveryQR code={bundle.code}/><Action secondary title="Print or share complete order QR" run={()=>shareDeliveryLabel({code:bundle.code,orderId:order.id,buyerName:order.buyerName||'Buyer',productName:'Complete seller order',quantity:bundleProducts.reduce((n,p)=>n+p.quantity,0),products:bundleProducts})}/></> : !bundle.generated ? <Action title="Generate complete order QR" run={async()=>{await live.perform(()=>api.orders.prepare(order.id));query.refresh();}}/> : null : <Button title="Scan complete order QR" disabled={!bundle.ready} onPress={()=>router.push({pathname:'/delivery',params:{orderId:order.id,side:'bundle'}})}/>}
        <GText tone="muted">{bundle.confirmed?'Receipt verified':bundle.ready?'All products arrived. Confirm only after receiving all of them.':'Waiting for all product groups to arrive.'}</GText>
      </Card> : null}
      {lines.map(line => <Card key={line.lineId}><Heading>{line.product?.name || 'Product'}</Heading>
        <GText>Quantity: {line.quantity}</GText><Money amount={line.totalKobo}/>
        {rows(line.components).map(component => <GText key={component.id}>{component.name}: {component.quantity} {component.unit}</GText>)}
        {line.refundState ? <Notice text={'Refund status: ' + line.refundState}/> : null}
        {line.inspectionEndsAt && !line.refundState ? <Notice text={
          line.payoutReleased ? 'Seller proceeds released.' :
          Date.parse(line.inspectionEndsAt) > Date.now()
            ? `Delivered · Payment protection until ${new Date(line.inspectionEndsAt).toLocaleString()}. Funds remain held during this period.`
            : 'Minimum payment hold ended. Funds are awaiting applicable release checks.'
        }/> : null}
        {rows(line.packages).map(pkg => <View key={pkg.id} style={{ gap: 10, paddingVertical: 12 }}>
          <GText weight="bold">{bundle.required ? 'Product delivery progress' : pkg.coversProduct ? 'One QR for this complete product order' : `Package ${pkg.unitIndex + 1}`} · {deliveryStageLabel(pkg)}</GText>
          {pkg.coversProduct ? <GText tone="muted">Covers {pkg.groupQuantity} units and all selected options from this product in this order.</GText> : null}
          <Button title={seller ? 'Manage delivery progress' : 'Track delivery progress'} disabled={!!unpaid} onPress={() => router.push({ pathname: '/delivery-progress' as any, params: { orderId: order.id, packageId: pkg.id } })}/>

        </View>)}
        {!seller ? <><Button secondary title="Report an issue" onPress={() => router.push({ pathname: '/issue', params: { lineId: line.lineId, returnPolicyType: line.returnPolicyType || 'standard', returnDays: String(line.returnDays ?? 7), fulfilledAt: line.fulfilledAt || '' } })}/>{line.fulfilledAt ? <Button secondary title="Review this purchase" onPress={() => router.push({ pathname: '/reviews', params: { productId: line.product?.id, lineId: line.lineId } })}/> : null}</> : null}
      </Card>)}
    </> : null}</QueryState></Member></Page>;
}
export function DeliveryPage() {
  const p = useLocalSearchParams<{ orderId?: string; packageId?: string; side?: string }>();
  const live = useLive(), router = useRouter();
  const [code, setCode] = useState('');
  const [method, setMethod] = useState('personal');
  const [transport, setTransport] = useState(''), [tracking, setTracking] = useState('');
  const [contactName, setContactName] = useState(''), [contactPhone, setContactPhone] = useState('');
  const [expectedArrival,setExpectedArrival]=useState(()=>Date.now()+86400000);
  const validArrival=Number.isFinite(expectedArrival)&&expectedArrival>Date.now();
  const [receipt, setReceipt] = useState('');
  const [scanner, setScanner] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const complete = (result: unknown) => { if (result) router.replace({ pathname: '/completion-success' as any, params: { kind: p.side === 'seller' ? 'dispatch' : 'delivery', orderId: p.orderId || '' } }); };
  return <Page title={p.side === 'seller' ? 'Dispatch product group' : p.side === 'pin' ? 'Buyer delivery PIN' : p.side === 'bundle' ? 'Confirm complete seller order' : 'Confirm delivery'}><Member><Card>
    {p.side === 'seller' ? <>
      <Chips items={['personal', 'transport']} value={method} onChange={setMethod}/>
      <GText weight="bold">When should the product arrive?</GText><DateTimeFields value={expectedArrival} onChange={setExpectedArrival} minimum={Date.now()}/>{!validArrival?<GText tone="red">Choose a future date and time.</GText>:null}
      <Input label="Rider or transport contact name" value={contactName} onChange={setContactName} maxLength={120}/>
      <Input label="Delivery contact phone" value={contactPhone} onChange={setContactPhone} maxLength={30}/>
      <GText tone="muted">Gleenc shows these contact details to the buyer when you record arrival.</GText>
      {method === 'transport' ? <><Input label="Transport company" value={transport} onChange={setTransport}/><Input label="Tracking reference" value={tracking} onChange={setTracking}/><Action title={receipt ? 'Receipt attached' : 'Attach transport receipt'} secondary run={async () => { if (!(await live.ensure())) return; const file = await pickUpload('receipt'); if (file) setReceipt(file.id); }}/></> : null}
      <Action title="Mark product group dispatched" disabled={!validArrival || !contactName.trim() || !contactPhone.trim() || (method === 'transport' && (!transport.trim() || !tracking.trim() || !receipt))} run={async () => complete(await live.perform(() => api.orders.dispatch(p.orderId || '', p.packageId || '', { method, transportName: transport, trackingReference: tracking, expectedArrival: new Date(expectedArrival).toISOString(), deliveryContact: { name: contactName.trim(), phone: contactPhone.trim() }, ...(receipt ? { receiptId: receipt } : {}) })))}/>
    </> : p.side === 'pin' ? <>
      <GText tone="muted">Ask the buyer for their six-digit delivery PIN only at handover of this complete product group.</GText>
      <Input label="Buyer's one-time PIN" value={code} onChange={setCode} maxLength={6}/>
      <Action title="Verify PIN and confirm delivery" disabled={!/^\d{6}$/.test(code.trim())} run={async () => complete(await live.perform(() => api.orders.confirmPin(p.orderId || '', p.packageId || '', code.trim())))}/>
    </> : <>
      <GText>{p.side==='bundle'?'Confirm only after physically receiving every product in this seller order. Scan its single QR.':'Confirm handover only when you receive the complete product group. Scan the QR code attached by the seller, or type its delivery code below.'} Your inspection period starts after verification.</GText>
      <Input label="Product delivery code" value={code} onChange={setCode} maxLength={64}/>
      <Action title="Scan QR code" secondary run={async () => { const response = permission?.granted ? permission : await requestPermission(); if (!response.granted) throw new Error('Camera permission is required to scan. You can enter the code instead.'); setScanner(true); }}/>
      {scanner ? <CameraView style={{ height: 280 }} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={({ data }) => { setCode(data); setScanner(false); }}/> : null}
      <Action title="Confirm with delivery code" disabled={!code.trim()} secondary run={async () => complete(await live.perform(() => p.side==='bundle'?api.orders.confirmBundle(p.orderId||'',code.trim().toUpperCase()):api.orders.confirm(p.orderId || '', p.packageId || '', code.trim().toUpperCase())))}/>
    </>}
  </Card></Member></Page>;
}
export function IssuePage() { const { lineId, returnPolicyType, returnDays, fulfilledAt } = useLocalSearchParams<{
    lineId?: string; returnPolicyType?: string; returnDays?: string; fulfilledAt?: string;
}>(), live = useLive(), router = useRouter(), [kind, setKind] = useState('dispute'), [reason, setReason] = useState(''), [evidence, setEvidence] = useState<string[]>([]), [done, setDone] = useState(false); const ordinaryReturnOpen = returnPolicyType !== 'perishable' && (!!fulfilledAt && Date.now() <= Date.parse(fulfilledAt) + Number(returnDays || 7) * 86400000); return <Page title="Resolve an order issue"><Member><Card><Chips items={ordinaryReturnOpen ? ['return', 'dispute', 'cancellation'] : ['dispute', 'cancellation']} value={kind} onChange={setKind}/>{returnPolicyType === 'perishable' ? <GText tone="muted">Perishable goods have no ordinary return window. You can still report an order problem.</GText> : fulfilledAt && !ordinaryReturnOpen ? <GText tone="muted">The ordinary return window has ended. You can still raise a dispute.</GText> : null}<Input label="What happened?" value={reason} onChange={setReason} multiline maxLength={2000}/><Action secondary title={`Attach evidence (${evidence.length})`} run={async () => { if (!(await live.ensure()))
    return; const file = await pickUpload('evidence'); if (file)
    setEvidence(items => [...items, file.id].slice(0, 5)); }}/><Action title={done ? 'Issue submitted' : 'Submit issue'} disabled={done} run={async () => { const result = await live.perform(() => api.orders.issue(lineId || '', { kind, reason, evidenceIds: evidence })); if (result)
    { setDone(true); router.replace({ pathname: '/completion-success' as any, params: { kind: 'issue' } }); } }}/><GText tone="muted">Refunds are reviewed against the purchase, fulfilment state and available evidence. A submitted request is not a completed refund.</GText></Card></Member></Page>; }
const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
export function ReceiptPage() { const { id } = useLocalSearchParams<{
    id?: string;
}>(), query = useServerQuery(() => api.orders.receipt(id || ''), 'receipt:' + id, !!id), r = object(query.data); return <Page title="Purchase receipt"><Member><QueryState query={query}><Card><Heading>Gleenc receipt</Heading><GText selectable>{r.receiptNumber}</GText><GText>{r.paidAt}</GText><Money amount={r.amountKobo}/>{rows(r.items).map((item, i) => <View key={i}><GText>{item.name} × {item.quantity}</GText><Money amount={item.totalKobo}/></View>)}<Action title="Export receipt PDF" run={async () => { const html = `<html><body><h1>Gleenc purchase receipt</h1><p>${escapeHtml(r.receiptNumber)}</p><p>${escapeHtml(r.paidAt)}</p><p>Total: NGN ${escapeHtml(Number(r.amountKobo) / 100)}</p>${rows(r.items).map(i => `<p>${escapeHtml(i.name)} x ${escapeHtml(i.quantity)}</p>`).join('')}</body></html>`; const file = await Print.printToFileAsync({ html }); if (await Sharing.isAvailableAsync())
    await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf' }); }}/></Card></QueryState></Member></Page>; }
export function WithdrawPage() { const { user } = useAuth(), live = useLive(), [amount, setAmount] = useState(''), [withdrawal, setWithdrawal] = useState<string | null>(null), [status, setStatus] = useState(''), query = useServerQuery(() => api.wallet.get(), 'withdraw-wallet', !!user); return <Page title="Withdraw earnings"><Member><Card><GText>Available for withdrawal</GText><Money amount={query.data?.availableKobo}/><Input label="Withdrawal amount (₦)" value={amount} onChange={setAmount} numeric/><Action title="Request withdrawal" disabled={!!withdrawal} run={async () => { if (!user || !(await live.ensure()))
    return; const value = naira(amount), pending = await pendingKey(user.id, 'withdrawal', { amountKobo: value }); const result = await live.perform(() => api.wallet.withdraw(value, pending.key)); if (result) {
    setWithdrawal(String(result.id));
    setStatus(String(result.status));
    await pending.finish();
    query.refresh();
} }}/><Notice text={status ? `Withdrawal status: ${status}` : ''}/>{withdrawal ? <Action secondary title="Refresh transfer status" run={async () => { const result = await live.perform(() => api.wallet.verifyWithdrawal(withdrawal)); if (result) {
    setStatus(String(result.status));
    query.refresh();
} }}/> : null}</Card></Member></Page>; }
export function DigitalLibraryPage() { const { user } = useAuth(), query = useServerQuery(() => api.library.list(), 'library', !!user), live = useLive(); return <Page title="Your digital library"><Member><QueryState query={query}>{rows(query.data).length ? rows(query.data).map(entry => <Card key={entry.id}><Heading>{entry.product?.name}</Heading>{rows(entry.files).map(file => <Action key={file.id} title={`Download ${file.name}`} run={async () => { const grant = await live.perform(() => api.library.grant(entry.id, file.id)); if (!grant)
    return; const blob = await api.library.download(grant.token); await saveBlob(blob, file.name); }}/>)}<GText tone="muted">Files are supplied under the seller’s licence. Download permissions can expire or be revoked following a refund.</GText></Card>) : <Card><Heading>No digital purchases yet</Heading><GText>Confirmed digital purchases associated with your account appear here.</GText></Card>}</QueryState></Member></Page>; }
export function IssuesPage() { const { user } = useAuth(), live = useLive(), [offset, setOffset] = useState(0), [notes, setNotes] = useState<Record<string, string>>({}), [accept, setAccept] = useState<Record<string, boolean>>({}), query = useServerQuery(() => api.request('/issues?limit=30&offset=' + offset), 'issues:' + offset, !!user); return <Page title="Order issues"><Member><QueryState query={query}>{rows(query.data).map(i => <Card key={i.id}><Heading>{i.kind} · {i.status}</Heading><GText>{i.reason}</GText>{i.resolution ? <GText>{safeResolution(i.resolution).sellerNote || ''}</GText> : null}{i.seller_id === user?.id && i.status === 'open' ? <><Input label="Your response" value={notes[i.id] || ''} onChange={value => setNotes(v => ({ ...v, [i.id]: value }))} maxLength={2000} multiline/><Toggle title="I agree to a refund subject to review" value={!!accept[i.id]} onChange={value => setAccept(v => ({ ...v, [i.id]: value }))}/><Action title="Send response" run={async () => { await live.perform(() => api.request('/issues/' + encodeURIComponent(i.id) + '/reply', { method: 'POST', body: { note: notes[i.id] || '', acceptRefund: !!accept[i.id] } })); query.refresh(); }}/></> : null}<GText tone="muted">Refund decisions and payment reversals are confirmed through the review process.</GText></Card>)}<Button title="More issues" secondary onPress={() => setOffset(v => v + 30)}/></QueryState></Member></Page>; }
function safeResolution(value: unknown) { try {
    return object(typeof value === 'string' ? JSON.parse(value) : value);
}
catch {
    return {};
} }
