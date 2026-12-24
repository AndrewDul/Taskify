import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {blank,dateKey,empty} from '../shared/planner.ts'

// A separate process can be stopped without notice, like a real server. Its
// provider is scripted: the prompt chooses the reply and an optional delay.
const program=`
const real=globalThis.fetch
globalThis.fetch=async(url,options)=>{
 if(!String(url).startsWith('https://api.cloudflare.com/'))throw Error('Unexpected request')
 const input=JSON.parse(JSON.parse(options.body).input)
 if(input.request.startsWith('slow'))await new Promise(done=>setTimeout(done,400))
 return Response.json({output_text:JSON.stringify(['Known: '+[input.notes,input.schedule,input.groups].flat(3).join(', ')+'.']),usage:{total_tokens:3,input_tokens:2}})
}
const {server}=await import(${JSON.stringify(new URL('../server/main.mjs',import.meta.url).href)})
server.listen(0,'127.0.0.1',()=>console.log(server.address().port))
`
async function start(folder){
 const env={...process.env,TASKIFY_TEST:'yes',TASKIFY_DATA:folder,CF_ACCOUNT:'0'.repeat(32),CF_TOKEN:'fake-only',CF_FREE_ONLY:'yes'}
 const child=spawn(process.execPath,['--no-warnings','--input-type=module','-e',program],{env,stdio:['ignore','pipe','pipe']})
 const [port]=await once(child.stdout,'data')
 return {child,origin:'http://127.0.0.1:'+String(port).trim(),async stop(){const closed=once(child,'exit');child.kill('SIGKILL');await closed}}
}
function client(){
 const state={cookie:'',session:'guest',rev:0}
 return {state,async call(server,route,body,expected=200,session=state.session){
  const r=await fetch(server.origin+'/api/'+route,{method:body?'POST':'GET',headers:{origin:server.origin,cookie:state.cookie,'Content-Type':'application/json','X-Taskify-Session':session},body:body&&JSON.stringify(body)})
  const value=await r.json()
  assert.equal(r.status,expected,route+' '+JSON.stringify(value).slice(0,200))
  state.cookie=r.headers.get('set-cookie')?.split(';')[0]??state.cookie
  if(value.session)state.session=value.session
  if(Number.isInteger(value.rev))state.rev=value.rev
  return value
 }}
}
const plan=(title,note)=>({...empty(),items:[{...blank('Task',dateKey()),title}],memory:[note]})

test('accounts, revisions, late replies and an abrupt restart keep each plan intact',async t=>{
 const folder=mkdtempSync(join(tmpdir(),'taskify-consistency-'))
 let server=await start(folder)
 t.after(async()=>{await server.stop().catch(()=>{});rmSync(folder,{recursive:true,force:true,maxRetries:5,retryDelay:100})})
 const a=client(),b=client(),login={email:'first@example.invalid',password:randomUUID()}
 await a.call(server,'register',login)
 await b.call(server,'register',{email:'second@example.invalid',password:randomUUID()})
 await a.call(server,'state',{plan:plan('Alpha survey','Projekt Alfa ma termin w maju'),rev:0})
 await b.call(server,'state',{plan:plan('Beta survey','Projekt Beta ma termin w czerwcu'),rev:0})
 // The provider only sees the plan of the account that asked.
 for(const [user,own,other] of [[a,'Alpha','Beta'],[b,'Beta','Alpha']]){
  const reply=await user.call(server,'chat',{prompt:'What about the '+own+' survey?',consent:true,rev:user.state.rev,plan:plan('Forged','Forged'),history:[]})
  assert.match(reply.text,new RegExp(own))
  assert.doesNotMatch(reply.text,new RegExp(other+'|Forged'))
 }
 // A tab bound to one account cannot act with the cookie of the other.
 const mixed=await a.call(server,'chat',{prompt:'hello',consent:true,rev:1},409,b.state.session)
 assert.equal(mixed.code,'SESSION_CHANGED')
 await a.call(server,'state',{plan:plan('Mixed',''),rev:1},409,b.state.session)
 // The same save twice is stored once and confirmed twice. No copy is written.
 const update={plan:plan('Alpha final','Projekt Alfa ma termin w maju'),rev:1}
 const results=await Promise.all([1,2].map(()=>fetch(server.origin+'/api/state',{method:'POST',headers:{origin:server.origin,cookie:a.state.cookie,'Content-Type':'application/json','X-Taskify-Session':a.state.session},body:JSON.stringify(update)}).then(r=>r.status)))
 assert.deepEqual(results.sort(),[200,200])
 assert.equal((await a.call(server,'me')).rev,2)
 // A reply prepared for an older plan or a closed session is refused.
 const late=a.call(server,'chat',{prompt:'slow question',consent:true,rev:2},409)
 await new Promise(done=>setTimeout(done,120))
 const next=client();next.state.cookie=a.state.cookie;next.state.session=a.state.session
 await next.call(server,'state',{plan:plan('Alpha newer','Projekt Alfa ma termin w maju'),rev:2})
 assert.equal((await late).code,'STALE_PLAN')
 const closed=b.call(server,'chat',{prompt:'slow question',consent:true,rev:1},409)
 await new Promise(done=>setTimeout(done,120))
 const leaving=client();leaving.state.cookie=b.state.cookie;leaving.state.session=b.state.session
 await leaving.call(server,'logout',{})
 assert.equal((await closed).code,'SESSION_CHANGED')
 // Stop the process without a clean shutdown. The saved plan and session survive.
 await server.stop()
 server=await start(folder)
 const restored=await a.call(server,'me')
 assert.equal(restored.rev,3)
 assert.deepEqual(restored.plan.items.map(i=>i.title),['Alpha newer'])
 await a.call(server,'login',{...login,password:'wrong password 123'},401)
 const raw=readFileSync(join(folder,'planner.db')).toString('latin1')
 assert.ok(!raw.includes('Alpha newer')&&!raw.includes('Projekt Alfa'),'Plans stay encrypted on disk')
})
