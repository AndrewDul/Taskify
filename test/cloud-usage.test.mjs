import test from 'node:test'
import assert from 'node:assert/strict'
import {appendFileSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,rmSync,utimesSync,writeFileSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {BudgetStop,allowance,append,openUsage,readRegister,rolling,spare,traceOf,usageAt} from '../scripts/cloud-usage.mjs'
import {guardCloud,readLedger,requestBudget,worstCase} from '../scripts/request-budget.mjs'
import {importUsage,totals} from '../scripts/import-usage.mjs'
import {roomFor} from '../scripts/compare-formats.mjs'
import {clean} from '../scripts/provider-errors.mjs'

const model='@cf/openai/gpt-oss-120b',url='https://api.cloudflare.com/client/v4/accounts/0/ai/v1/responses',body=JSON.stringify({model,input:'x',max_output_tokens:3200}),worst=worstCase(body),hour=36e5
const paid=(input,output,headers)=>Response.json({output_text:'[]',usage:{input_tokens:input,total_tokens:input+output}},{headers})
function setup(t,{open=true}={}){
 const folder=mkdtempSync(join(tmpdir(),'taskify-usage-')),file=join(folder,'usage.jsonl'),budgets=[],state={now:Date.parse('2031-02-03T20:00Z'),sent:0}
 t.after(()=>{for(const b of budgets)b.close();rmSync(folder,{recursive:true,maxRetries:5,retryDelay:100})})
 if(open)append(file,{type:'open',at:'2031-01-01T00:00:00Z'})
 const clock=()=>state.now
 return {folder,file,state,use:(at,neurons,id=at+neurons)=>append(file,{type:'import',id,at,source:'old',neurons}),now:()=>usageAt(readRegister(file),state.now),
  make(source,send=async()=>paid(100,20)){const b=requestBudget({file:join(folder,source+'.jsonl'),model,maxRequests:1e4,maxNeurons:1e9,clock,register:openUsage({source,file,clock}),send:async(...a)=>{state.sent++;return send(...a)}});budgets.push(b);return b}}
}
const one=b=>b.fetch(url,{body})

test('after midnight UTC the last 24 hours still count, and the stricter window decides',t=>{
 const s=setup(t);s.use('2031-02-03T06:45:00Z',7840);s.use('2031-02-03T20:20:00Z',7246)
 const at=time=>{s.state.now=Date.parse(time);const u=s.now();return [Math.round(u.day),Math.round(u.last24),Math.round(u.left)]}
 assert.deepEqual(at('2031-02-03T23:59:00Z'),[15086,15086,0])
 // The day is new and its counter is empty. The register still says no.
 assert.deepEqual(at('2031-02-04T00:01:00Z'),[0,15086,0]);assert.equal(s.now().decides,'the last 24 hours')
 assert.deepEqual(at('2031-02-04T07:20:00Z'),[0,7246,1754]);assert.deepEqual(at('2031-02-04T20:45:00Z'),[0,7246,1754])
 assert.deepEqual(at('2031-02-04T20:51:00Z'),[0,0,9000]);assert.equal(rolling,24.5*hour);assert.deepEqual([allowance,spare],[10000,1000])
 // The day in UTC can be the stricter one only through a time that is not known.
 append(s.file,{type:'import',id:'odd',at:'not a time',source:'old',neurons:500});assert.deepEqual(at('2031-03-01T00:00:00Z'),[500,500,8500])
 s.use('2031-03-05T00:00:00Z',100);assert.equal(at('2031-03-01T00:00:00Z')[0],600,'a time ahead counts as well')
})
test('a request is refused before it leaves when the spare part would be touched',async t=>{
 const s=setup(t);s.use('2031-02-02T21:00:00Z',9000-worst-1)
 const b=s.make('one');await one(b);assert.equal(s.state.sent,1);const u=s.now();assert.ok(u.used<=9000)
 s.use('2031-02-02T22:00:00Z',worst)
 await assert.rejects(one(b),e=>e instanceof BudgetStop&&/Free allowance: \d+ of 10000 neurons used in the last 24 hours, 1000 are kept back/.test(e.message));assert.equal(s.state.sent,1)
 assert.equal(readLedger(join(s.folder,'one.jsonl')).length,1,'a refused request leaves no trace in the ledger of the suite')
 assert.throws(()=>roomFor(3000,s.now()),/may not be enough/);assert.doesNotThrow(()=>roomFor(3000,usageAt([],Date.now())));assert.doesNotThrow(()=>roomFor(9000,usageAt([],Date.now())))
})
test('a run over midnight does not get a second allowance',async t=>{
 const s=setup(t);s.state.now=Date.parse('2031-02-03T23:58:00Z');const b=s.make('night',async()=>paid(90000,2000))
 for(let i=0;i<2;i++)await one(b)
 const before=Math.round(s.now().used);assert.ok(before>5000)
 s.state.now=Date.parse('2031-02-04T00:02:00Z');await one(b);await assert.rejects(one(b),/Free allowance/);assert.equal(s.state.sent,3)
 s.state.now=Date.parse('2031-02-05T00:40:00Z');await one(b);assert.equal(s.state.sent,4)
})
test('starting again resets nothing, and a missing register stops everything',async t=>{
 const s=setup(t);let b=s.make('suite',async()=>paid(60000,1000));await one(b);b.close();const used=s.now().used
 for(let i=0;i<3;i++){b=s.make('suite');b.close();assert.equal(s.now().used,used)}
 // Another suite, with a ledger of its own, sees the same use.
 b=s.make('another',async()=>paid(60000,1000));assert.equal(openUsage({source:'x',file:s.file,clock:()=>s.state.now}).now().used,used);await one(b);assert.ok(s.now().used>used)
 rmSync(s.file);await assert.rejects(one(b),/register of Cloudflare is missing/);assert.throws(()=>s.make('third'),/is missing/)
 const none=setup(t,{open:false});assert.throws(()=>none.make('first'),/import-usage/)
})
// Each process has its own suite and ledger. Only the register is common.
const worker=(folder,n,mode='')=>spawn(process.execPath,['--input-type=module','-e',`
import {requestBudget} from ${JSON.stringify(new URL('../scripts/request-budget.mjs',import.meta.url).href)}
import {openUsage} from ${JSON.stringify(new URL('../scripts/cloud-usage.mjs',import.meta.url).href)}
const b=requestBudget({file:${JSON.stringify(join(folder,'p'+n+'.jsonl'))},model:${JSON.stringify(model)},maxRequests:1e4,maxNeurons:1e9,register:openUsage({source:'p${n}',file:${JSON.stringify(join(folder,'usage.jsonl'))}}),send:async()=>{console.log('sent');if('${mode}'==='hang')await new Promise(()=>setInterval(()=>{},1000));await new Promise(r=>setTimeout(r,5));return Response.json({})}})
try{for(;;){await b.fetch(${JSON.stringify(url)},{body:${JSON.stringify(body)}}).catch(e=>{throw e});if(b.stopped())break}}catch(e){console.log('stop '+e.message)}`],{stdio:['ignore','pipe','inherit']})
test('checks side by side never pass the common limit together',async t=>{
 const s=setup(t),now=Date.now();append(s.file,{type:'import',id:'old',at:new Date(now-hour).toISOString(),source:'old',neurons:9000-3.5*worst})
 // Answers without usage keep their full price, so exactly three requests fit.
 const texts=await Promise.all(Array.from({length:6},async(_,n)=>{const c=worker(s.folder,n);let text='';c.stdout.on('data',d=>text+=d);await once(c,'close');return text}))
 assert.equal(texts.join('').split('\n').filter(l=>l==='sent').length,3,texts.join('|'));const u=usageAt(readRegister(s.file),Date.now());assert.ok(u.used<=9000&&u.used>9000-worst);assert.ok(!readdirSync(s.folder).some(f=>f.endsWith('.busy')))
})
test('a crash keeps the full price, and a lock left behind does not block for ever',async t=>{
 const s=setup(t),child=worker(s.folder,1,'hang');await once(child.stdout,'data');child.kill('SIGKILL');await once(child,'close')
 assert.equal(readRegister(s.file).reduce((n,r)=>n+r.neurons,0),worst)
 // Killed inside the short lock, and in the middle of a line.
 writeFileSync(s.file+'.busy',String(child.pid));appendFileSync(s.file,'{"type":"reserve","id":"cut')
 s.state.now=Date.now();const b=s.make('after');await one(b);const rows=readRegister(s.file);assert.equal(rows.length,3);assert.equal(rows.find(r=>r.id==='damaged').neurons,1500);assert.ok(s.now().used>=worst+1500)
 const lost=s.make('lost',async()=>{throw Error('timeout')});await assert.rejects(one(lost));assert.equal(readRegister(s.file).at(-1).failed,true);assert.equal(readRegister(s.file).at(-1).neurons,worst)
 appendFileSync(s.file,'{"type":"reset"}\n');await assert.rejects(one(b),/unknown format/)
})
test('older checks are brought in once, without their copies',t=>{
 const root=mkdtempSync(join(tmpdir(),'taskify-import-')),art=join(root,'artifacts'),file=join(root,'usage.jsonl');t.after(()=>rmSync(root,{recursive:true}))
 mkdirSync(join(art,'live-dialogues'),{recursive:true});mkdirSync(join(art,'a/live'),{recursive:true});mkdirSync(join(art,'copy/live'),{recursive:true})
 const put=(name,text,at='2031-02-03T06:45:00Z')=>{writeFileSync(join(art,name),text);utimesSync(join(art,name),new Date(at),new Date(at))}
 put('live-dialogues/abc.json',JSON.stringify({requests:[{input:700,output:500},{input:300,output:100}],rows:{}}));put('live-dialogues/summary.json',JSON.stringify({requests:2,input:1000,output:600}));put('live.log','10 0 8/10 cumulative neurons ~ 591\n{"requests":2,"estimatedNeurons":73,"input":1000,"output":600}\n')
 put('cloud-ui.log','0 PASS {"text":"input: 5"}\n{\n  passed: 11,\n  calls: 15,\n  input: 13182,\n  output: 1476,\n  estimatedNeurons: 521\n}\n');put('cloud-ui2.log','nothing here')
 const ledger='{"type":"reserve","id":"r1","at":"2031-02-03T20:18:00Z","neurons":750}\n{"type":"settle","id":"r1","input":100,"output":10,"neurons":4}\n{"type":"reserve","id":"r2","at":"2031-02-04T02:59:00Z","neurons":750}\n{"type":"fail","id":"r2","status":429}\n';put('a/live/ledger.jsonl',ledger);put('copy/live/ledger.jsonl',ledger)
 const first=importUsage({root,file}),notes=Object.fromEntries(first.map(f=>[f.path.replace('artifacts/',''),f.note]))
 assert.deepEqual(notes,{'live-dialogues/abc.json':'added','live-dialogues/summary.json':'the same run as artifacts/live-dialogues/abc.json','live.log':'the same run as artifacts/live-dialogues/abc.json','cloud-ui.log':'added','cloud-ui2.log':'no usage in it','a/live/ledger.jsonl':'added','copy/live/ledger.jsonl':'already in the register'})
 const rows=readRegister(file),sum=Math.round(rows.reduce((n,r)=>n+r.neurons,0));assert.equal(rows.length,4);assert.equal(sum,Math.round(1000*.031818+600*.068182+13182*.031818+1476*.068182+4+750))
 for(let i=0;i<2;i++)assert.ok(importUsage({root,file}).every(f=>f.note!=='added'));assert.equal(readRegister(file).length,4)
 // A file that grew later is not read again. Its new requests are registered as they are sent.
 put('live-dialogues/abc.json',JSON.stringify({requests:[{input:700,output:500},{input:300,output:100},{input:9,output:9}]}));importUsage({root,file});assert.equal(readRegister(file).length,4)
 assert.equal(totals('no numbers'),undefined)
})
test('the identifiers for the provider are kept in the local files only',async t=>{
 const s=setup(t),headers={'cf-ray':'a5c68f8d0cd873a4-LHR','cf-ai-req-id':'082e3ea5-47ae-42e9-a85b-9eb87b435222'}
 const b=s.make('trace',async()=>paid(100,20,headers));await one(b);const bad=s.make('trace2',async()=>new Response('{"errors":[{"code":4006,"message":"used up (082e3ea5-47ae-42e9-a85b-9eb87b435222)"}]}',{status:429,headers}));await one(bad)
 const ids={ray:headers['cf-ray'],request:headers['cf-ai-req-id']};assert.deepEqual(readLedger(join(s.folder,'trace.jsonl'))[0].ids,ids);assert.deepEqual(readLedger(join(s.folder,'trace2.jsonl'))[0].ids,ids);assert.deepEqual(readRegister(s.file).map(r=>r.ids),[ids,ids])
 assert.equal(readLedger(join(s.folder,'trace2.jsonl'))[0].failure.code,4006);assert.doesNotMatch(clean('used up (082e3ea5-47ae-42e9-a85b-9eb87b435222)'),/082e3ea5/)
 assert.equal(traceOf(new Headers()),undefined);assert.equal(traceOf(new Headers({'cf-ray':'<x> y'})),undefined)
 assert.match(readFileSync('.gitignore','utf8'),/^\/artifacts/m);for(const f of ['compare-formats','model-check'])assert.doesNotMatch(readFileSync('scripts/'+f+'.mjs','utf8'),/\.ids|cf-ray/)
})
test('every script that can use the real account goes through the register',async t=>{
 for(const f of readdirSync('scripts').filter(f=>f.endsWith('.mjs'))){
  const text=readFileSync('scripts/'+f,'utf8');if(!/getCloudConfig\(/.test(text))continue
  assert.match(text,/guardCloud\(|register(?:=live\?|:)openUsage\(/,f)
 }
 assert.match(readFileSync('scripts/model-check.mjs','utf8'),/openRun\(/)
 // Several requests at once wait for each other, and only one address is open.
 const s=setup(t),before={...process.env},network=globalThis.fetch;let open=0,most=0
 Object.assign(process.env,{CF_TOKEN:'fake-only',TASKIFY_USAGE_FILE:s.file});globalThis.fetch=async u=>{if(String(u).includes('127.0.0.1'))return new Response('local');open++;most=Math.max(most,open);await new Promise(r=>setTimeout(r,5));open--;return paid(10,5)}
 const g=guardCloud('small',{model});try{
  await Promise.all(Array.from({length:4},()=>fetch(url,{body})));assert.equal(most,1);assert.equal(readRegister(s.file).length,4)
  assert.equal(await (await fetch('http://127.0.0.1:1/x')).text(),'local');await assert.rejects(fetch('https://example.org/',{body}),/Blocked destination/)
 }finally{g.close();globalThis.fetch=network;for(const k of ['CF_TOKEN','TASKIFY_USAGE_FILE'])if(before[k]===undefined)delete process.env[k];else process.env[k]=before[k]}
})
