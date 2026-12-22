import { AppSpinner } from '@/features/experience/app-spinner';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/hooks/use-auth';
import { useAppTheme } from '@/hooks/use-app-theme';
import { api } from '@/services/api';
import { getApiErrorMessage } from '@/services/api-client';
import { useLive, useServerQuery, object, rows } from './state';
import { Page, Card, Heading, Button, Input, Row, GText, Action, QueryState, Member, Money, Feedback } from './ui';
import { pickDocument } from './media';

type Evidence = { id: string; name: string };
type IdentityType = 'national_id' | 'drivers_licence' | 'voters_card';
const identityTypes = [
  ['national_id', 'National ID'],
  ['drivers_licence', 'Driving licence'], ['voters_card', 'Voter card'],
];
const names = ['Starter', 'Basic seller', 'Identity', 'Enhanced'];

export function VerificationPage() {
  const { user, refreshSession } = useAuth();
  const { colors } = useAppTheme();
  const live = useLive(), router = useRouter();
  const query = useServerQuery(() => api.verification.get(), 'verification', !!user);
  const state = object(query.data), policy = object(state.policy), checks = object(state.checks);
  const current = Number(state.tier || 0);
  const [selected, setSelected] = useState(0);
  const chosen = useRef(false);
  const [phone, setPhone] = useState(''), [code, setCode] = useState('');
  const [phoneSent, setPhoneSent] = useState(false), [sendUntil, setSendUntil] = useState(0), [seconds, setSeconds] = useState(0);
  const [form, setForm] = useState({ legalName:'', documentType:'national_id', address:'', businessName:'', sourceOfGoods:'' });
  const [documents, setDocuments] = useState<Evidence[]>([]), [addresses, setAddresses] = useState<Evidence[]>([]);
  const [errors, setErrors] = useState<Record<string,string>>({});
  const [notice, setNotice] = useState(''), [success, setSuccess] = useState(false);
  useFocusEffect(useCallback(() => {query.refresh();void refreshSession();}, [user?.id]));
  useEffect(() => {if (!chosen.current && query.data) setSelected(current);}, [query.data, current]);
  useEffect(() => {const update=()=>setSeconds(Math.max(0,Math.ceil((sendUntil-Date.now())/1000)));update();const timer=setInterval(update,1000);return()=>clearInterval(timer);}, [sendUntil]);
  useEffect(() => {
    if (state.status !== 'under_review') return;
    const timer = setInterval(() => {if(AppState.currentState === 'active') query.refresh();}, 20_000);
    return () => clearInterval(timer);
  }, [state.status]);
  const pending = state.status === 'under_review' && Number(state.requestedTier) === selected;
  const approved = selected > 0 && current >= selected;
  const locked = selected > current + 1;
  const update = (key: string, value: string) => {setForm(old=>({...old,[key]:value}));setErrors(old=>({...old,[key]:''}));setNotice('');};

  async function attach(kind: 'identity' | 'address') {
    if (!(await live.ensure())) return;
    const list = kind === 'identity' ? documents : addresses;
    if (list.length >= 3) throw new Error('You can attach up to three files for this step.');
    const file = await pickDocument('document');
    if (!file) return;
    const evidence = { id:file.id, name: 'Document ' + (list.length + 1) };
    if (kind === 'identity') setDocuments(old=>[...old,evidence]);
    else setAddresses(old=>[...old,evidence]);
    return {attached:true};
  }
  async function submit() {
    const next: Record<string,string> = {};
    if (selected === 2) {
      if (form.legalName.trim().length < 2) next.legalName='Enter your name exactly as it appears on your identity document.';
      if (!documents.length) next.documents='Attach at least one readable identity document.';
    }
    if (form.address.trim().length < 5) next.address='Enter your complete residential or business address.';
    if (selected === 3) {
      if (!addresses.length) next.addresses='Attach at least one proof of address or business document.';
      if (form.sourceOfGoods.trim().length < 10) next.sourceOfGoods='Briefly explain where you obtain the products you sell (at least 10 characters).';
    }
    setErrors(next);setNotice('');
    if (Object.keys(next).length) return;
    if (!(await live.ensure(true,false))) return;
    try {
      const payload = selected === 2
        ? {...form,tier:2 as const,documentType:form.documentType as IdentityType,documentIds:documents.map(file=>file.id),addressEvidenceIds:[]}
        : {tier:3 as const,address:form.address,businessName:form.businessName,sourceOfGoods:form.sourceOfGoods,addressEvidenceIds:addresses.map(file=>file.id)};
      await api.verification.submit(payload);
      setSuccess(true);setNotice(`Tier ${selected} submitted. We will notify you when the review is complete.`);
      setDocuments([]);setAddresses([]);
      query.refresh();live.changed();
      return {submitted:true};
    } catch (failure) {setSuccess(false);setNotice(getApiErrorMessage(failure));}
  }
  function files(list: Evidence[], remove: (id:string)=>void) {
    return list.map(file=><View key={file.id} style={styles.file}><Ionicons name="document-attach-outline" size={20} color={colors.text}/><GText style={{flex:1}}>{file.name}</GText><Pressable accessibilityLabel="Remove attached document" onPress={()=>remove(file.id)} style={styles.remove}><Ionicons name="close" size={21} color={colors.text}/></Pressable></View>);
  }
  const checklist = [
    {key:'email',label:'Email address',detail:'Confirm ownership of your email.',route:'/verify-email',icon:'mail-outline'},
    {key:'profile',label:'Personal profile',detail:'Name, username and location.',route:'/edit-profile',icon:'person-outline'},
    {key:'selling',label:'Selling details',detail:'Store, dispatch address and contact details.',route:'/selling-settings',icon:'storefront-outline'},
  ];
  return <Page title="Verification"><Member><QueryState query={query}>
    <View style={styles.current}><View style={{flex:1,gap:5}}><GText tone="muted">Your verified level</GText><GText weight="bold" style={{fontSize:25}}>Tier {current}</GText></View><Ionicons name={current?'shield-checkmark':'shield-outline'} size={34} color={current?colors.success:colors.textMuted}/></View>
    <View style={styles.tiers}>{[0,1,2,3].map(tier=><Pressable key={tier} accessibilityRole="tab" accessibilityState={{selected:selected===tier}} onPress={()=>{chosen.current=true;setSelected(tier);setErrors({});setNotice('');}} style={[styles.tier,{backgroundColor:selected===tier?colors.text:colors.surfaceSecondary,borderColor:colors.border}]}><GText weight="bold" style={{color:selected===tier?colors.background:colors.text}}>Tier {tier}</GText><Ionicons name={tier>0&&current>=tier?'checkmark-circle':tier>current+1?'lock-closed-outline':'ellipse-outline'} size={16} color={tier>0&&current>=tier?colors.success:selected===tier?colors.background:colors.textMuted}/></Pressable>)}</View>
    {query.loading ? <AppSpinner color={colors.text}/> : null}
    <View style={{gap:6}}><Heading>{names[selected]}</Heading>{selected>0?<><GText tone="muted">Maximum product price</GText>{selected === 3 ? <GText weight="bold">No tier price cap</GText> : <Money amount={rows(policy.tiers).find(t=>Number(t.tier)===selected)?.limitKobo}/>}</>:null}</View>
    {notice?<Feedback message={notice} success={success}/>:null}
    {approved ? <Card><View style={styles.line}><Ionicons name="checkmark-circle" size={30} color={colors.success}/><Heading>Tier {selected} verified</Heading></View><GText>Your requirements for this tier are complete.</GText>{selected<3?<Button title={`Explore Tier ${selected+1}`} secondary onPress={()=>{chosen.current=true;setSelected(selected+1);}}/>:null}</Card>
    : pending ? <Card><View style={styles.line}><Ionicons name="time-outline" size={28} color={colors.warning}/><Heading>Review in progress</Heading></View><GText>Your Tier {selected} documents have been submitted. You can continue using your current verified level.</GText><Button secondary title="Check status" onPress={()=>query.refresh()}/></Card>
    : locked ? <Card><Ionicons name="lock-closed-outline" size={28} color={colors.textMuted}/><Heading>Complete Tier {selected-1} first</Heading><GText>Each level builds on the checks from the previous tier.</GText><Button title={`Go to Tier ${current+1}`} onPress={()=>setSelected(current+1)}/></Card>
    : selected===0 ? <Card><Heading>Your account is ready to explore</Heading><GText>Complete Tier 1 to verify your seller profile. You can complete these checks before uploading a product.</GText><Button title="Start Tier 1" onPress={()=>{chosen.current=true;setSelected(1);}}/></Card>
    : selected===1 ? <View style={{gap:14}}>
      {checklist.map(item=><View key={item.key} style={[styles.check,{borderColor:colors.border}]}><View style={{flex:1,gap:5}}><GText weight="bold">{item.label}</GText><GText tone="muted" style={{fontSize:12}}>{checks[item.key]?'Verified and complete':item.detail}</GText></View>{checks[item.key]?<Ionicons name="checkmark-circle" size={24} color={colors.success}/>:<Pressable accessibilityRole="button" accessibilityLabel={'Complete '+item.label} onPress={()=>router.push(item.route as any)} style={styles.remove}><Ionicons name="arrow-forward" size={22} color={colors.text}/></Pressable>}</View>)}

      <Action title="Refresh completed checks" secondary run={async()=>{await refreshSession();query.refresh();live.changed();return {refreshed:true};}}/>
    </View> : <Card>
      {state.reason && Number(state.requestedTier)===selected?<Feedback message={String(state.reason)}/>:null}
      {selected===2?<>{policy.phoneAvailable ? <View style={{ gap: 10, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: colors.border }}><View style={styles.line}><Heading>Optional phone verification</Heading>{checks.phone?<Ionicons name="checkmark-circle" size={25} color={colors.success}/>:null}</View>
        {checks.phone ? <GText>Your phone number is verified.</GText> : <>
          <Input label="Phone number with country code" value={phone} onChange={setPhone} placeholder="+2348012345678"/>
          <Action title={seconds?`Send again in ${seconds}s`:phoneSent?'Resend phone code':'Send phone code'} disabled={!policy.phoneAvailable||seconds>0} run={async()=>{
            if(!/^\+[1-9]\d{7,14}$/.test(phone.trim()))throw new Error('Enter your phone number with its country code, such as +2348012345678.');
            await api.verification.requestPhone(phone.trim());setPhoneSent(true);setSendUntil(Date.now()+60000);return {sent:true};
          }} successMessage="Phone code sent. Check your messages."/>
          {phoneSent?<><Input label="Phone verification code" numeric value={code} onChange={value=>setCode(value.replace(/\D/g,''))}/><Action title="Verify phone" disabled={!code} successMessage="Phone verified successfully." run={async()=>{await api.verification.confirmPhone(code);await refreshSession();query.refresh();live.changed();return {verified:true};}}/></>:null}
        </>}
      </View> : null}<GText tone="muted">The name on your identity document must match the name on your linked payout account.</GText>
        <Input label="Full name on identity document" value={form.legalName} onChange={value=>update('legalName',value)} error={errors.legalName}/>
        <View style={styles.types}>{identityTypes.map(([key,label])=><Pressable key={key} accessibilityRole="radio" accessibilityState={{selected:form.documentType===key}} onPress={()=>update('documentType',key)} style={[styles.type,{backgroundColor:form.documentType===key?colors.surfaceSecondary:colors.surface,borderColor:form.documentType===key?colors.text:colors.border}]}><GText>{label}</GText></Pressable>)}</View>
        <Action title={documents.length?'Add another identity document':'Attach identity document'} secondary disabled={documents.length>=3} run={()=>attach('identity')}/>
        {files(documents,id=>setDocuments(old=>old.filter(file=>file.id!==id)))}
        {errors.documents?<Feedback message={errors.documents}/>:null}
      </>:<><View style={styles.line}><Ionicons name="shield-checkmark" size={24} color={colors.success}/><GText>Tier 2 identity checks completed</GText></View><GText tone="muted">Provide additional address or business evidence and explain how you obtain the goods you sell. Your approved identity is reused securely.</GText><Input label="Business name (if applicable)" value={form.businessName} onChange={value=>update('businessName',value)}/></>}
      <Input label="Residential or business address" value={form.address} onChange={value=>update('address',value)} error={errors.address} maxLength={500}/>
      {selected===3?<><Input label="Where do your products come from?" value={form.sourceOfGoods} onChange={value=>update('sourceOfGoods',value)} multiline maxLength={2000} error={errors.sourceOfGoods}/><Action title="Attach proof of address or business" secondary disabled={addresses.length>=3} run={()=>attach('address')}/>{files(addresses,id=>setAddresses(old=>old.filter(file=>file.id!==id)))}{errors.addresses?<Feedback message={errors.addresses}/>:null}</>:null}
      <GText tone="muted" style={{fontSize:12,lineHeight:19}}>Documents are available only to authorised reviewers.</GText>
      <Action title={`Submit Tier ${selected} for review`} run={submit}/>
    </Card>}
  </QueryState></Member></Page>;
}
const styles=StyleSheet.create({
  current:{flexDirection:'row',alignItems:'center',paddingVertical:8},tiers:{flexDirection:'row',gap:7},
  tier:{flex:1,borderWidth:1,borderRadius:14,paddingVertical:13,alignItems:'center',gap:7},
  line:{flexDirection:'row',alignItems:'center',gap:10},check:{flexDirection:'row',alignItems:'center',gap:12,paddingVertical:15,borderBottomWidth:1},
  remove:{height:44,width:44,justifyContent:'center',alignItems:'center'},
  file:{flexDirection:'row',alignItems:'center',gap:10},types:{flexDirection:'row',flexWrap:'wrap',gap:8},type:{borderWidth:1,borderRadius:12,padding:12},
});
