import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url),ts=require('typescript');
function compile(file,modules,globals={}) {
 const output=ts.transpileModule(fs.readFileSync(new URL('../src/'+file,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const exports={};vm.runInNewContext(output,{exports,require:name=>{if(!(name in modules))throw Error('Unexpected dependency '+name);return modules[name];},FormData,Blob,URL,Error,FileReader:class{},setTimeout,clearTimeout,...globals});return exports;
}
function mediaHarness({size=128,exists=true}={}) {
 let submitted;
 class NativeFile extends Blob {constructor(uri){super([new Uint8Array(size)],{type:'image/png'});this.uri=uri;this.exists=exists;}}
 const exports=compile('features/live/media.ts',{
  'react-native':{Platform:{OS:'android'}},'expo-file-system':{File:NativeFile},
  '@/services/api':{readSession:async()=>({sessionId:'test'}),api:{media:{upload:async form=>{submitted=form;return {id:'media_1'};}}}},
  '@/features/media/picker':{pickLibrary:async()=>[]},'expo-document-picker':{},'expo-file-system/legacy':{},'expo-sharing':{},
 });return {exports,get form(){return submitted;}};
}
test('native uploads use an actual File/Blob supported by Expo fetch, never a legacy URI descriptor',async()=>{
 const h=mediaHarness();await h.exports.uploadFile('file:///cache/photo.png','photo.png','image/png','avatar');
 assert.equal(h.form.get('kind'),'avatar');assert(h.form.get('file') instanceof Blob);assert.equal(h.form.get('file').name,'photo.png');assert.equal((await h.form.get('file').arrayBuffer()).byteLength,128);
});
test('missing, oversized and remote native files fail before sending an upload',async()=>{
 await assert.rejects(mediaHarness({exists:false}).exports.uploadFile('file:///gone.png','x.png','image/png','image'),/select it again/);
 await assert.rejects(mediaHarness({size:257*1024*1024}).exports.uploadFile('file:///big.png','x.png','image/png','image'),/256 MB/);
 await assert.rejects(mediaHarness().exports.uploadFile('https://untrusted.test/private','x.png','image/png','avatar'),/from this device/);
});
test('technical upload, validation and network errors become readable messages',()=>{
 const messages=compile('services/api-client.ts',{'@/constants/config':{AppConfig:{apiBaseUrl:'https://api.test/api'}},'./api':{readSession:async()=>null},'react-native':{Platform:{OS:'android'}}});
 assert.match(messages.getApiErrorMessage(new Error('Unsupported FormData part implementation')),/select it again/i);
 assert.match(messages.getApiErrorMessage(new Error('Network request failed')),/connection/);
 assert(!messages.getApiErrorMessage(new Error('Too small: expected string to have >=2 characters')).includes('expected string'));
});
test('concurrent draft saves retain both products and a completed save survives reload',async()=>{
 const states=[],refs=[],effects=[];let si=0,ri=0,ei=0;const values=new Map();
 const react={createContext:()=>({Provider:'provider'}),useState:initial=>{const i=si++;if(!(i in states))states[i]=typeof initial==='function'?initial():initial;return [states[i],value=>{states[i]=typeof value==='function'?value(states[i]):value;}];},useRef:initial=>{const i=ri++;return refs[i]??(refs[i]={current:initial});},useMemo:fn=>fn(),useContext:()=>null,useEffect:(fn,deps)=>{const i=ei++;if(!effects[i]||JSON.stringify(effects[i].deps)!==JSON.stringify(deps)){effects[i]?.cleanup?.();effects[i]={deps,cleanup:fn()};}}};
 const domain={text:value=>{if(typeof value!=='string')throw Error('Invalid text');return value;},uri:v=>v,money:v=>v,integer:v=>v};
 const module=compile('features/create/draft-store.tsx',{'react/jsx-runtime':{jsx:(_type,props)=>props},react,'@/hooks/use-auth':{useAuth:()=>({user:{id:'owner'}})},'@/config/preview':{FRONTEND_PREVIEW:false},'@/features/digital/files':{validateFile:()=>{}},'@/features/marketplace/domain':domain,'@react-native-async-storage/async-storage':{default:{getItem:async key=>values.get(key)||null,setItem:async(key,value)=>{await new Promise(resolve=>setTimeout(resolve,5));values.set(key,value);}}}});
 const render=()=>{si=ri=ei=0;return module.DraftProvider({children:null}).value;};
 render();await new Promise(resolve=>setImmediate(resolve));let context=render();assert.equal(context.loading,false);
 const blank=id=>({id,ownerId:'owner',name:'',shortDescription:'',description:'',basePrice:'',baseStock:'',categoryId:'',subcategory:'',images:[],variants:[],options:[],state:'draft',updatedAt:0});
 await Promise.all([context.save(blank('A')),context.save(blank('B'))]);
 assert.equal(JSON.parse(values.get('gleenc:create:owner')).length,2);
 context=render();assert.equal(context.drafts.length,2);
 await context.remove('A');assert.equal(JSON.parse(values.get('gleenc:create:owner'))[0].id,'B');
});
test('native API uses the Expo upload-capable fetch transport while web keeps browser fetch',()=>{
 const nativeFetch=async()=>new Response('{}');let options;
 const modules={'react-native':{Platform:{OS:'android'}},'expo/fetch':{fetch:nativeFetch},'expo-secure-store':{},'@/constants/config':{AppConfig:{sharedApiBaseUrl:'https://api.test/api/v2'}},'./gleenc-api':{createGleencApi:value=>{options=value;return {};}}};
 compile('services/api.ts',modules,{__DEV__:true,fetch,globalThis:{fetch}});assert.equal(options.fetchImpl,nativeFetch);assert.equal(options.allowLocalHttp,true);
 modules['react-native'].Platform.OS='web';compile('services/api.ts',modules,{__DEV__:false,fetch,globalThis:{fetch}});assert.equal(options.fetchImpl,fetch);assert.equal(options.allowLocalHttp,false);
});
