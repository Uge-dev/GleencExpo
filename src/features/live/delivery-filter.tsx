import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '@/hooks/use-app-theme';
import { GText } from '@/components/gleenc/text';
import { useLive } from './state';
import { deliveryLabel, NIGERIAN_STATES, validDestination, canonicalState, type DeliveryDestination } from './delivery-location';

export function DeliveryFilter() {
  const {colors}=useAppTheme(), safe=useSafeAreaInsets();
  const {deliveryDestination,setDeliveryDestination}=useLive();
  const [open,setOpen]=useState(false), [draft,setDraft]=useState<DeliveryDestination>({country:'Nigeria',state:'',city:''});
  const nigeria=draft.country.trim().toLowerCase()==='nigeria';
  const fieldStyle={backgroundColor:colors.surfaceSecondary,color:colors.text,borderRadius:12,paddingHorizontal:13,minHeight:46};
  const begin=()=>{setDraft(deliveryDestination ? {...deliveryDestination,lga:''} : {country:'Nigeria',state:'',city:''});setOpen(true);};
  return <>
    <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
      <Pressable accessibilityRole="button" accessibilityLabel={deliveryDestination ? 'Change delivery destination' : 'Filter by delivery destination'} onPress={begin} style={{flex:1,flexDirection:'row',alignItems:'center',gap:8,minHeight:44,paddingHorizontal:12,borderRadius:13,backgroundColor:colors.surfaceSecondary}}>
        <Ionicons name="location-outline" size={20} color={colors.primary}/>
        <GText weight="bold" numberOfLines={1} style={{flex:1,fontSize:13}}>{deliveryDestination ? 'Delivers to '+deliveryLabel(deliveryDestination) : 'Delivers to · All locations'}</GText>
        <Ionicons name="chevron-down" size={17} color={colors.textMuted}/>
      </Pressable>
      {deliveryDestination ? <Pressable accessibilityRole="button" accessibilityLabel="Clear delivery filter" onPress={()=>setDeliveryDestination(null)} style={{padding:10}}><Ionicons name="close-circle-outline" size={22} color={colors.textMuted}/></Pressable> : null}
    </View>
    <Modal visible={open} transparent animationType="slide" onRequestClose={()=>setOpen(false)}>
      <View style={{flex:1,justifyContent:'flex-end',backgroundColor:'#0007'}}>
        <Pressable accessibilityLabel="Close delivery filter" onPress={()=>setOpen(false)} style={{flex:1}}/>
        <View style={{maxHeight:'88%',backgroundColor:colors.surface,borderTopLeftRadius:24,borderTopRightRadius:24,paddingHorizontal:18,paddingTop:16,paddingBottom:Math.max(16,safe.bottom),gap:12}}>
          <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}><GText weight="bold" style={{fontSize:20}}>Delivery destination</GText><Pressable accessibilityLabel="Close delivery filter" onPress={()=>setOpen(false)} style={{padding:9}}><Ionicons name="close" size={23} color={colors.text}/></Pressable></View>
          <GText tone="muted">Choose where you want products delivered. Your checkout address stays separate.</GText>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:12,paddingBottom:12}}>
            <GText weight="bold">Country</GText>
            <TextInput accessibilityLabel="Delivery country" value={draft.country} onChangeText={country=>setDraft({country,state:'',city:''})} maxLength={80} autoCapitalize="words" placeholder="Country" placeholderTextColor={colors.textMuted} style={fieldStyle}/>
            <GText weight="bold">{nigeria ? 'State or FCT' : 'State or region (optional)'}</GText>
            {nigeria ? <View style={{flexDirection:'row',flexWrap:'wrap',gap:7}}>{NIGERIAN_STATES.map(state=><Pressable key={state} accessibilityRole="button" accessibilityState={{selected:canonicalState('Nigeria',draft.state)===state.toLowerCase()}} onPress={()=>setDraft(d=>({...d,state,city:'',lga:''}))} style={{minHeight:37,justifyContent:'center',paddingHorizontal:12,borderRadius:20,backgroundColor:canonicalState('Nigeria',draft.state)===state.toLowerCase()?colors.primary:colors.surfaceSecondary}}><GText style={{color:canonicalState('Nigeria',draft.state)===state.toLowerCase()?'#fff':colors.text,fontSize:13}}>{state}</GText></Pressable>)}</View> :
            <TextInput accessibilityLabel="Delivery state or region" value={draft.state} onChangeText={state=>setDraft(d=>({...d,state,city:'',lga:''}))} maxLength={100} autoCapitalize="words" placeholder="State or region" placeholderTextColor={colors.textMuted} style={fieldStyle}/>}
            
            <GText weight="bold">City or locality (optional)</GText>
            <TextInput accessibilityLabel="Delivery city" value={draft.city} onChangeText={city=>setDraft(d=>({...d,city}))} maxLength={100} autoCapitalize="words" placeholder="Enter a city or locality" placeholderTextColor={colors.textMuted} style={fieldStyle}/>
            {nigeria && !draft.city.trim() ? <GText tone="muted">Choose a state to find products. City is optional for special delivery offers.</GText> : null}
          </ScrollView>
          <Pressable accessibilityRole="button" disabled={!validDestination(draft)} accessibilityState={{disabled:!validDestination(draft)}} onPress={()=>{if(!validDestination(draft))return;setDeliveryDestination({country:draft.country.trim(),state:draft.state.trim(),city:draft.city.trim(),...(draft.lga?{lga:draft.lga}:{})});setOpen(false);}} style={{minHeight:46,borderRadius:13,backgroundColor:validDestination(draft)?colors.primary:colors.surfaceSecondary,alignItems:'center',justifyContent:'center'}}><GText weight="bold" style={{color:validDestination(draft)?'#fff':colors.textMuted}}>Apply delivery filter</GText></Pressable>
          <Pressable accessibilityRole="button" onPress={()=>{setDeliveryDestination(null);setOpen(false);}} style={{alignItems:'center',paddingVertical:9}}><GText weight="bold">Show all locations</GText></Pressable>
        </View>
      </View>
    </Modal>
  </>;
}
// Key pages to their filters: a new location/account/search always starts from zero.
export function useDeliveryPaging(key: string) {
  const [page,setPage]=useState({key,offset:0});
  const offset=page.key===key?page.offset:0;
  useEffect(()=>{setPage(previous=>previous.key===key?previous:{key,offset:0});},[key]);
  return {offset, go:(value:number)=>setPage({key,offset:Math.max(0,value)})};
}
export function DeliveryPageControls({offset,nextOffset,onChange,limit=30}:{offset:number;nextOffset:number|null|undefined;onChange:(offset:number)=>void;limit?:number}) {
  const {colors}=useAppTheme();
  if(offset===0 && nextOffset==null)return null;
  return <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12,paddingVertical:10}}>
    <Pressable accessibilityRole="button" disabled={offset===0} onPress={()=>onChange(Math.max(0,offset-limit))} style={{padding:12,opacity:offset===0 ? .35 : 1}}><GText weight="bold" style={{color:colors.primary}}>Previous</GText></Pressable>
    <GText tone="muted">Page {Math.floor(offset/limit)+1}</GText>
    <Pressable accessibilityRole="button" disabled={nextOffset==null} onPress={()=>{if(nextOffset!=null)onChange(nextOffset);}} style={{padding:12,opacity:nextOffset==null ? .35 : 1}}><GText weight="bold" style={{color:colors.primary}}>Next</GText></Pressable>
  </View>;
}
