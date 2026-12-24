import test from 'node:test'
import assert from 'node:assert/strict'
import {appendFileSync,mkdtempSync,readdirSync,rmSync,writeFileSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {BudgetStop,rates,readLedger,requestBudget,templateTokens,worstCase} from '../scripts/request-budget.mjs'
import {cases,areas} from '../scripts/model-check-cases.mjs'

const url='https://api.cloudflare.com/client/v4/accounts/0/ai/v1/responses',model='@cf/openai/gpt-oss-120b'
const body=JSON.stringify({model,input:'x'.repeat(4000),max_output_tokens:3200})
const reply=(input,output)=>Response.json({output_text:'[]',usage:{input_tokens:input,total_tokens:input+output}})
function setup(t,options){
 const folder=mkdtempSync(join(tmpdir(),'taskify-budget-')),file=join(folder,'ledger.jsonl'),open=[]
 t.after(()=>{for(const b of open)b.close();rmSync(folder,{recursive:true})})
 let sent=0
 const make=(send=async()=>reply(1500,300))=>{const b=requestBudget({file,maxRequests:100,maxNeurons:8000,model,...options,send:async(...a)=>{sent++;return send(...a)}});open.push(b);return b}
 return {make,sent:()=>sent,file,folder,read:()=>readLedger(file)}
}
const call=b=>b.fetch(url,{body})
// Another process that shares the ledger. It reports each request it really sends.
const worker=(file,options)=>spawn(process.execPath,['--input-type=module','-e',`
import {requestBudget} from ${JSON.stringify(new URL('../scripts/request-budget.mjs',import.meta.url).href)}
const o=${JSON.stringify(options)}
try{
 const b=requestBudget({file:${JSON.stringify(file)},model:${JSON.stringify(model)},maxRequests:o.maxRequests,maxNeurons:1e9,send:async()=>{console.log('sent');if(o.hang)await new Promise(()=>setInterval(()=>{},1000));return Response.json({usage:{input_tokens:5,total_tokens:9}})}})
 for(let i=0;i<20;i++)await b.fetch(${JSON.stringify(url)},{body:${JSON.stringify(body)}})
}catch(e){console.log('stop '+e.message)}`],{stdio:['ignore','pipe','inherit']})
async function output(child){let text='';child.stdout.on('data',d=>text+=d);await once(child,'close');return text}

test('the hundredth request is the last one, also after a restart',async t=>{
 const s=setup(t,{maxNeurons:1e9})
 let budget=s.make()
 for(let i=0;i<60;i++)await call(budget)
 budget.close()
 budget=s.make()
 for(let i=0;i<40;i++)await call(budget)
 await assert.rejects(call(budget),BudgetStop)
 budget.close()
 await assert.rejects(call(s.make()),/Request limit/)
 assert.equal(s.sent(),100)
})

test('two instances cannot share one budget, in one process or in several',async t=>{
 const s=setup(t,{maxRequests:1}),first=s.make()
 assert.throws(()=>s.make(),/Another run already uses this budget/)
 await call(first)
 await assert.rejects(call(first),/Request limit/)
 first.close()
 assert.equal(s.sent(),1)
 const other=setup(t,{}),texts=await Promise.all(Array.from({length:5},()=>output(worker(other.file,{maxRequests:7}))))
 const sent=texts.join('').split('\n').filter(l=>l==='sent').length
 assert.equal(sent,7)
 assert.equal(other.read().length,7)
})

test('the ledger alone keeps the limit when a lock is removed by hand',async t=>{
 const s=setup(t,{maxRequests:1}),one=s.make()
 rmSync(s.file+'.lock')
 const two=s.make()
 const results=await Promise.allSettled([call(one),call(two)])
 assert.equal(s.sent(),1)
 assert.equal(s.read().length,1)
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1)
})

test('a killed process keeps its reservation, and the next run continues the same ledger',async t=>{
 const s=setup(t,{maxRequests:3}),child=worker(s.file,{maxRequests:3,hang:true})
 await once(child.stdout,'data')
 child.kill('SIGKILL')
 await once(child,'close')
 assert.deepEqual(s.read().map(r=>[r.settled,r.neurons]),[[false,worstCase(body)]])
 const next=s.make()
 await call(next);await call(next)
 await assert.rejects(call(next),/Request limit/)
 assert.equal(s.read().length,3)
 assert.equal(readdirSync(s.folder).filter(f=>f.endsWith('.stale')).length,1)
})

test('a damaged or foreign ledger never frees budget',async t=>{
 const s=setup(t,{maxRequests:3}),budget=s.make()
 await call(budget)
 appendFileSync(s.file,'{"type":"reserve","id":"cut')
 await call(budget)
 assert.equal(s.read().length,3)
 assert.ok(budget.used()>1500)
 await assert.rejects(call(budget),/Request limit/)
 const old=setup(t,{})
 writeFileSync(old.file,JSON.stringify({requests:[]}))
 assert.throws(()=>old.make(),/unknown format/)
})

test('the reservation is an upper bound for any text, template and full reply',()=>{
 for(const input of ['x'.repeat(5000),'żółć'.repeat(900),'{"[]",'.repeat(700),'漢字'.repeat(500)]){
  const text=JSON.stringify({model,input,instructions:'Answer.',max_output_tokens:3200})
  // One token per byte is the densest result a byte tokenizer can give.
  const densest=Buffer.byteLength(input)+Buffer.byteLength('Answer.')
  assert.ok(worstCase(text)>=(densest+templateTokens)*rates.input+3200*rates.output)
 }
})

test('a request is refused when its worst case would pass the neuron limit',async t=>{
 const s=setup(t,{maxNeurons:1000}),budget=s.make(async()=>reply(2400,3200)),worst=worstCase(body)
 assert.ok(worst>3200*rates.output&&worst<1000)
 while(true){try{await call(budget)}catch(error){assert.match(error.message,/Neuron limit/);break}}
 assert.ok(budget.used()<=1000&&budget.used()+worst>1000)
 assert.ok(s.sent()>=2&&s.sent()<5)
})

test('usage replaces the reservation, and a missing one keeps the worst case',async t=>{
 const s=setup(t,{}),ok=s.make()
 await call(ok)
 assert.ok(Math.abs(ok.used()-(1500*rates.input+300*rates.output))<1e-9)
 ok.close()
 const lost=s.make(async()=>{throw Error('timeout')})
 await assert.rejects(call(lost),/timeout/)
 assert.equal(s.read().at(-1).neurons,worstCase(body))
 lost.close()
 const silent=s.make(async()=>Response.json({output_text:'[]'}))
 await call(silent)
 assert.equal(s.read().at(-1).settled,false)
})

test('errors, other hosts, other models, parallel and unlimited requests are stopped',async t=>{
 const s=setup(t,{}),failing=s.make(async()=>new Response('{}',{status:429}))
 await call(failing);await call(failing)
 await assert.rejects(call(failing),/two provider errors/)
 assert.equal(s.sent(),2)
 failing.close()
 const budget=s.make(()=>new Promise(done=>setTimeout(()=>done(reply(10,10)),20)))
 await assert.rejects(budget.fetch('https://example.org/',{body}),/destination/)
 await assert.rejects(budget.fetch(url,{body:JSON.stringify({model:'other',max_output_tokens:1})}),/model/)
 await assert.rejects(budget.fetch(url,{body:JSON.stringify({model,input:'x'})}),/output limit/)
 const first=call(budget)
 await assert.rejects(call(budget),/one request at a time/)
 await first
})

test('the prepared check has forty separate conversations in both languages and every area',()=>{
 const list=cases(new Date('2031-03-05T09:00'))
 assert.equal(list.length,40)
 assert.equal(new Set(list.map(c=>c.id)).size,40)
 assert.ok(list.filter(c=>c.en).length>=15&&list.filter(c=>!c.en).length>=15)
 for(const area of areas)assert.ok(list.some(c=>c.area===area),area)
 assert.ok(list.flatMap(c=>c.steps).filter(s=>s.say).length<=60)
})
