import {useState} from 'react';
import {Modal,Platform,Pressable,View} from 'react-native';
import {showDialog} from '@/features/experience/app-dialog';
let nativePicker:typeof import('@react-native-community/datetimepicker')|undefined;
import {Ionicons} from '@expo/vector-icons';
import {SafeAreaView} from 'react-native-safe-area-context';
import {GText} from '@/components/gleenc/text';
import {useAppTheme} from '@/hooks/use-app-theme';
import {formatPickerValue,mergePicked,type PickerProps} from './date-time-values';

export function SystemDatePicker({label,mode,value,onChange,minimum,maximum}:PickerProps) {
  const {colors}=useAppTheme();
  const [open,setOpen]=useState(false),[pending,setPending]=useState(value);
  const min=mode==='date'&&minimum!==undefined?new Date(minimum):undefined;
  const max=mode==='date'&&maximum!==undefined?new Date(maximum):undefined;
  function begin(){
    try{
    nativePicker??=require('@react-native-community/datetimepicker');
    if(Platform.OS==='android'){
      nativePicker!.DateTimePickerAndroid.open({value:new Date(value),mode,display:'spinner',minimumDate:min,maximumDate:max,onChange:(event,date)=>{if(event.type==='set'&&date)onChange(mergePicked(value,date,mode));}});
    }else{setPending(value);setOpen(true);}
    }catch{showDialog('Date and time unavailable','Please install a Gleenc development build that includes the date and time picker.');}
  }
  const DateTimePicker=nativePicker?.default;
  return <View style={{flex:1,gap:6}}>
    <GText weight="medium">{label}</GText>
    <Pressable accessibilityRole="button" accessibilityLabel={label+': '+formatPickerValue(value,mode)} onPress={begin} style={{minHeight:48,borderRadius:12,paddingHorizontal:12,backgroundColor:colors.surfaceSecondary,flexDirection:'row',alignItems:'center',gap:8}}>
      <Ionicons name={mode==='date'?'calendar-outline':'time-outline'} size={19} color={colors.primary}/><GText style={{flex:1}}>{formatPickerValue(value,mode)}</GText><Ionicons name="chevron-down" size={16} color={colors.textMuted}/>
    </Pressable>
    {Platform.OS==='ios'&&open&&DateTimePicker?<Modal transparent visible animationType="slide" onRequestClose={()=>setOpen(false)}>
      <View style={{flex:1,backgroundColor:'#0007',justifyContent:'flex-end'}}>
        <Pressable style={{flex:1}} accessibilityLabel="Cancel" onPress={()=>setOpen(false)}/>
        <SafeAreaView edges={['bottom']} style={{backgroundColor:colors.background,borderTopLeftRadius:24,borderTopRightRadius:24,padding:18}}>
          <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}>
            <Pressable onPress={()=>setOpen(false)} style={{padding:9}}><GText>Cancel</GText></Pressable>
            <GText weight="bold">{label}</GText>
            <Pressable onPress={()=>{onChange(pending);setOpen(false);}} style={{padding:9}}><GText weight="bold" style={{color:colors.primary}}>Done</GText></Pressable>
          </View>
          <DateTimePicker value={new Date(pending)} mode={mode} display="spinner" minimumDate={min} maximumDate={max} onChange={(_,date)=>{if(date)setPending(mergePicked(pending,date,mode));}} style={{alignSelf:'stretch',height:216}}/>
        </SafeAreaView>
      </View>
    </Modal>:null}
  </View>;
}
