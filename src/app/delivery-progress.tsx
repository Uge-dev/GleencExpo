import {DateTimeFields} from '@/features/forms/date-time-fields';
import { useCallback, useRef, useState } from 'react';
import { AppState, Linking, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/hooks/use-auth';
import { useAppTheme } from '@/hooks/use-app-theme';
import { api } from '@/services/api';
import { useLive, useServerQuery, object, rows } from '@/features/live/state';
import { Page, Card, Heading, GText, Input, Action, Button, Notice, Member, QueryState } from '@/features/live/ui';
import { pickUpload } from '@/features/live/media';
import { DeliveryQR } from '@/features/commerce/delivery-qr';
import { shareDeliveryLabel } from '@/features/commerce/delivery-label';

const stages = [
  ['awaiting_availability', 'Payment confirmed', 'Seller checks product availability'],
  ['available', 'Product available', 'Seller has confirmed stock'],
  ['packed', 'Product packaged', 'Ready for the delivery provider'],
  ['dispatched', 'On the way', 'Rider or transport company has the package'],
  ['arrived', 'Arrived at destination', 'Ready for delivery or pickup'],
  ['confirmed', 'Handover verified', 'Inspection and escrow checks begin'],
] as const;
type ProgressStage = 'available' | 'unavailable' | 'packed' | 'arrived';

export default function DeliveryProgressPage() {
  const { orderId, packageId } = useLocalSearchParams<{ orderId?: string; packageId?: string }>();
  const { user } = useAuth();
  const { colors } = useAppTheme();
  const live = useLive(), router = useRouter();
  const query = useServerQuery(() => api.orders.get(orderId || ''), 'delivery-progress:' + orderId, !!user && !!orderId);
  const refreshRef = useRef(query.refresh);
  refreshRef.current = query.refresh;
  useFocusEffect(useCallback(() => {
    if (!user || !orderId) return;
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') refreshRef.current();
    }, 10000);
    return () => clearInterval(timer);
  }, [user?.id, orderId]));
  const order = object(query.data);
  const line = rows(order.items).find(item => rows(item.packages).some(pkg => pkg.id === packageId));
  const pkg = rows(line?.packages).find(item => item.id === packageId);
  const details = object(pkg?.details), contact = object(pkg?.deliveryContact);
  const bundle = object(order.deliveryBundle);
  const seller = !!user && order.sellerId === user.id;
  const stage = pkg?.progressStage || (pkg?.status === 'confirmed' ? 'confirmed' : pkg?.status === 'dispatched' ? 'dispatched' : 'awaiting_availability');
  const stageIndex = stage === 'unavailable' ? 0 : stages.findIndex(item => item[0] === stage);
  const paid = order.paymentStatus === 'confirmed';
  const group = pkg?.coversProduct
    ? rows(order.items).filter(item => (item.productId || item.product?.id) === (line?.productId || line?.product?.id))
    : line ? [line] : [];
  const active = group.some(item => !item.refundState);
  const [destination, setDestination] = useState('');
  const [instructions, setInstructions] = useState('');
  const [pickupDeadline,setPickupDeadline]=useState(()=>Date.now()+2*86400000);
  const [arrivalContactName, setArrivalContactName] = useState(''), [arrivalContactPhone, setArrivalContactPhone] = useState('');
  const progress = async (next: ProgressStage) => {
    if(next==='arrived'&&details.method==='transport'&&(!Number.isFinite(pickupDeadline)||pickupDeadline<=Date.now()))throw new Error('Choose a future pickup date and time.');
    await live.perform(() => api.orders.updateProgress(orderId || '', packageId || '', {
      stage: next,
      ...(next === 'arrived' ? {
        destination: destination.trim(),
        ...(!contact.phone ? { deliveryContact: { name: arrivalContactName.trim(), phone: arrivalContactPhone.trim() } } : {}),
        ...(details.method === 'transport' ? {
          pickupInstructions: instructions.trim(),
          pickupDeadline: new Date(pickupDeadline).toISOString(),
        } : {}),
      } : {}),
    }));
  };
  const openDelivery = (side: 'seller' | 'buyer' | 'pin') => router.push({ pathname: '/delivery', params: { orderId: orderId || '', packageId: packageId || '', side } });
  const reportIssue = () => router.push({ pathname: '/issue', params: {
    lineId: line?.lineId || '', returnPolicyType: line?.returnPolicyType || 'standard', returnDays: String(line?.returnDays ?? 7), fulfilledAt: line?.fulfilledAt || '',
  } });
  const stockUpdates = rows(pkg?.progressEvents).filter(event => event.stage === 'unavailable');
  const deadline = typeof details.pickupDeadline === 'string' ? Date.parse(details.pickupDeadline) : NaN;

  return <Page title="Delivery progress"><Member><QueryState query={query}>
    {!pkg || !line ? <Notice text="This delivery group is not available."/> : <>
      <Card>
        <Heading>{line.product?.name || 'Product'}</Heading>
        <GText tone="muted">Order {order.id} · {pkg.groupQuantity || 1} unit(s)</GText>
        <GText weight="bold">{paid ? 'Payment confirmed' : 'Payment under review'}</GText>
        {stage === 'unavailable' ? <Notice text="Seller reported a stock issue. The order remains on hold. You can request help or cancellation before dispatch."/> : null}
        {!active ? <Notice text="This shipment is under refund processing or no longer active."/> : null}
        <Button secondary title={query.refreshing ? 'Refreshing…' : 'Refresh progress'} disabled={query.refreshing} onPress={query.refresh}/>
      </Card>
      <Card><Heading>Shipment timeline</Heading>
        {stages.map(([key, title, description], index) => {
          const completed = paid && stageIndex >= index;
          const event = rows(pkg.progressEvents).reverse().find(item => item.stage === key);
          const timestamp = event?.at || (index === 0 ? order.createdAt : undefined);
          return <View key={key} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 8 }}>
            <Ionicons name={completed ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={completed ? colors.success : colors.textMuted}/>
            <View style={{ flex: 1, gap: 3 }}>
              <GText weight={stage === key ? 'bold' : 'medium'}>{title}</GText>
              <GText tone="muted">{description}</GText>
              {timestamp && completed ? <GText tone="muted">{new Date(timestamp).toLocaleString()}</GText> : null}
            </View>
          </View>;
        })}
        {stockUpdates.length > 0 ? <View style={{gap: 4, paddingTop: 8}}>
          <GText weight="medium">Stock availability history</GText>
          {stockUpdates.map((event, index) => <GText key={index} tone="muted">Stock issue reported · {new Date(event.at).toLocaleString()}</GText>)}
        </View> : null}
      </Card>
      {paid && seller && active && pkg.status === 'prepared' ? <Card><Heading>Update fulfilment</Heading>
        {stage === 'awaiting_availability' || stage === 'unavailable' ? <Action title="Confirm product is available" run={() => progress('available')}/> : null}
        {stage === 'available' ? <Action title="Confirm product is packaged" run={() => progress('packed')}/> : null}
        {stage === 'packed' ? <Button title="Add delivery contact and dispatch" onPress={() => openDelivery('seller')}/> : null}
        {stage !== 'unavailable' ? <Action secondary title="Product unavailable" run={() => progress('unavailable')}/> : null}
      </Card> : null}
      {paid && (details.method || stage === 'arrived') ? <Card><Heading>Delivery details</Heading>
        {details.method ? <GText>{details.method === 'transport' ? 'Transport company / pickup' : 'Rider / personal delivery'}</GText> : null}
        {details.transportName ? <GText>{details.transportName}</GText> : null}
        {details.trackingReference ? <GText>Tracking reference: {details.trackingReference}</GText> : null}
        {details.expectedArrival ? <GText>Expected arrival: {new Date(details.expectedArrival).toLocaleString()}</GText> : null}
        {details.destination ? <GText weight="bold">Arrival location: {details.destination}</GText> : null}
        {details.pickupInstructions ? <GText>{details.pickupInstructions}</GText> : null}
        {Number.isFinite(deadline) ? <GText weight="bold">Collect by {new Date(deadline).toLocaleString()}</GText> : null}
        {stage === 'arrived' && Number.isFinite(deadline) && deadline < Date.now() ? <Notice text="The collection deadline has passed. Contact the carrier or report a problem. Funds remain subject to handover and escrow checks."/> : null}
        {contact.phone ? <>
          <GText weight="bold">{contact.name}</GText><GText>{contact.phone}</GText>
          {!seller && stage === 'arrived' ? <Action title="Call delivery contact" run={async () => { await Linking.openURL('tel:' + String(contact.phone).replace(/[^+\d]/g, '')); }}/> : null}
        </> : !seller && stage !== 'confirmed' ? <GText tone="muted">Delivery contact details unlock when the seller records arrival.</GText> : null}
      </Card> : null}
      {paid && seller && active && stage === 'dispatched' ? <Card><Heading>Record arrival</Heading>
        <Input label="Actual destination or pickup station" value={destination} onChange={setDestination} maxLength={500}/>
        {!contact.phone ? <>
          <Input label="Delivery contact name" value={arrivalContactName} onChange={setArrivalContactName} maxLength={120}/>
          <Input label="Delivery contact phone" value={arrivalContactPhone} onChange={setArrivalContactPhone} maxLength={30}/>
        </> : null}
        {details.method === 'transport' ? <>
          <Input label="Pickup instructions" value={instructions} onChange={setInstructions} multiline maxLength={500}/>
          <GText weight="bold">Last day to pick up the product</GText><DateTimeFields value={pickupDeadline} onChange={setPickupDeadline} minimum={Date.now()}/>
        </> : null}
        <Action title="Confirm arrival and notify buyer" disabled={!destination.trim() || (!contact.phone && (!arrivalContactName.trim() || !arrivalContactPhone.trim())) || (details.method === 'transport' && (!instructions.trim() || pickupDeadline<=Date.now()))} run={() => progress('arrived')}/>
      </Card> : null}
      {paid && seller && active && pkg.code && pkg.status !== 'confirmed' ? <Card><Heading>Delivery pass</Heading>
        <DeliveryQR code={pkg.code}/>
        <Action title="Share delivery pass or print label" secondary run={() => shareDeliveryLabel({ code: pkg.code, orderId: order.id, productName: line.product?.name || 'Product', productId:line.product?.id||line.productId, buyerName: order.buyerName || 'Buyer', quantity: pkg.groupQuantity || 1 })}/>
      </Card> : null}
      {paid && active && stage === 'arrived' ? <Card><Heading>{details.pickupDeniedAt ? 'Non-receipt reported' : details.deliveryClaimedAt ? 'Awaiting receipt confirmation' : details.method === 'transport' ? 'Awaiting collection' : 'Verified handover'}</Heading>
        <GText>Arrival has been reported by the seller. Verify only when {bundle.required ? 'every product in this seller order' : 'the complete product group'} has reached the buyer. Pickup station arrival alone does not confirm receipt.</GText>
        {seller ? <>
          {!bundle.required ? <Button title="Enter buyer’s delivery PIN" onPress={() => openDelivery('pin')}/> : <GText tone="muted">Use the one complete-order QR on Order details when all products arrive.</GText>}
          {details.pickupDeniedAt ? <Notice text="The buyer denied receiving this product. Gleenc must review the issue; funds remain held."/> : details.deliveryClaimedAt ? <Notice text={bundle.required && !bundle.allClaimed ? 'Collection reported for this product. Record collection for every product before the buyer can answer Yes or No.' : 'Pickup reported. The buyer can now answer Yes or No. Gleenc can also follow up through your optional linked phone, if available.'}/> : <>
            <GText tone="muted">Report pickup only after the delivery provider confirms the buyer collected this product, not when it first arrives.</GText>
            <Action title="Buyer has collected the product" run={async () => { await live.perform(() => api.orders.markDelivered(order.id, pkg.id)); }}/>
            <Action secondary title="Report collection with evidence" run={async () => {
              const file = await pickUpload('evidence');
              if (file) await live.perform(() => api.orders.markDelivered(order.id, pkg.id, file.id));
            }}/>
          </>}
        </> : <>
          {pkg.deliveryPin ? <GText weight="bold">One-time PIN: {pkg.deliveryPin}</GText> : null}
          {bundle.required ? <Button title="Verify complete seller order" disabled={!bundle.ready} onPress={()=>router.push({pathname:'/delivery',params:{orderId: order.id,side:'bundle'}})}/> : <Button title="Scan QR and verify receipt" onPress={() => openDelivery('buyer')}/>}
          {details.pickupDeniedAt ? <Notice text="You reported that you did not receive the product. Gleenc will review the issue."/> : details.deliveryClaimedAt && (!bundle.required||bundle.allClaimed) ? <>
            <GText weight="bold">{bundle.required?'Have you received every product in this seller order?':'Have you received the complete product?'}</GText>
            <Action title="Yes, I received it" run={async () => { await live.perform(() => api.orders.respondPickup(order.id, pkg.id, true)); }}/>
            <Action secondary title="No, I have not received it" run={async () => { await live.perform(() => api.orders.respondPickup(order.id, pkg.id, false)); }}/>
          </> : null}
        </>}
      </Card> : null}
      {stage === 'confirmed' && line.inspectionEndsAt ? <Card><Heading>Payment protection</Heading><GText>{line.payoutReleased ? 'Seller proceeds released' : `Earliest seller payout: ${new Date(line.inspectionEndsAt).toLocaleString()}`}</GText></Card> : null}
      {stage === 'confirmed' && !seller ? <GText tone="muted">{line.returnPolicyType === 'perishable' ? 'Perishable goods have no ordinary return window. Report problems promptly.' : `The seller provides a ${line.returnDays || 7}-day return window from receipt. This is separate from the payout hold.`}</GText> : null}
      {!seller && paid && active ? <Button secondary title="Report an issue" onPress={reportIssue}/> : null}
      {!seller && paid && order.whatsappOptIn ? <Action secondary title="Stop WhatsApp updates for this order" run={async()=>{ await live.perform(()=>api.orders.stopWhatsApp(order.id)); }}/> : null}
    </>}
  </QueryState></Member></Page>;
}
