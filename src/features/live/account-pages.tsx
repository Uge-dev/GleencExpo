import {DurationField} from '@/features/forms/date-time-fields';
import {durationLabel,durationMinutes} from '@/features/forms/date-time-values';
import {LocationLgaPicker,StateMultiSelect,stateSummary} from './product-delivery-picker';
import { ProfilePhotoActions } from './profile-photo-actions';
export { VerificationPage } from './verification-page';
import { enablePush, disablePush } from './push';
import { useEffect, useState } from 'react';
import { View, Linking, Alert, Image, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '@/hooks/use-auth';
import { api } from '@/services/api';
import { useLive, useServerQuery, object, rows } from './state';
import { Page, Card, Heading, Button, Input, Row, Notice, Chips, Toggle, GText, Action, QueryState, Member, Avatar, Money } from './ui';
import { pickUpload, pickDocument } from './media';
export function ProfilePage() {
    const { user } = useAuth(), live = useLive(), router = useRouter(), account = live.account, profile = object(user?.profile);
    const query = useServerQuery(() => api.products.mine({ limit: 100 }), 'profile-listings', !!user);
 const followers=useServerQuery(()=>api.people.connections(user?.id||'',{kind:'followers',limit:1}),'own-followers',!!user),following=useServerQuery(()=>api.people.connections(user?.id||'',{kind:'following',limit:1}),'own-following',!!user);
    const more = <Pressable accessibilityLabel="More profile options" onPress={() => router.push('/profile-menu')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="ellipsis-vertical" size={23} color="#171717"/></Pressable>;
    return <Page title="Your profile" right={more}><Member><Notice text={live.notice}/><Card>
  <ProfilePhotoActions kind="cover" uri={object(account?.profile).coverUrl}>{object(account?.profile).coverUrl ? <Image source={{ uri: object(account?.profile).coverUrl }} style={{ height: 170, borderRadius: 18 }}/> : <View style={{height:120,alignItems:"center",justifyContent:"center"}}><GText>Add cover photo</GText></View>}</ProfilePhotoActions>
  <ProfilePhotoActions kind="avatar" uri={user?.avatarUrl}><Avatar uri={user?.avatarUrl} name={user?.name || ''} size={80}/></ProfilePhotoActions><Heading>{profile.displayName || user?.name || 'Your profile'}</Heading>
  {profile.username ? <GText tone="muted">@{profile.username}</GText> : <Row title="Choose your username" icon="at-outline" onPress={() => router.push('/edit-profile')}/>}
  {profile.bio ? <GText>{profile.bio}</GText> : null}<Row title={(followers.data?.total??0)+' followers'} icon="people-outline" onPress={()=>router.push({pathname:'/connections',params:{userId:user?.id||'',kind:'followers'}})}/><Row title={(following.data?.total??0)+' following'} icon="people-outline" onPress={()=>router.push({pathname:'/connections',params:{userId:user?.id||'',kind:'following'}})}/>
  <View style={{ flexDirection: 'row', gap: 12 }}><View style={{ flex: 1 }}><Button title="Edit profile" onPress={() => router.push('/edit-profile')}/></View><View style={{ flex: 1 }}><Button title="View my store" secondary onPress={() => router.push({ pathname: '/store', params: { userId: user?.id || '' } })}/></View></View>
  {!user?.emailVerified ? <Row title="Verify your email" detail="Complete this step to publish and purchase." icon="mail-outline" onPress={() => router.push('/verify-email')}/> : null}
 </Card>
 <Card><Heading>Your listings</Heading><QueryState query={query}><View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 }}>{rows(query.data).map(product => {
    const image = product.posterUrl || product.media?.find((item: any) => item.kind === 'image')?.url || '';
    return <Pressable key={product.id} onPress={() => router.push({ pathname: '/product', params: { productId: product.id } })} style={{ width: '48%', borderRadius: 15, overflow: 'hidden', borderWidth: 1, borderColor: '#e4e6eb', backgroundColor: '#ffffff' }}>
      {image ? <Image source={{ uri: image }} style={{ width: '100%', height: 160 }}/> : <View style={{ height: 160, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f1f2f5' }}><Ionicons name="cube-outline" size={32} color="#838996"/></View>}
      <View style={{ padding: 10, gap: 4 }}><GText weight="bold" numberOfLines={2}>{product.name}</GText><GText tone="muted" style={{ fontSize: 11 }}>{product.category} · {product.stock} in stock</GText><Money amount={product.priceKobo}/></View>
    </Pressable>;
  })}</View></QueryState></Card>
 </Member></Page>;
}
export function EditProfilePage() {
    const { user, refreshSession } = useAuth(), live = useLive(), router = useRouter();
    const [form, setForm] = useState({ name: '', username: '', displayName: '', bio: '', country: 'Nigeria', state: '', city: '', activities: [] as string[] });
    useEffect(() => { if (user)
        setForm({ name: user.name, username: user.profile?.username || '', displayName: user.profile?.displayName || user.name, bio: user.profile?.bio || '', country: user.country || 'Nigeria', state: user.state || '', city: user.city || '', activities: user.profile?.activities || [] }); }, [user?.id]);
    const update = (key: string, value: string) => setForm(f => ({ ...f, [key]: value }));
    return <Page title="Complete your profile" subtitle="Your name and username help people recognise you across Gleenc."><Member><Card>
 {(['name', 'displayName', 'username', 'bio', 'country', 'state', 'city'] as const).map(key => <Input key={key} label={{ name: 'Full name', displayName: 'Display name', username: 'Username', bio: 'Bio', country: 'Country', state: 'State', city: 'City' }[key]} value={form[key]} onChange={v => update(key, key === 'username' ? v.toLowerCase().replace(/^@/, '') : v)} maxLength={key === 'bio' ? 300 : 80} multiline={key === 'bio'}/>)}
 <Heading>Your interests</Heading>{[['selling', 'Sell my products'], ['dropshipping', 'Reshare products and earn'], ['marketing', 'Promote products']].map(([key, label]) => <Toggle key={key} title={label} value={form.activities.includes(key)} onChange={checked => setForm(f => ({ ...f, activities: checked ? [...f.activities, key] : f.activities.filter(v => v !== key) }))}/>)}
 <Action title="Save profile" run={async () => { const result = await live.perform(() => api.account.editProfile({ profile: form }), { verified: false, terms: false }); if (result) {
        await refreshSession();
        live.changed();
        router.replace({ pathname: '/completion-success' as any, params: { kind: 'profile' } });
    } }}/>
 </Card><Card><Heading>Profile images</Heading><Action title="Change profile photo" successMessage="Profile photo updated." secondary run={async () => { if (!(await live.ensure()))
        return; const media = await pickUpload('avatar'); if (media) { await api.account.editProfile({ avatarId: media.id }); await refreshSession(); live.changed(); return {saved:true}; } }}/><Action title="Change cover photo" successMessage="Cover photo updated." secondary run={async () => { if (!(await live.ensure()))
        return; const media = await pickUpload('cover'); if (media) { await api.account.editProfile({ coverId: media.id }); await refreshSession(); live.changed(); return {saved:true}; } }}/></Card></Member></Page>;
}
export function SellingSettingsPage() {
  const live=useLive(),router=useRouter(),{user}=useAuth();
  const [form,setForm]=useState({name:'',deliveryFee:'0',deliveryDays:'2 days',dispatchAddress:'',phone:''});
  const [states,setStates]=useState<string[]>([]),[open,setOpen]=useState(false);
  const selling=object(live.account?.selling),existing=!!selling.name;
  const coverage=useServerQuery(()=>api.catalogue.coverage(user?.id||''),'selling-coverage:'+user?.id,!!user&&existing);
  useEffect(()=>{if(selling.name)setForm({name:selling.name,deliveryFee:String(selling.deliveryFee||0),deliveryDays:durationLabel(Number(selling.deliveryDays||2)*1440),dispatchAddress:selling.dispatchAddress||'',phone:selling.phone||''});},[live.account?.user?.id,selling.name]);
  const update=(key:keyof typeof form,value:string)=>setForm(f=>({...f,[key]:value}));
  const current=coverage.data?.coverage;
  return <Page title="Selling details"><Member><Card>
    <Input label="Store name" value={form.name} onChange={v=>update('name',v)}/>
    {existing?<View style={{gap:5}}><Button secondary title={current?.worldwide?'Delivery areas: Worldwide':current?.states?.length?stateSummary(current.states):'Set delivery areas'} onPress={()=>router.push('/catalogue')}/><GText tone="muted">Change delivery states in your price catalogue.</GText></View>:<View style={{gap:8}}><GText weight="bold">Where can you deliver?</GText><Button secondary title={states.length?stateSummary(states):'Choose states'} onPress={()=>setOpen(v=>!v)}/>{open?<><StateMultiSelect value={states} onChange={setStates}/><Button secondary title="Done" disabled={!states.length} onPress={()=>setOpen(false)}/></>:null}</View>}
    <Input label="Delivery fee (₦)" value={form.deliveryFee} onChange={v=>update('deliveryFee',v)} numeric/>
    <DurationField label="How long does delivery take?" value={form.deliveryDays} onChange={v=>update('deliveryDays',v)} options={Array.from({length:60},(_,i)=>durationLabel((i+1)*1440))} allowClear={false}/>
    <Input label="Where will you send products from?" value={form.dispatchAddress} onChange={v=>update('dispatchAddress',v)}/>
    <Input label="Contact phone" value={form.phone} onChange={v=>update('phone',v)}/>
    <Action title="Save selling details" disabled={!existing&&!states.length} run={async()=>{
      const result=await live.perform(()=>api.account.selling({...form,deliveryFee:Number(form.deliveryFee),deliveryDays:durationMinutes(form.deliveryDays)/1440,...(!existing?{deliveryCoverage:{worldwide:false,countries:['Nigeria'],states,regions:[],localities:[]}}:{})}));
      if(result){live.changed();router.replace({pathname:'/completion-success' as any,params:{kind:'selling'}});}
    }}/>
  </Card></Member></Page>;
}
export function SettingsPage() { const live = useLive(), { user, linkGoogle } = useAuth(), [linkPassword, setLinkPassword] = useState(''), router = useRouter(), s = object(live.account?.settings); const devices = useServerQuery(() => api.account.devices(), 'devices', !!user); const save = async (patch: object) => { await live.perform(() => api.account.settings({ ...s, ...patch }), { verified: false, terms: false }); }; return <Page title="Settings"><Member>{live.capabilities.googleSignInAvailable ? <Card><Heading>Link Google sign-in</Heading><Input label="Confirm your account password" value={linkPassword} onChange={setLinkPassword} secure/><Action title="Link my Google account" run={async () => { await linkGoogle(linkPassword); setLinkPassword(''); live.changed(); }}/></Card> : null}<Card><Action title="Enable device push notifications" secondary run={async () => { if (await live.ensure(false, false))
    await enablePush(); }}/><Action title="Disable device push notifications" secondary run={async () => { if (await live.ensure(false, false))
    await disablePush(); }}/><Heading>Appearance</Heading><Chips items={['system', 'light', 'dark']} value={s.theme || 'system'} onChange={theme => void save({ theme }).catch(() => undefined)}/>{[['orderNotifications', 'Order notifications'], ['activityNotifications', 'Activity notifications'], ['messageNotifications', 'Message notifications'], ['showOnline', 'Show online status']].map(([key, title]) => <Toggle key={key} title={title} value={s[key] !== false} onChange={value => void save({ [key]: value }).catch(() => undefined)}/>)}<Heading>Who can message you?</Heading><Chips items={['everyone', 'following', 'nobody']} value={s.allowMessages || 'everyone'} onChange={allowMessages => void save({ allowMessages }).catch(() => undefined)}/></Card><Card>{[['Addresses', 'addresses', 'location-outline'], ['Bank account', 'bank-accounts', 'card-outline'], ['Blocked accounts', 'blocked-accounts', 'ban-outline'], ['Verification', 'verification', 'shield-checkmark-outline'], ['Privacy and terms', 'legal', 'document-text-outline'], ['Contact support', 'support', 'chatbubble-ellipses-outline'], ['Copyright notice', 'copyright-report', 'document-text-outline'], ['Community guidelines', 'community-guidelines', 'people-outline'], ['Delete account', 'account-deletion', 'trash-outline']].map(([title, path, icon]) => <Row key={path} title={title} icon={icon as any} onPress={() => router.push('/' + path as any)}/>)}</Card><Card><Heading>Signed-in devices</Heading><QueryState query={devices}>{rows(devices.data).map(device => <View key={device.id} style={{ gap: 8 }}><GText>{device.device_name}</GText><GText tone="muted">Expires {new Date(device.expires_at).toLocaleDateString()}</GText><Action title="Sign out this device" secondary run={async () => { await live.perform(() => api.account.revokeDevice(device.id), { verified: false, terms: false }); devices.refresh(); }}/></View>)}</QueryState></Card></Member></Page>; }
export function AddressesPage() {
    const { user } = useAuth(), live = useLive(), router = useRouter();
    const query = useServerQuery(() => api.account.addresses(), 'addresses', !!user);
    const empty = { label: 'Home', name: '', phone: '', address: '', city: '', state: '', country: 'Nigeria', lga: '' };
    const [form, setForm] = useState(empty), [editing, setEditing] = useState<string>(), [adding, setAdding] = useState(false);
    return <Page title="Delivery addresses"><Member><QueryState query={query}>{rows(query.data).map(a => <Card key={a.id}><Heading>{a.label}</Heading><GText>{a.name}{a.phone ? ' · '+a.phone : ''}</GText><GText>{a.address}, {a.city}, {a.state}</GText><Button title="Edit address" secondary onPress={() => { setAdding(true); setEditing(a.id); setForm(Object.fromEntries(Object.keys(empty).map(k => [k, a[k] || ''])) as typeof empty); }}/><Action title="Delete address" secondary run={async () => { await live.perform(() => api.account.deleteAddress(a.id), { terms: false }); if (editing === a.id) {
        setEditing(undefined);
        setForm(empty);
        setAdding(false);
    } query.refresh(); }}/></Card>)}</QueryState>{adding ? <Card><Heading>{editing ? 'Edit address' : 'Add an address'}</Heading>{Object.entries(form).filter(([key])=>key!=='lga').map(([key, value]) => <Input key={key} label={key === 'name' ? 'Recipient name' : key === 'address' ? 'Street address' : key === 'phone' ? 'Phone (optional)' : key[0].toUpperCase() + key.slice(1)} value={value} onChange={v => setForm(f => ({ ...f, [key]: v, ...((key==='country'||key==='state')?{lga:''}:{}) }))}/>)}<LocationLgaPicker country={form.country} state={form.state} value={form.lga} onChange={lga=>setForm(f=>({...f,lga}))}/><Action title="Save address" run={async () => { const result = await live.perform(() => api.account.saveAddress(form, editing), { terms: false }); if (result) {
        setEditing(undefined);
        setForm(empty);
        setAdding(false);
        query.refresh();
        router.replace({ pathname: '/completion-success' as any, params: { kind: 'address' } });
    } }}/><Button title="Cancel" secondary onPress={() => { setAdding(false); setEditing(undefined); setForm(empty); }}/></Card> : <Button title="Add an address" onPress={() => { setForm(empty); setAdding(true); }}/>}</Member></Page>;
}
export function DeleteAccountPage() { const live = useLive(), { signOut } = useAuth(), router = useRouter(), [password, setPassword] = useState(''), [confirmation, setConfirmation] = useState(''); return <Page title="Delete your account"><Member><Card><Heading>Before you continue</Heading><GText>Your listings and access will be disabled. Open orders, held funds and disputes must be resolved first. Records required for fraud prevention, financial obligations or legal compliance may be retained with restricted access.</GText><GText>This action cannot be undone once deletion is completed.</GText><Input label="Password" value={password} onChange={setPassword} secure/><Button title="Set or reset my password" secondary onPress={()=>router.push('/forgot-password')}/><GText tone="muted">If you joined with Google or Apple, use verified email recovery to set a password before requesting deletion.</GText><Input label="Type DELETE to confirm" value={confirmation} onChange={setConfirmation}/><Action title="Request account deletion" disabled={confirmation !== 'DELETE'} run={async () => { const result = await live.perform(() => api.account.delete({ password, confirm: 'DELETE' }), { verified: false, terms: false }); if (result) {
    await signOut().catch(() => undefined);
    router.replace('/home');
} }}/></Card></Member></Page>; }
