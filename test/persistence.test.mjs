import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {mkdtempSync,rmSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {DatabaseSync} from 'node:sqlite'
import {blank,empty,planSchema,shift,dateKey} from '../shared/planner.ts'
import {approve} from '../shared/tasky.ts'
import {observeChanges} from '../shared/memory.ts'
import {verify} from '../shared/outcome.ts'
import {readGuest,saveGuest,PlanConflict} from '../src/guest.ts'
import * as hard from '../scripts/integrity-cases.mjs'
import * as fresh from '../scripts/integrity-cases-fresh.mjs'
import * as scope from '../scripts/scope-cases.mjs'
import {play} from '../scripts/run-chat-scenarios.mjs'

// The approved drafts of the correct conversations and every kind of change go
// through the real local API and SQLite, or the storage of a guest. Data is made
// up, the server runs in its own process and folder, and it is stopped abruptly.
const program=`const {server}=await import(${JSON.stringify(new URL('../server/main.mjs',import.meta.url).href)});server.listen(0,'127.0.0.1',()=>console.log(server.address().port))`
async function start(folder){
 const env={...process.env,TASKIFY_TEST:'yes',TASKIFY_DATA:folder,CF_FREE_ONLY:'no'};delete env.CF_TOKEN;delete env.CF_ACCOUNT
 const child=spawn(process.execPath,['--no-warnings','--input-type=module','-e',program],{env,stdio:['ignore','pipe','pipe']}),[port]=await once(child.stdout,'data')
 return {origin:'http://127.0.0.1:'+String(port).trim(),async stop(){const closed=once(child,'exit');child.kill('SIGKILL');await closed}}
}
function client(server){
 let cookie='',session='guest'
 return async(route,body,expected=200)=>{
  const r=await fetch(server().origin+'/api/'+route,{method:body?'POST':'GET',headers:{origin:server().origin,cookie,'Content-Type':'application/json','X-Taskify-Session':session},body:body&&JSON.stringify(body)}),value=await r.json()
  assert.equal(r.status,expected,route+' '+JSON.stringify(value).slice(0,160))
  cookie=r.headers.get('set-cookie')?.split(';')[0]??cookie
  if(value.session)session=value.session
  return value
 }
}
async function approved(){
 const rows=hard.sideEffects().map(([name,p,change])=>[name,p,change])
 for(const set of [hard,fresh,scope])for(const c of set.cases().filter(c=>c.good&&c.turns.at(-1).save)){
  const s=await play({...c,turns:c.turns.slice(0,-1)},set.clockAt)
  rows.push([c.id,c.plan,s.draft])
 }
 return rows
}
const next=(p,change)=>planSchema.parse(observeChanges(p,approve(p,change)))
test('every approved draft is proven from SQLite, also after an abrupt restart and a new sign-in',async t=>{
 const folder=mkdtempSync(join(tmpdir(),'taskify-persist-'))
 let server=await start(folder)
 t.after(async()=>{await server.stop().catch(()=>{});rmSync(folder,{recursive:true,force:true,maxRetries:5,retryDelay:100})})
 const call=client(()=>server),login={email:'persist@example.invalid',password:randomUUID()}
 await call('register',login)
 const rows=await approved(),kept=[]
 assert.ok(rows.length>=50,String(rows.length))
 let rev=0
 for(const [name,start,change] of rows){
  const before=planSchema.parse(JSON.parse(JSON.stringify(start)))
  // The simulated clock of a conversation lies ahead, so its entries are future ones here.
  rev=(await call('state',{plan:before,rev})).rev
  const sent=await call('state',{plan:next(before,change),rev})
  assert.equal(sent.stored,true,name)
  // The same request again, as after a lost answer.
  assert.equal((await call('state',{plan:next(before,change),rev})).rev,sent.rev,name)
  rev=sent.rev
  const {plan:after}=await call('snapshot',{rev:0})
  const r=verify(before,change,after)
  assert.equal(r.state,'verified',name+' '+JSON.stringify([r.missing.map(m=>m.label),r.unexpected]))
  kept.push([name,before,change])
 }
 const [name,before,change]=kept.at(-1)
 await server.stop();server=await start(folder)
 assert.equal((await call('me')).rev,rev)
 const again=client(()=>server);await again('login',login)
 assert.equal(verify(before,change,(await again('me')).plan).state,'verified',name)
 // Two devices: the second save on an old revision is refused and nothing is mixed.
 const mine={...empty(),items:[{...blank('Task',shift(dateKey(),1)),title:'Pierwszy'}]},other={...empty(),items:[{...blank('Task',shift(dateKey(),1)),title:'Drugi'}]}
 const both=await Promise.all([call('state',{plan:mine,rev}).catch(e=>e),again('state',{plan:other,rev}).catch(e=>e)])
 assert.equal(both.filter(x=>x.stored===true).length,1)
 const stored=(await again('snapshot',{rev:0})).plan
 assert.equal(stored.items.length,1)
 await again('state',{plan:{...stored,items:[]},rev},409)
 await server.stop()
 const db=new DatabaseSync(join(folder,'planner.db'),{readOnly:true})
 assert.deepEqual(db.prepare('SELECT count(*) n,max(rev) rev FROM users').all().map(r=>({...r})),[{n:1,rev:rev+1}])
 db.close();server=await start(folder)
})
test('guest storage gives back the same proof and refuses a second tab',async()=>{
 const memory=new Map(),store={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,String(v))},lock=async write=>write()
 for(const [name,start,change] of await approved()){
  memory.set('guest',JSON.stringify(start));memory.set('started','yes')
  const base=readGuest(store)
  await saveGuest(store,base,next(base.plan,change),lock)
  assert.equal(verify(base.plan,change,readGuest(store).plan).state,'verified',name)
  await assert.rejects(saveGuest(store,base,base.plan,lock),PlanConflict,name)
  assert.equal(verify(base.plan,change,readGuest(store).plan).state,'verified',name)
 }
 // A browser that drops the write is noticed.
 const base=readGuest(store),silent={getItem:store.getItem,setItem(){}}
 await assert.rejects(saveGuest(silent,base,empty(),lock))
})
