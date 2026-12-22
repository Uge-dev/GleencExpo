import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const ts = require('typescript');
const clientSource = fs.readFileSync(new URL('../src/services/gleenc-api.js', import.meta.url), 'utf8');
const { createGleencApi } = await import('data:text/javascript;base64,' + Buffer.from(clientSource).toString('base64'));
function compile(file, modules = {}, globals = {}) {
  const input = fs.readFileSync(new URL('../src/' + file, import.meta.url), 'utf8');
  const output = ts.transpileModule(input, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const exports = {};
  vm.runInNewContext(output, { exports, require: name => { if (!(name in modules)) throw new Error('Unexpected dependency: ' + name); return modules[name]; }, URL, AbortController, Headers, FormData, fetch, setTimeout, clearTimeout, __DEV__:true, ...globals }, { filename: file });
  return exports;
}
const mapper = compile('features/feed/remote-feed.ts', { '@/constants/config': { AppConfig: { sharedApiBaseUrl: 'https://backend.test/api/v2' } } });
const session = suffix => ({ accessToken:'access-' + suffix, refreshToken:'refresh-' + suffix, sessionId:'session-' + suffix, accessExpiresAt:new Date(Date.now()+60000).toISOString(), expiresAt:new Date(Date.now()+3600000).toISOString(), tokenType:'Bearer' });
const ok = data => new Response(JSON.stringify({ data }), { status: 200 });
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
const post = (id='post1') => ({ id, author:{id:'promoter',name:'Author',username:'author'}, originalOwner:{id:'seller',name:'Seller'}, product:{id:'product1',ownerId:'seller',name:'Bowl',storeName:'Store',category:'Kitchen',description:'Full details',priceKobo:500000,stock:8,media:[{kind:'image',url:'https://cdn.test/image.png'}],presentation:'image'}, counts:{likeCount:2,liked:true,commentCount:3}, markupBps:2000, createdAt:'2026-10-01T12:00:00Z' });
test('feed preserves original product, post, seller and promoter identities and caps legacy markup at 10%', () => {
  const item = mapper.mapRemotePost(post());
  assert.equal(item.id,'post1'); assert.equal(item.remote.productId,'product1'); assert.equal(item.remote.authorId,'promoter'); assert.equal(item.sellerId,'seller');
  assert.equal(item.priceKobo,550000); assert.equal(item.likes,2); assert.equal(item.remote.viewerLiked,true);
});
test('seller-funded reshares preserve the original buyer price', () => {
  const p = post(); p.commissionMode = 'seller_funded'; p.affiliateBps = 800;
  const item = mapper.mapRemotePost(p);
  assert.equal(item.priceKobo,500000); assert.equal(item.remote.markupBps,0);
});
test('video presentation, multiple image gallery, and missing media have no demo fallback', () => {
  const p=post(); p.product.presentation='video'; p.product.media.push({kind:'video',url:'https://cdn.test/movie.mp4'});
  assert.equal(mapper.mapRemotePost(p).videoUrl,'https://cdn.test/movie.mp4'); assert.equal(mapper.mapRemotePost(p).kind,'video');
  p.product.media=[]; assert.equal(mapper.mapRemotePost(p).image,'');
  p.product.media=[{kind:'image',url:'file:///private/key'},{kind:'video',url:'javascript:alert(1)'}];
  assert.equal(mapper.mapRemotePost(p).videoUrl,''); assert.equal(mapper.mapRemotePost(p).images.length,0);
});
test('filtered empty server pages still preserve nextOffset and invalid responses fail visibly', () => {
  assert.equal(mapper.mapRemotePage({posts:[],nextOffset:20}).nextOffset,20);
  assert.throws(() => mapper.mapRemotePage({posts:[]}));
  assert.equal(mapper.mapRemotePost({id:'missing-product'}),null);
});
test('browser transport uses cookies and never stores mobile tokens', async () => {
  let request, saves=0;
  const api=createGleencApi({baseUrl:'https://api.test/api/v2',platform:'web',saveSession:async()=>saves++,fetchImpl:async(_url,options)=>{request=options;return ok({user:{id:'browser'},session:session('browser')});}});
  await api.auth.login({email:'x@test',password:'unused'});
  assert.equal(request.credentials,'include'); assert.equal(request.headers.Authorization,undefined); assert.equal(saves,0);
});
test('native requests share one refresh and retry with the rotated bearer, without cookie auth', async () => {
  let saved=session('old'), refreshes=0;
  const api=createGleencApi({baseUrl:'https://api.test/api/v2',platform:'ios',getSession:async()=>saved,saveSession:async s=>{saved=s;},fetchImpl:async(url,options)=>{
    assert.equal(options.credentials,'omit');
    if(url.endsWith('/auth/refresh')) {refreshes++; await new Promise(r=>setTimeout(r,5));return ok(session('new'));}
    return options.headers.Authorization==='Bearer access-old' ? new Response('{}',{status:401}) : ok({user:{id:'real'}});
  }});
  await Promise.all([api.account.get(),api.account.get()]); assert.equal(refreshes,1); assert.equal(saved.accessToken,'access-new');
});
test('late login cannot restore tokens after logout', async () => {
  const response=deferred(); let stored=null;
  const api=createGleencApi({baseUrl:'https://api.test/api/v2',platform:'android',getSession:async()=>stored,saveSession:async s=>{stored=s;},clearSession:async()=>{stored=null;},fetchImpl:async url=>url.endsWith('/auth/login') ? response.promise : ok({})});
  const login=api.auth.login({email:'buyer@test',password:'unused'}); const rejected=assert.rejects(login,error=>error.status===409);
  await api.auth.logout(); response.resolve(ok({user:{id:'buyer'},session:session('old')})); await rejected; assert.equal(stored,null);
});
test('late refresh cannot restore tokens after logout', async () => {
  const response=deferred(); let stored=session('old'), entered=deferred();
  const api=createGleencApi({baseUrl:'https://api.test/api/v2',platform:'ios',getSession:async()=>stored,saveSession:async s=>{stored=s;},clearSession:async()=>{stored=null;},fetchImpl:async url=>{if(url.endsWith('/auth/refresh')) {entered.resolve(); return response.promise;} return ok({});}});
  const refresh=api.refresh(); await entered.promise; await api.auth.logout(); response.resolve(ok(session('new'))); assert.equal(await refresh,false); assert.equal(stored,null);
});
test('late logout cannot delete a newer login session', async () => {
  const response=deferred(); let stored=session('old');
  const api=createGleencApi({baseUrl:'https://api.test/api/v2',platform:'android',getSession:async()=>stored,saveSession:async s=>{stored=s;},clearSession:async()=>{stored=null;},fetchImpl:async url=>url.endsWith('/auth/logout')?response.promise:ok({user:{id:'new'},session:session('new')})});
  const logout=api.auth.logout(); const rejected=assert.rejects(logout,error=>error.status===409);
  await api.auth.login({email:'new@test',password:'unused'}); response.resolve(ok({})); await rejected; assert.equal(stored.accessToken,'access-new');
});
test('refresh network failure preserves keychain credentials', async () => {
  let clears=0; const api=createGleencApi({baseUrl:'https://api.test/api/v2',platform:'ios',getSession:async()=>session('old'),clearSession:async()=>clears++,fetchImpl:async()=>{throw new Error('offline');}});
  await assert.rejects(api.refresh(),/offline/); assert.equal(clears,0);
});
test('expired refresh invalidates the native session', async () => {
  let clears=0; const api=createGleencApi({baseUrl:'https://api.test/api/v2',platform:'ios',getSession:async()=>session('old'),clearSession:async()=>clears++,fetchImpl:async()=>new Response('{}',{status:401})});
  assert.equal(await api.refresh(),false); assert.equal(clears,1);
});
test('insecure API URLs and cross-origin request paths are rejected', async () => {
  assert.throws(()=>createGleencApi({baseUrl:'http://api.test/api/v2'}));
  assert.throws(()=>createGleencApi({baseUrl:'https://secret@api.test/api/v2'}));
  const api=createGleencApi({baseUrl:'https://api.test/api/v2'});
  await assert.rejects(api.request('//other.test/account'),/Invalid API path/);
});
test('corrupt secure storage is cleared; browser never accesses SecureStore', async () => {
  let removed=0; const native=compile('services/api.ts', {'expo/fetch':{fetch},'expo-secure-store':{getItemAsync:async()=>'{invalid',deleteItemAsync:async()=>removed++},'react-native':{Platform:{OS:'ios'}},'@/constants/config':{AppConfig:{sharedApiBaseUrl:'https://api.test/api/v2'}},'./gleenc-api':{createGleencApi}});
  assert.equal(await native.readSession(),null); assert.equal(removed,1);
  const web=compile('services/api.ts', {'expo/fetch':{fetch},'expo-secure-store':{getItemAsync:async()=>{throw new Error('browser keychain access');}},'react-native':{Platform:{OS:'web'}},'@/constants/config':{AppConfig:{sharedApiBaseUrl:'https://api.test/api/v2'}},'./gleenc-api':{createGleencApi}});
  assert.equal(await web.readSession(),null);
});
test('menu base zero is labelled as configurable pricing, not a free completed meal', () => {
  const data=compile('features/feed/data.ts'); const p=post(); p.product.priceKobo=0; p.product.ordering={format:'menu'};
  const item=mapper.mapRemotePost(p); assert.equal(data.listingPrice(item),'Choose items for price');
});
test('logout still removes local credentials if the network is unavailable', async () => {
  let saved=session('old'); const api=createGleencApi({baseUrl:'https://api.test/api/v2',platform:'android',getSession:async()=>saved,clearSession:async()=>{saved=null;},fetchImpl:async()=>{throw new Error('offline');}});
  await assert.rejects(api.auth.logout(),/offline/); assert.equal(saved,null);
});

test('only original seller product posts can be reshared, including when an existing reshare has zero markup', () => {
  const original = post();
  original.author.id = original.product.ownerId;
  original.markupBps = 0;
  assert.equal(mapper.mapRemotePost(original).remote.reshareEnabled, true);
  assert.equal(mapper.mapRemotePost({ ...original, originalPostId: 'earlier-post' }).remote.reshareEnabled, false);
  assert.equal(mapper.mapRemotePost({ ...original, author: { id: 'promoter' } }).remote.reshareEnabled, false);
  original.product.reshareEnabled = false;
  assert.equal(mapper.mapRemotePost(original).remote.reshareEnabled, false);
});

const location = compile('features/live/delivery-location.ts', {'@/data/nigeria-lgas.json':JSON.parse(fs.readFileSync(new URL('../src/data/nigeria-lgas.json',import.meta.url),'utf8'))});
test('delivery destination is explicit, Nigerian state is required, and optional city is transmitted', () => {
  const destination={country:'Nigeria',state:'Edo',city:'Benin City'};
  assert.equal(location.validDestination(destination),true);
  assert.equal(location.validDestination({country:'Nigeria',state:'',city:''}),false);
  assert.equal(location.validDestination({country:'Nigeria',state:'Unknown',city:''}),false);
  assert.equal(location.validDestination({country:'Ghana',state:'',city:''}),true);
  assert.equal(location.validDestination({country:'Nigeria',state:'Abuja',city:'Garki'}),true);
  assert.deepEqual(JSON.parse(JSON.stringify(location.deliveryParams(destination))),{deliveryCountry:'Nigeria',deliveryState:'Edo',deliveryCity:'Benin City'});
  assert.equal(location.deliveryKey(null),'all');
  assert.notEqual(location.deliveryKey(destination),location.deliveryKey({...destination,city:'Auchi'}));
});
test('checkout guidance respects whole-state FCT coverage and negotiated exceptions', () => {
  const product={deliveryCoverage:{countries:['Nigeria'],states:['FCT'],localities:[{state:'FCT',city:'Garki'}]},deliveryExtraAreas:[{country:'Nigeria',state:'Abuja',city:'Wuse'}]};
  for(const state of ['FCT','Abuja','Federal Capital Territory']){
    assert.equal(location.deliveryCoverageError(product,{country:'Nigeria',state,city:'Garki'}),'');
    assert.equal(location.deliveryCoverageError(product,{country:'Nigeria',state,city:'Wuse'}),'');
    assert.equal(location.deliveryCoverageError(product,{country:'Nigeria',state,city:'Other'}),'');
    assert.equal(location.deliveryCoverageError(product,{country:'Nigeria',state,city:''}),'');
  }
  assert.notEqual(location.deliveryCoverageError(product,{country:'Nigeria',state:'Edo',city:'Benin City'}),'');
});
test('older backend cannot silently present unfiltered results as delivery matches', () => {
  const destination={country:'Nigeria',state:'Edo',city:'Benin City'};
  assert.throws(()=>location.requireDeliveryFilter({posts:[]},destination),/updated Gleenc backend/);
  assert.equal(location.requireDeliveryFilter({deliveryFilterApplied:true,posts:[]},destination).deliveryFilterApplied,true);
  assert.throws(()=>location.requireCataloguePage([],destination),/updated Gleenc backend/);
  assert.equal(location.requireCataloguePage({items:[],nextOffset:null,deliveryFilterApplied:true},destination).items.length,0);
});
test('location parameters reach feed, search, and catalogue without changing the legacy catalogue request', async()=>{
  const requests=[];
  const api=createGleencApi({baseUrl:'https://api.test/api/v2',platform:'web',fetchImpl:async url=>{requests.push(new URL(url));return ok({deliveryFilterApplied:true,items:[],posts:[],products:[],nextOffset:null});}});
  const params=location.deliveryParams({country:'Nigeria',state:'Edo',city:'Benin City'});
  await api.feed({...params,limit:30,offset:60});
  await api.search({...params,q:'shoes',limit:30,offset:30});
  await api.catalogue.page('seller1',{...params,limit:30});
  await api.catalogue.get('seller1');
  for(const url of requests.slice(0,3)){
    assert.equal(url.searchParams.get('deliveryCountry'),'Nigeria');
    assert.equal(url.searchParams.get('deliveryState'),'Edo');
    assert.equal(url.searchParams.get('deliveryCity'),'Benin City');
  }
  assert.equal(requests[0].searchParams.get('offset'),'60');
  assert.equal(requests[2].searchParams.get('includePage'),'1');
  assert.equal(requests[3].searchParams.get('deliveryCountry'),null);
});

test('product restrictions enforce whole states before legacy coverage',()=>{
 const a={country:'Nigeria',state:'Edo',city:'Benin City',lga:'Oredo'};
 const rule=[{state:'Edo',lgas:['Oredo']},{state:'Lagos',lgas:[]}];
 assert.equal(Object.values(location.NIGERIA_LGAS).flat().length,774);
 assert.equal(location.validProductDeliveryRestriction(rule),true);
 assert.equal(location.validProductDeliveryRestriction([{state:'Edo',lgas:['Ikeja']}]),false);
 assert.equal(location.validProductDeliveryRestriction([]),false);
 assert.equal(location.deliveryCoverageError({deliveryRestriction:rule,deliveryCoverage:{worldwide:true}},a),'');
 assert.equal(location.deliveryCoverageError({deliveryRestriction:rule,deliveryCoverage:{worldwide:true}},{...a,lga:'Egor'}),'');
 assert.equal(location.deliveryCoverageError({deliveryRestriction:rule,deliveryExtraAreas:[{country:'Nigeria',state:'Edo'}]},{...a,lga:''}),'');
 assert.equal(location.deliveryCoverageError({deliveryRestriction:rule},{...a,state:'Lagos',lga:'Ikeja'}),'');
 assert.equal(location.deliveryParams(a).deliveryLga,'Oredo');
 assert.notEqual(location.deliveryKey(a),location.deliveryKey({...a,lga:'Egor'}));
});

test('state-only serialization supports selecting all states and does not depend on LGA',()=>{
 const rules=location.NIGERIAN_STATES.map(state=>({state,lgas:[]}));
 assert.equal(rules.length,37);assert.equal(location.validProductDeliveryRestriction(rules),true);
 const old=[{state:'Edo',lgas:['Oredo']},{state:'Lagos',lgas:[]}];
 assert.deepEqual(JSON.parse(JSON.stringify(location.stateOnlyRestriction(old))),JSON.parse(JSON.stringify(rules.filter(rule=>['Edo','Lagos'].includes(rule.state)))));
 assert.equal(location.restrictionAllows(old,{country:'Nigeria',state:'Edo',city:'Auchi'}),true);
 assert.equal(location.restrictionAllows(old,{country:'Nigeria',state:'Delta',city:'Asaba'}),false);
 assert.equal(location.restrictionAllows(old,{country:'Ghana',state:'Edo',city:''}),false);
});
const dates=compile('features/forms/date-time-values.ts');
test('calendar and time changes preserve the other selected part and reject invalid dates',()=>{
 const base=new Date(2027,0,18,9,30).getTime();
 const day=dates.mergePicked(base,new Date(2027,1,12,15,12),'date');
 assert.equal(dates.dateValue(day),'2027-02-12');assert.equal(dates.timeValue(day),'09:30');
 const time=dates.mergePicked(day,new Date(2029,3,9,18,45),'time');
 assert.equal(dates.dateValue(time),'2027-02-12');assert.equal(dates.timeValue(time),'18:45');
 assert.equal(dates.parsePickerValue(time,'2027-02-30','date'),null);
 assert.equal(dates.parsePickerValue(time,'25:00','time'),null);
 assert.equal(dates.timeValue(dates.parsePickerValue(time,'07:20','time')),'07:20');
 assert.equal(dates.durationMinutes('2 days'),2880);
 assert.equal(dates.durationMinutes('30 minutes'),30);
 assert.equal(dates.durationLabel(2880),'2 days');
 assert.equal(dates.durationLabel(60),'1 hour');
 assert.deepEqual(JSON.parse(JSON.stringify(dates.parseClockRange('9 am – 7 pm'))),['09:00','19:00']);
 assert.deepEqual(JSON.parse(JSON.stringify(dates.parseClockRange('08:30 – 16:45'))),['08:30','16:45']);
 assert.equal(dates.parseClockRange('whenever'),null);
});
