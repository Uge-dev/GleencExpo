export type PickerMode='date'|'time';
const pad=(n:number)=>String(n).padStart(2,'0');
export function dateValue(at:number){const d=new Date(at);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());}
export function timeValue(at:number){const d=new Date(at);return pad(d.getHours())+':'+pad(d.getMinutes());}
export function mergePicked(value:number,picked:Date,mode:PickerMode):number {
  const d=new Date(value);
  return mode==='date'
    ? new Date(picked.getFullYear(),picked.getMonth(),picked.getDate(),d.getHours(),d.getMinutes()).getTime()
    : new Date(d.getFullYear(),d.getMonth(),d.getDate(),picked.getHours(),picked.getMinutes()).getTime();
}
export function parsePickerValue(value:number,raw:string,mode:PickerMode):number|null {
  const d=new Date(value);
  if(mode==='date'){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(raw))return null;
    const [year,month,day]=raw.split('-').map(Number);
    const next=new Date(year,month-1,day,d.getHours(),d.getMinutes()).getTime();
    return dateValue(next)===raw?next:null;
  }
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(raw))return null;
  const [hour,minute]=raw.split(':').map(Number);
  const next=new Date(d.getFullYear(),d.getMonth(),d.getDate(),hour,minute).getTime();
  return timeValue(next)===raw?next:null;
}
export function formatPickerValue(value:number,mode:PickerMode) {
  const date=new Date(value);
  return mode==='date'?date.toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short',year:'numeric'}):date.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});
}
export type PickerProps={label:string;mode:PickerMode;value:number;onChange:(at:number)=>void;minimum?:number;maximum?:number};

export function durationMinutes(value:string|undefined):number {
  const m=(value||'').trim().match(/^(\d+)\s*(minutes?|hours?|days?)$/i);
  if(!m)return 0;
  const multiplier=/^day/i.test(m[2])?1440:/^hour/i.test(m[2])?60:1;
  const minutes=Number(m[1])*multiplier;
  return Number.isSafeInteger(minutes)&&minutes<=86400?minutes:0;
}
export function durationLabel(minutes:number|undefined):string {
  if(!minutes||!Number.isSafeInteger(minutes)||minutes<0)return '';
  const [amount,unit]=minutes%1440===0?[minutes/1440,'day']:minutes%60===0?[minutes/60,'hour']:[minutes,'minute'];
  return amount+' '+unit+(amount===1?'':'s');
}
export function parseClockRange(value:string):[string,string]|null {
  const parts=value.trim().split(/\s*(?:–|—|-|\bto\b)\s*/i);
  if(parts.length!==2)return null;
  function clock(raw:string) {
    const m=raw.trim().match(/^(\d{1,2})(?::([0-5]\d))?\s*(am|pm)?$/i);
    if(!m)return null;
    let h=Number(m[1]);const minute=Number(m[2]||0),meridiem=m[3]?.toLowerCase();
    if(meridiem){if(h<1||h>12)return null;h=h%12+(meridiem==='pm'?12:0);}
    if(h>23)return null;
    return pad(h)+':'+pad(minute);
  }
  const from=clock(parts[0]),to=clock(parts[1]);
  return from&&to?[from,to]:null;
}
