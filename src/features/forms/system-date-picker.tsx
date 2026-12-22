import {createElement} from 'react';
import {View} from 'react-native';
import {GText} from '@/components/gleenc/text';
import {useAppTheme} from '@/hooks/use-app-theme';
import {dateValue,timeValue,parsePickerValue,type PickerProps} from './date-time-values';
export function SystemDatePicker({label,mode,value,onChange,minimum,maximum}:PickerProps){
  const {colors}=useAppTheme();
  return <View style={{flex:1,gap:6}}><GText weight="medium">{label}</GText>{createElement('input',{
    type:mode, value:mode==='date'?dateValue(value):timeValue(value), 'aria-label':label,
    min:mode==='date'&&minimum!==undefined?dateValue(minimum):undefined,
    max:mode==='date'&&maximum!==undefined?dateValue(maximum):undefined,
    onChange:(e:React.ChangeEvent<HTMLInputElement>)=>{const next=parsePickerValue(value,e.target.value,mode);if(next!==null)onChange(next);},
    style:{minHeight:48,border:0,borderRadius:12,padding:'0 12px',backgroundColor:colors.surfaceSecondary,color:colors.text,fontSize:15,width:'100%',boxSizing:'border-box'}
  })}</View>;
}
