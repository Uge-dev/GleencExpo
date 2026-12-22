import {useState} from 'react';
import {Pressable,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {GText} from '@/components/gleenc/text';
import {useAppTheme} from '@/hooks/use-app-theme';
import {Choice,Panel} from './controls';
import {Button} from '@/features/marketplace/ui';
import {DateTimeFields} from '@/features/forms/date-time-fields';
import {MAX_SCHEDULE_DAYS,scheduleLabel,validateSchedule} from './scheduling';
export function ScheduleControl({value,onChange}:{value?:number;onChange:(at?:number)=>void}){
  const {colors}=useAppTheme();
  const [open,setOpen]=useState(false),[pending,setPending]=useState(Date.now()+3600000),[error,setError]=useState('');
  function begin(){setPending(value||Date.now()+3600000);setError('');setOpen(true);}
  function save(){try{validateSchedule(pending);onChange(pending);setOpen(false);}catch(e){setError(e instanceof Error?e.message:'Choose another time.');}}
  return <Panel><Pressable accessibilityRole="button" accessibilityState={{expanded:open}} onPress={()=>open?setOpen(false):begin()} style={{flexDirection:'row',alignItems:'center',gap:10,minHeight:44}}><Ionicons name="time-outline" size={23} color={colors.primary}/><View style={{flex:1}}><GText weight="bold">When should this post go live?</GText><GText tone="muted">{value?scheduleLabel(value):'Post now'}</GText></View><Ionicons name={open?'chevron-up':'chevron-down'} size={18} color={colors.textMuted}/></Pressable>
    {open?<><View style={{flexDirection:'row',flexWrap:'wrap',gap:7}}><Choice title="In 15 minutes" active={false} onPress={()=>{setPending(Date.now()+15*60000);setError('');}}/><Choice title="In 1 hour" active={false} onPress={()=>{setPending(Date.now()+3600000);setError('');}}/></View><DateTimeFields value={pending} onChange={v=>{setPending(v);setError('');}} minimum={Date.now()} maximum={Date.now()+MAX_SCHEDULE_DAYS*86400000}/><GText tone="muted">Uses your device's time zone.</GText>{error?<GText tone="red">{error}</GText>:null}<Button title="Save post time" onPress={save}/><Button secondary title="Cancel" onPress={()=>setOpen(false)}/></>:null}
    {value?<Pressable onPress={()=>{onChange(undefined);setOpen(false);}} style={{paddingVertical:8}}><GText style={{color:colors.primary}}>Post now instead</GText></Pressable>:null}
  </Panel>;
}
