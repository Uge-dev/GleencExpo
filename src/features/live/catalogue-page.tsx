import {durationLabel,durationMinutes} from '@/features/forms/date-time-values';
import { useEffect, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { DeliveryFilter, DeliveryPageControls, useDeliveryPaging } from './delivery-filter';
import { NIGERIAN_STATES, deliveryKey, deliveryLabel, deliveryParams, requireCataloguePage } from './delivery-location';
import { AppConfig } from '@/constants/config';
import { api } from '@/services/api';
import { useAuth } from '@/hooks/use-auth';
import { useAppTheme } from '@/hooks/use-app-theme';
import { pickUpload } from './media';
import { useLive, useServerQuery, rows } from './state';
import { Page, Card, Heading, Input, Button, GText, Action, QueryState, Member, Money } from './ui';
import { StateMultiSelect, stateSummary } from './product-delivery-picker';
import { PlanEditor } from '@/features/marketplace/plan-editor';
import { defaultPlan, type Plan } from '@/features/marketplace/domain';

const mediaUrl = (url?: string | null) => !url ? '' : /^https?:\/\//i.test(url) ? url : AppConfig.sharedApiBaseUrl.replace(/\/api\/v2$/, '') + url;
type Coverage = {worldwide:boolean;countries:string[];states:string[];regions:string[];localities:{state:string;city:string}[]};
function CoverageEditor({ ownerId }: { ownerId: string }) {
  const {colors}=useAppTheme(), live=useLive();
  const query=useServerQuery(()=>api.catalogue.coverage(ownerId),'delivery-coverage:'+ownerId,!!ownerId);
  const [open,setOpen]=useState(false), [worldwide,setWorldwide]=useState(false), [states,setStates]=useState<string[]>([]);
  const [otherCountries,setOtherCountries]=useState(''), [international,setInternational]=useState(false);
  const [saving,setSaving]=useState(false), [error,setError]=useState(''), [saved,setSaved]=useState<Coverage|null>(null);
  useEffect(()=>{setSaved(null);setOpen(false);setError('');},[ownerId]);
  const current=saved||query.data?.coverage;
  function begin(){
    setWorldwide(!!current?.worldwide);setStates(NIGERIAN_STATES.filter(state=>current?.states?.includes(state)));
    const other=(current?.countries||[]).filter(country=>country.toLowerCase()!=='nigeria').join(', ');
    setOtherCountries(other);setInternational(!!other);setError('');setOpen(true);
  }
  async function save(){
    setError('');
    const countries=[...(states.length?['Nigeria']:[]),...(international?otherCountries.split(',').map(c=>c.trim()).filter(Boolean):[])];
    if(!worldwide&&!countries.length){setError('Choose at least one state or country.');return;}
    const value={worldwide,countries,states,regions:[],localities:[]};
    setSaving(true);
    try{
      const result=await live.perform(()=>api.catalogue.saveCoverage(value));
      if(result){setSaved(value);setOpen(false);query.refresh();}
    }catch(cause){setError(cause instanceof Error?cause.message:'Could not save. Try again.');}
    finally{setSaving(false);}
  }
  const summary=current?.worldwide?'Worldwide':current?[...(current.states.length?[stateSummary(current.states)]:[]),...current.countries.filter(c=>c.toLowerCase()!=='nigeria')].join(' · ')||'Not set yet':'Not set yet';
  return <Card><Pressable accessibilityRole="button" accessibilityState={{expanded:open}} onPress={()=>open?setOpen(false):begin()} style={{flexDirection:'row',alignItems:'center',gap:12,minHeight:48}}>
    <Ionicons name="location-outline" size={24} color={colors.primary}/><View style={{flex:1,gap:3}}><GText weight="bold">Delivery areas</GText><GText tone="muted" numberOfLines={2}>{query.loading&&!current?'Loading…':summary}</GText></View><GText style={{color:colors.primary}} weight="bold">{open?'Close':current?'Edit':'Set up'}</GText><Ionicons name={open?'chevron-up':'chevron-down'} size={18} color={colors.textMuted}/>
  </Pressable>
  {query.error?<Pressable onPress={query.refresh}><GText tone="red">Could not load delivery areas. Tap to retry.</GText></Pressable>:null}
  {open?<><GText tone="muted">Choose where you can send your products. You can choose as many states as you want.</GText>
    <Pressable accessibilityRole="switch" accessibilityState={{checked:worldwide}} onPress={()=>setWorldwide(v=>!v)} style={{flexDirection:'row',alignItems:'center',gap:10,minHeight:42}}><Ionicons name={worldwide?'checkbox':'square-outline'} size={23} color={colors.primary}/><GText>Deliver worldwide</GText></Pressable>
    {!worldwide?<><StateMultiSelect value={states} onChange={setStates}/><Pressable accessibilityRole="switch" accessibilityState={{checked:international}} onPress={()=>setInternational(v=>!v)} style={{flexDirection:'row',alignItems:'center',gap:10,minHeight:42}}><Ionicons name={international?'checkbox':'square-outline'} size={23} color={colors.primary}/><GText>Deliver outside Nigeria too</GText></Pressable>{international?<Input label="Other countries (separate with commas)" value={otherCountries} onChange={setOtherCountries}/>:null}</>:null}
    {error?<GText tone="red">{error}</GText>:null}
    <Action title={saving?'Saving…':'Save delivery areas'} disabled={saving} run={save}/><Button secondary title="Cancel" onPress={()=>setOpen(false)}/>
  </>:null}</Card>;
}
export function CataloguePage() {
  const { userId } = useLocalSearchParams<{ userId?: string }>();
  const { user } = useAuth();
  const { colors } = useAppTheme();
  const live = useLive();
  const id=userId||user?.id||'', own=id===user?.id, router=useRouter();
  const destination=own?null:live.deliveryDestination, key=deliveryKey(destination);
  const paging=useDeliveryPaging((user?.id||'guest')+':'+id+':'+key);
  const query=useServerQuery(async()=>requireCataloguePage(await api.catalogue.page(id,{limit:30,offset:paging.offset,...deliveryParams(destination)}),destination),'catalogue:'+id+':'+key+':'+paging.offset,!!id);
  const [name, setName] = useState('');
  const [plan, setPlan] = useState<Plan>(defaultPlan());
  const [edit, setEdit] = useState<string | undefined>();
  const [formOpen,setFormOpen]=useState(false);
  const [expandedItem,setExpandedItem]=useState<string|null>(null);
  const [thumbnailMediaId, setThumbnailMediaId] = useState<string | null>(null);
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  async function chooseThumbnail() {
    if (uploading) return;
    setUploading(true); setUploadError('');
    try {
      const image = await pickUpload('image');
      if (image) { setThumbnailMediaId(image.id); setThumbnailUrl(mediaUrl(image.url || `/api/v2/media/${image.id}/public`)); }
    } catch (error) { setUploadError(error instanceof Error ? error.message : 'Could not upload thumbnail.'); }
    finally { setUploading(false); }
  }
  function editItem(item: any) {
    setFormOpen(true); setUploadError(''); setEdit(item.id); setName(item.name); setThumbnailMediaId(item.thumbnailMediaId || null); setThumbnailUrl(mediaUrl(item.thumbnailUrl));
    setPlan({ ...defaultPlan(), mode: ({ single: 'item', fixed_pack: 'pack', menu: 'menu', pack_extras: 'extras' } as const)[item.ordering.format as 'single' | 'fixed_pack' | 'menu' | 'pack_extras'], baseKobo: item.priceKobo, unit: item.ordering.unit, stock: 20, packagingKobo: item.ordering.packagingKobo || 0, groups: item.ordering.groups || [], preparation:durationLabel(item.ordering.preparationMinutes), hours: item.ordering.orderingHours || '', ingredients: item.ordering.ingredients || '', allergens: (item.ordering.allergens || []).join(', '), components: rows(item.ordering.components).map(component => ({ ...component, description: component.unitDescription || '', available: true })) as any });
  }
  async function save() {
    const ordering = { groups: plan.groups, format: ({ item: 'single', pack: 'fixed_pack', menu: 'menu', extras: 'pack_extras' } as const)[plan.mode], unit: plan.unit, packagingKobo: plan.packagingKobo, preparationMinutes:durationMinutes(plan.preparation), orderingHours: plan.hours, ingredients: plan.ingredients, allergens: plan.allergens.split(',').map(value => value.trim()).filter(Boolean), components: plan.components.filter(component => component.available).map(component => ({ id: component.id, name: component.name, group: component.group, unit: component.unit, unitDescription: component.description, priceKobo: component.priceKobo, stock: component.stock, min: component.min, max: component.max, required: component.min > 0, ...(component.photoId ? { photoId: component.photoId } : {}) })) };
    const result = await live.perform(() => api.catalogue.save({ name, priceKobo: plan.baseKobo, ordering, thumbnailMediaId }, edit));
    if (result) { query.refresh(); setEdit(undefined); setName(''); setThumbnailMediaId(null); setThumbnailUrl(''); setPlan(defaultPlan()); setFormOpen(false); }
  }
  return <Page title="Price catalogue">
    {own?<CoverageEditor ownerId={id}/>:<DeliveryFilter/>}
    {own&&!formOpen?<Button title="Add item" icon="add-outline" onPress={()=>{setEdit(undefined);setName('');setThumbnailMediaId(null);setThumbnailUrl('');setUploadError('');setPlan(defaultPlan());setFormOpen(true);}}/>:null}
    {own && formOpen ? <Member><Card><Heading>{edit ? 'Edit catalogue item' : 'Add catalogue item'}</Heading><Input label="Item name" value={name} onChange={setName}/><Pressable accessibilityLabel="Choose item photo" onPress={() => void chooseThumbnail()} style={{ borderRadius: 14, minHeight: 94, borderWidth: 1, borderColor: colors.border, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 12 }}>{thumbnailUrl ? <Image source={{ uri: thumbnailUrl }} style={{ width: 73, height: 73, borderRadius: 10 }}/> : <View style={{ width: 73, height: 73, borderRadius: 10, backgroundColor: colors.surfaceSecondary, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="image-outline" size={29} color={colors.primary}/></View>}<GText weight="bold" style={{ flex: 1 }}>{uploading ? 'Uploading photo…' : thumbnailUrl ? 'Change photo' : 'Add photo'}</GText><Ionicons name="add-circle-outline" size={23} color={colors.primary}/></Pressable>{thumbnailUrl ? <Pressable accessibilityLabel="Remove item photo" onPress={() => { setThumbnailMediaId(null); setThumbnailUrl(''); }} style={{ alignSelf: 'flex-start', padding: 8 }}><GText tone="red">Remove photo</GText></Pressable> : null}{uploadError ? <GText tone="red">{uploadError}</GText> : null}<PlanEditor value={plan} onChange={setPlan} catalogue/><Action title="Save item" disabled={uploading} run={save}/><Button secondary title="Cancel" onPress={()=>{setFormOpen(false);setEdit(undefined);}}/></Card></Member> : null}
    <QueryState query={query}>
      {rows(query.data?.items).map(item=><View key={item.id} style={{borderBottomWidth:1,borderColor:colors.border,paddingVertical:12,gap:8}}>
        <View style={{flexDirection:'row',alignItems:'center',gap:12}}>
          {item.thumbnailUrl?<Image source={{uri:mediaUrl(item.thumbnailUrl)}} style={{width:58,height:58,borderRadius:10}}/>:<View style={{width:58,height:58,borderRadius:10,alignItems:'center',justifyContent:'center',backgroundColor:colors.surfaceSecondary}}><Ionicons name="image-outline" size={22} color={colors.textMuted}/></View>}
          <Pressable accessibilityRole="button" accessibilityLabel={'Details for '+item.name} accessibilityState={{expanded:expandedItem===item.id}} onPress={()=>setExpandedItem(v=>v===item.id?null:item.id)} style={{flex:1,gap:4}}><GText weight="bold">{item.name}</GText><Money amount={item.priceKobo}/><GText tone="muted" numberOfLines={1}>{expandedItem===item.id?'Hide details':'View details'}</GText></Pressable>
          {own?<Pressable accessibilityRole="button" accessibilityLabel={'Edit '+item.name} onPress={()=>editItem(item)} style={{padding:12}}><Ionicons name="create-outline" size={23} color={colors.primary}/></Pressable>:null}
        </View>
        {expandedItem===item.id?<View style={{padding:10,gap:8,backgroundColor:colors.surfaceSecondary,borderRadius:10}}>
          {rows(item.ordering?.components).map(component=><View key={component.id} style={{flexDirection:'row',alignItems:'center',gap:8}}><GText style={{flex:1}}>{component.name} · {component.unit}</GText><Money amount={component.priceKobo}/></View>)}
          {item.ordering?.preparationMinutes?<GText tone="muted">Ready in {durationLabel(item.ordering.preparationMinutes)}</GText>:null}
          {item.ordering?.orderingHours?<GText tone="muted">Order between {item.ordering.orderingHours}</GText>:null}
          {item.ordering?.packagingKobo?<GText tone="muted">Packaging fee: ₦{item.ordering.packagingKobo/100}</GText>:null}
          {!rows(item.ordering?.components).length&&!item.ordering?.preparationMinutes&&!item.ordering?.orderingHours&&!item.ordering?.packagingKobo?<GText tone="muted">Sold by {item.ordering?.unit||'piece'}</GText>:null}
        </View>:null}
        {!own&&item.productSpecificDelivery?<><GText tone="muted">Products that deliver here:</GText>{rows(item.matchingProducts).map(product=><Button key={product.id} secondary title={product.name} onPress={()=>router.push({pathname:'/product',params:{productId:product.id}})}/>)}</>:null}
      </View>)}
      {query.data&&!rows(query.data.items).length?<GText tone="muted">{destination?'No items deliver to '+deliveryLabel(destination):'No items yet.'}</GText>:null}
      <DeliveryPageControls offset={paging.offset} nextOffset={query.data?.nextOffset} onChange={paging.go}/>
    </QueryState>

  </Page>;
}
