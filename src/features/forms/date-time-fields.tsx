import {useState} from 'react';
import {View,Pressable} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {GText} from '@/components/gleenc/text';
import {useAppTheme} from '@/hooks/use-app-theme';
import {Choice} from '@/features/create/controls';
import {SystemDatePicker} from './system-date-picker';
import {timeValue,parsePickerValue,parseClockRange,formatPickerValue} from './date-time-values';
export function DateTimeFields({value,onChange,minimum,maximum}:{value:number;onChange:(value:number)=>void;minimum?:number;maximum?:number}){
  return <View style={{gap:10}}><SystemDatePicker label="Date" mode="date" value={value} onChange={onChange} minimum={minimum} maximum={maximum}/><SystemDatePicker label="Time" mode="time" value={value} onChange={onChange}/></View>;
}
export function DurationField({label,value,onChange,options,allowClear=true}:{label:string;value:string;onChange:(value:string)=>void;options?:string[];allowClear?:boolean}){
  const [open,setOpen]=useState(false),{colors}=useAppTheme();
  const times=options||['10 minutes','15 minutes','30 minutes','45 minutes','1 hour','2 hours','4 hours','6 hours','12 hours','1 day','2 days','3 days','5 days','7 days','14 days','30 days'];
  return <View style={{gap:8}}><GText weight="medium">{label}</GText><Pressable accessibilityRole="button" accessibilityState={{expanded:open}} onPress={()=>setOpen(v=>!v)} style={{minHeight:46,paddingHorizontal:12,borderRadius:12,backgroundColor:colors.surfaceSecondary,flexDirection:'row',alignItems:'center',gap:8}}><GText style={{flex:1}}>{value||'Choose how long'}</GText><Ionicons name={open?'chevron-up':'chevron-down'} size={18} color={colors.textMuted}/></Pressable>{open?<View style={{flexDirection:'row',flexWrap:'wrap',gap:7}}>{allowClear?<Choice title="Not set" active={!value} onPress={()=>{onChange('');setOpen(false);}}/>:null}{times.map(t=><Choice key={t} title={t} active={value===t} onPress={()=>{onChange(t);setOpen(false);}}/>)}</View>:null}</View>;
}
export function OrderingHoursField({value,onChange}:{value:string;onChange:(value:string)=>void}){
  const {colors}=useAppTheme(),[open,setOpen]=useState(false);
  const today=Date.now();
  const match=parseClockRange(value);
  const from=parsePickerValue(today,match?.[0]||'09:00','time')??today;
  const to=parsePickerValue(today,match?.[1]||'17:00','time')??today;
  return <View style={{gap:8}}><GText weight="medium">When can buyers order?</GText><Pressable accessibilityRole="button" accessibilityState={{expanded:open}} onPress={()=>setOpen(v=>!v)} style={{minHeight:46,paddingHorizontal:12,borderRadius:12,backgroundColor:colors.surfaceSecondary,flexDirection:'row',alignItems:'center',gap:8}}><GText style={{flex:1}}>{match?formatPickerValue(from,'time')+' – '+formatPickerValue(to,'time'):value||'Any time'}</GText><Ionicons name={open?'chevron-up':'chevron-down'} size={18} color={colors.textMuted}/></Pressable>{open?<><SystemDatePicker label="From" mode="time" value={from} onChange={n=>onChange(timeValue(n)+' – '+timeValue(to))}/><SystemDatePicker label="Until" mode="time" value={to} onChange={n=>onChange(timeValue(from)+' – '+timeValue(n))}/><View style={{flexDirection:'row',gap:8}}><Choice title="Any time" active={!value} onPress={()=>{onChange('');setOpen(false);}}/><Choice title="Done" active onPress={()=>{if(!value)onChange(timeValue(from)+' – '+timeValue(to));setOpen(false);}}/></View></>:null}</View>;
}
