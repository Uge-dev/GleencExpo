import {useState} from 'react';
import {Pressable, View} from 'react-native';
import {GText} from '@/components/gleenc/text';
import {useAppTheme} from '@/hooks/use-app-theme';
import {NIGERIAN_STATES, lgasForState, selectedProductStates, type ProductDeliveryRestriction} from './delivery-location';

function Chip({title,active,onPress,disabled=false}:{title:string;active?:boolean;onPress:()=>void;disabled?:boolean}) {
  const {colors}=useAppTheme();
  return <Pressable accessibilityRole="button" accessibilityState={{selected:!!active,disabled}} disabled={disabled} onPress={onPress} style={{paddingVertical:9,paddingHorizontal:12,borderRadius:18,backgroundColor:active?colors.primary:colors.surfaceSecondary,opacity:disabled?.5:1}}><GText weight="bold" style={{fontSize:13,color:active?'#fff':colors.text}}>{title}</GText></Pressable>;
}
const wrap={flexDirection:'row' as const,flexWrap:'wrap' as const,gap:7};

export function LocationLgaPicker({country,state,value,onChange}:{country:string;state:string;value?:string;onChange:(lga:string)=>void}) {
  const [open,setOpen]=useState(false);
  const options=lgasForState(country,state);
  if(!options.length)return null;
  return <View style={{gap:8}}>
    <Chip title={value?'LGA: '+value:'Select LGA (if required)'} onPress={()=>setOpen(!open)} active={!!value}/>
    {open?<View style={wrap}><Chip title="Not specified" active={!value} onPress={()=>{onChange('');setOpen(false);}}/>{options.map(lga=><Chip key={lga} title={lga} active={value===lga} onPress={()=>{onChange(lga);setOpen(false);}}/>)}</View>:null}
  </View>;
}
export function StateMultiSelect({value,onChange}:{value:string[];onChange:(states:string[])=>void}) {
  return <View style={{gap:10}}>
    <View style={wrap}><Chip title="Select all states" active={value.length===NIGERIAN_STATES.length} onPress={()=>onChange([...NIGERIAN_STATES])}/><Chip title="Clear all" onPress={()=>onChange([])}/></View>
    <View style={wrap}>{NIGERIAN_STATES.map(state=><Chip key={state} title={state==='FCT'?'Abuja (FCT)':state} active={value.includes(state)} onPress={()=>onChange(value.includes(state)?value.filter(v=>v!==state):[...value,state])}/>)}</View>
  </View>;
}
export function stateSummary(states:string[]) {
  return states.length===NIGERIAN_STATES.length?'All states and Abuja':states.length>3?states.slice(0,3).join(', ')+' + '+(states.length-3)+' more':states.join(', ')||'No states selected';
}
export function ProductDeliveryEditor({value,onChange}:{value?:ProductDeliveryRestriction;onChange:(value:ProductDeliveryRestriction)=>void}) {
  const [open,setOpen]=useState(false);
  const selected=selectedProductStates(value);
  const {colors}=useAppTheme();
  return <View style={{gap:10}}>
    <GText weight="bold">Where can you deliver this product?</GText>
    <View style={wrap}><Chip title="Use shop delivery areas" active={value==null} onPress={()=>{onChange(null);setOpen(false);}}/><Chip title="Choose states" active={value!=null} onPress={()=>{if(value==null)onChange([]);setOpen(true);}}/></View>
    {value!=null?<><Pressable accessibilityRole="button" accessibilityState={{expanded:open}} onPress={()=>setOpen(!open)} style={{minHeight:46,justifyContent:'center',paddingHorizontal:12,borderRadius:12,backgroundColor:colors.surfaceSecondary}}>
      <GText weight="bold">{selected.length?stateSummary(selected):'Choose delivery states'}</GText><GText tone="muted">{open?'Hide states':'Edit states'} · {selected.length} selected</GText>
    </Pressable>{open?<><StateMultiSelect value={selected} onChange={states=>onChange(states.map(state=>({state,lgas:[]})))}/><Chip title="Done" active onPress={()=>setOpen(false)} disabled={!selected.length}/></>:null}</>:null}
  </View>;
}
