import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import net from 'node:net'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {brain} from '../server/brain.mjs'
import {BudgetStop,rates,readLedger,readUsage,requestBudget,sharedPart,templateTokens,worstCase} from '../scripts/request-budget.mjs'
import {blocked,goOffline} from '../scripts/offline.mjs'
import {cases,criteria,messagesOf} from '../scripts/format-cases.mjs'
import {scripted,scriptFor} from '../scripts/compare-formats.mjs'

const model='@cf/openai/gpt-oss-120b',base='https://api.cloudflare.com/client/v4/accounts/0/ai/v1/',now=new Date('2031-02-03T10:00'),config={account:'0'.repeat(32),token:'fake-only',free:true}
const network=globalThis.fetch
const messages=messagesOf(cases(now)),five=messages.find(m=>/^20/.test(m.id))
function setup(t,options){
 const folder=mkdtempSync(join(tmpdir(),'taskify-budget-')),file=join(folder,'ledger.jsonl'),open=[]
 t.after(()=>{globalThis.fetch=network;for(const b of open)b.close();rmSync(folder,{recursive:true})})
 let sent=0
 const make=send=>{const b=requestBudget({file,maxRequests:100,maxNeurons:8000,model,...options,send:async(...a)=>{sent++;return send(...a)}});open.push(b);return b}
 return {make,sent:()=>sent,rows:()=>readLedger(file)}
}
const ask=(m,format)=>brain(config,m.plan,{prompt:m.say,pl:!m.en,selected:'2031-02-03'},now,[],{format,strict:true})
const usage=(input,output)=>({usage:{prompt_tokens:input,completion_tokens:output,total_tokens:input+output}})

test('both endpoints pass, everything else is blocked before it is sent',async t=>{
 const s=setup(t,{}),b=s.make(async()=>Response.json(usage(10,5))),chat=JSON.stringify({model,messages:[],max_tokens:100})
 await b.fetch(base+'chat/completions',{body:chat});await b.fetch(base+'responses',{body:JSON.stringify({model,input:'',max_output_tokens:100})})
 for(const url of ['https://api.cloudflare.com/client/v4/accounts/0/ai/run/@cf/openai/gpt-oss-120b',base+'embeddings',base+'chat/completions?x=1','http://api.cloudflare.com/client/v4/accounts/0/ai/v1/responses','https://api.openai.com/v1/chat/completions','https://api.cloudflare.com.example.org/client/v4/accounts/0/ai/v1/responses'])await assert.rejects(b.fetch(url,{body:chat}),BudgetStop,url)
 for(const body of [{model,messages:[]},{model,max_tokens:0},{model,max_tokens:'9'},{model,max_tokens:5,n:3},{model:'@cf/google/gemma',max_tokens:5}])await assert.rejects(b.fetch(base+'chat/completions',{body:JSON.stringify(body)}),BudgetStop)
 assert.equal(s.sent(),2)
})
test('the reservation covers the tool list, and usage is read in both shapes',()=>{
 const body=JSON.stringify({model,messages:[{role:'user',content:'żółć'}],tools:[{type:'function',function:{name:'a',description:'x'.repeat(9000)}}],max_tokens:3200})
 assert.equal(worstCase(body),(Buffer.byteLength(body)+templateTokens)*rates.input+3200*rates.output)
 assert.ok(worstCase(JSON.stringify({model,max_tokens:10,max_completion_tokens:4000}))>4000*rates.output)
 assert.deepEqual(readUsage(usage(100,20)),{input:100,output:20});assert.deepEqual(readUsage({result:{usage:{input_tokens:7,total_tokens:9}}}),{input:7,output:2})
 // Hidden reasoning in the total is paid for as well.
 assert.deepEqual(readUsage({usage:{prompt_tokens:100,completion_tokens:20,total_tokens:180}}),{input:100,output:80})
 for(const bad of [{},{usage:{}},{usage:{prompt_tokens:0,total_tokens:5}},{usage:{prompt_tokens:9}},{usage:{prompt_tokens:'9',total_tokens:'x'}}])assert.equal(readUsage(bad),undefined)
})
test('each step of a message with many calls counts, and the limit stops it with nothing drafted',async t=>{
 for(const [format,kind] of [['tools','tools'],['list','list']]){
  const script=scriptFor(five,kind,true),s=setup(t,{maxRequests:20});let n=0
  globalThis.fetch=s.make(async url=>scripted(script[Math.min(n++,script.length-1)],String(url))).fetch
  const r=await ask(five,format)
  assert.ok(r.reply.change);assert.equal(s.rows().length,s.sent());assert.equal(s.sent(),format==='tools'?6:1);assert.ok(s.rows().every(x=>x.settled))
 }
 const script=scriptFor(five,'tools',true),s=setup(t,{maxRequests:3});let n=0
 globalThis.fetch=s.make(async url=>scripted(script[Math.min(n++,script.length-1)],String(url))).fetch
 await assert.rejects(ask(five,'tools'),/Request limit/);assert.equal(s.sent(),3)
 // Retries of refused answers pass the same guard.
 for(const [format,bad] of [['tools',[['remove_entry',{everything:true}]]],['list','["",["remove"']]){
  const r=setup(t,{maxRequests:60});globalThis.fetch=r.make(async url=>scripted(bad,String(url))).fetch
  assert.equal((await ask(five,format)).reply.change,undefined);assert.equal(r.rows().length,r.sent());assert.ok(r.sent()<=(format==='tools'?14:3),String(r.sent()))
 }
 const failing=setup(t,{});globalThis.fetch=failing.make(async()=>new Response('{}',{status:500})).fetch
 for(let i=0;i<4;i++)await assert.rejects(ask(five,'tools'))
 assert.equal(failing.sent(),2,'two provider errors end the run')
})
test('one day cannot use the allowance of the next one',async t=>{
 let time=Date.parse('2031-02-03T22:00Z')
 const s=setup(t,{maxRequests:7,maxNeurons:1e6,daily:{requests:3,neurons:1e5},clock:()=>time}),b=s.make(async()=>Response.json(usage(10,5))),one=()=>b.fetch(base+'chat/completions',{body:JSON.stringify({model,messages:[],max_tokens:50})})
 for(let i=0;i<3;i++)await one()
 await assert.rejects(one(),/Daily request limit/)
 time+=3*36e5
 for(let i=0;i<3;i++)await one()
 time+=24*36e5;await one()
 await assert.rejects(one(),/Request limit/);assert.equal(s.sent(),7)
 const small=setup(t,{maxNeurons:1e6,daily:{requests:99,neurons:120},clock:()=>time}),tight=small.make(async()=>Response.json(usage(1500,300)))
 await tight.fetch(base+'chat/completions',{body:JSON.stringify({model,messages:[],max_tokens:300})})
 await assert.rejects(tight.fetch(base+'chat/completions',{body:JSON.stringify({model,messages:[],max_tokens:300})}),/Daily neuron limit/)
 assert.ok(criteria.limits.daily.neurons<10000,'below the free allowance')
})
test('a rehearsal cannot open a connection to another computer',async()=>{
 const back=goOffline(),before=blocked.length
 try{
  await assert.rejects(fetch('https://example.invalid/'))
  await assert.rejects(new Promise((done,fail)=>net.connect({host:'192.0.2.1',port:443}).once('error',fail).once('connect',done)),/blocked/)
  assert.ok(blocked.length>=before+2)
  const server=net.createServer(s=>s.end()).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r))
  await new Promise((done,fail)=>net.connect(server.address().port,'127.0.0.1').once('connect',done).once('error',fail));server.close()
 }finally{back()}
})
test('the first check has six messages, thirty requests and 3,000 neurons of its own, once',async t=>{
 const gate=criteria.gate;assert.deepEqual(criteria.gate,{name:'gate-2',messages:6,requests:30,neurons:3000})
 const chat=JSON.stringify({model,messages:[{role:'system',content:'g'},{role:'user',content:'x'}],max_tokens:3200}),one=b=>b.fetch(base+'chat/completions',{body:chat}),cheap=async()=>Response.json(usage(100,10))
 // Requests, also with the older use of the same ledger outside this part.
 const s=setup(t,{...criteria.limits,part:gate});let b=s.make(cheap);b.message('one')
 for(let i=0;i<18;i++)await one(b)
 b.close();b=s.make(cheap)
 for(let i=0;i<12;i++)await one(b)
 await assert.rejects(one(b),/Request limit of this part/);assert.equal(s.sent(),30)
 for(let i=0;i<5;i++)b.message('m'+i)
 assert.throws(()=>b.message('seventh'),/Message limit of this part/);assert.deepEqual([b.usedPart().messages,b.usedPart().requests],[6,30])
 b.close();const later=s.make(cheap);assert.throws(()=>later.message('again'),/Message limit/);await assert.rejects(one(later),/of this part/)
 // Neurons. Never more than 3,000, whatever a request costs, and a missing usage counts in full.
 for(const send of [async()=>Response.json(usage(3900,400)),async()=>Response.json({choices:[]}),async()=>Response.json(usage(6000,3200))]){
  const n=setup(t,{...criteria.limits,part:gate}),x=n.make(send);let error
  while(!error)await one(x).catch(e=>{error=e})
  assert.match(error.message,/of this part|two provider errors/);assert.ok(x.usedPart().neurons<=3000,String(x.usedPart().neurons))
 }
 // The limits above it still hold.
 const day=setup(t,{maxRequests:320,maxNeurons:20000,daily:{requests:2,neurons:9000},part:gate}),d=day.make(cheap);await one(d);await one(d);await assert.rejects(one(d),/Daily request limit/)
 const all=setup(t,{maxRequests:1,maxNeurons:20000,part:gate}),e=all.make(cheap);await one(e);await assert.rejects(one(e),/Request limit reached/)
})
test('a halt stops the next request, and a blocked ledger stays closed after a restart',async t=>{
 const s=setup(t,{part:criteria.gate}),send=async()=>Response.json(usage(10,5)),one=b=>b.fetch(base+'chat/completions',{body:JSON.stringify({model,messages:[],max_tokens:50})})
 let b=s.make(send);await one(b);b.halt('broken answers');await assert.rejects(one(b),/Stopped: broken answers/);assert.ok(b.stopped());b.close()
 b=s.make(send);await one(b);b.halt('an unasked change',true);b.close()
 b=s.make(send);assert.ok(b.stopped());await assert.rejects(one(b),/Stopped: an unasked change/);assert.equal(s.sent(),2)
})
test('a measured request makes the next reservation smaller, but never too small',()=>{
 const make=(tail,guide='g'.repeat(5000))=>({model,messages:[{role:'system',content:guide},{role:'user',content:tail}],tools:[{type:'function',function:{name:'a',description:'x'.repeat(9000)}}],max_tokens:3200}),first=make('hello'),measured=new Map([[sharedPart(first),3500]]),cost=(data,m)=>worstCase(JSON.stringify(data),m)
 const next=make('żółć'.repeat(300)),bound=(cost(next,measured)-3200*rates.output)/rates.input
 assert.ok(cost(next,measured)<cost(next));assert.ok(bound>=3500+Buffer.byteLength('żółć'.repeat(300))+templateTokens)
 assert.equal(cost(make('hello','another guide'),measured),cost(make('hello','another guide')),'another guide is not known yet')
 assert.ok(cost(first,new Map([[sharedPart(first),1e6]]))<=cost(first))
})
