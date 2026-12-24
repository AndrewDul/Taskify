import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {DatabaseSync} from 'node:sqlite'
import {blank,dateKey,empty,nextAlerts,shift} from '../shared/planner.ts'

const folder=mkdtempSync(join(tmpdir(),'taskify-confirm-'))
Object.assign(process.env,{TASKIFY_TEST:'yes',TASKIFY_DATA:folder})
const {server}=await import('../server/main.mjs')
server.listen(0,'127.0.0.1');await once(server,'listening')
const origin='http://127.0.0.1:'+server.address().port
test.after(async()=>{await new Promise(done=>server.close(done));rmSync(folder,{recursive:true,force:true,maxRetries:5,retryDelay:100})})
let cookie='',session='guest'
async function call(route,body,expected=200){
 const r=await fetch(origin+'/api/'+route,{method:body?'POST':'GET',headers:{origin,cookie,'Content-Type':'application/json','X-Taskify-Session':session},body:body&&JSON.stringify(body)}),value=await r.json()
 assert.equal(r.status,expected,route+' '+JSON.stringify(value).slice(0,200))
 cookie=r.headers.get('set-cookie')?.split(';')[0]??cookie
 if(value.session)session=value.session
 return value
}
const next=shift(dateKey(),1),parcel={...blank('Task',next),title:'Paczka',time:'17:00',remind:true}
test('a save is confirmed after reading it back and a repeat changes nothing',async()=>{
 await call('register',{email:'confirm@example.invalid',password:randomUUID()})
 const plan={...empty(),items:[parcel],memory:['Lubię jazz'],memoryDates:['']}
 const first=await call('state',{plan,rev:0})
 assert.equal(first.rev,1);assert.equal(first.stored,true)
 assert.deepEqual(first.alerts,{push:null,email:null})
 // The answer was lost and the browser sends the same plan again.
 const again=await call('state',{plan,rev:0})
 assert.equal(again.rev,1);assert.equal(again.stored,true)
 const snapshot=await call('snapshot',{rev:0})
 assert.equal(snapshot.rev,1);assert.equal(snapshot.plan.items.length,1)
 // Another plan with an old revision is still refused.
 assert.equal((await call('state',{plan:{...plan,items:[]},rev:0},409)).code,'STALE_PLAN')
 assert.equal((await call('state',{plan,rev:5},409)).code,'STALE_PLAN')
 assert.equal((await call('snapshot',{rev:0})).plan.items.length,1)
})
test('the answer names the real next alert of each channel',async()=>{
 await call('push',{endpoint:'https://fcm.googleapis.com/taskify-offline-test'})
 const plan={...empty(),items:[parcel]},at=nextAlerts(plan)[0].at
 assert.deepEqual((await call('state',{plan,rev:1})).alerts,{push:at,email:null})
 assert.deepEqual((await call('state',{plan:{...plan,items:[{...parcel,remind:false}]},rev:2})).alerts,{push:null,email:null})
 const status=await call('alerts')
 assert.equal(status.push.on,true);assert.equal(status.push.next,null);assert.equal(status.push.last,null)
 assert.equal(status.email.on,false)
})
test('a failure to plan alerts does not turn a stored plan into an error',async()=>{
 const db=new DatabaseSync(join(folder,'planner.db'))
 try{
  db.exec('ALTER TABLE devices RENAME TO devices_away')
  const saved=await call('state',{plan:{...empty(),items:[parcel]},rev:3})
  assert.equal(saved.stored,true);assert.equal(saved.alerts,null)
  assert.equal((await call('snapshot',{rev:0})).plan.items.length,1)
 }finally{db.exec('ALTER TABLE devices_away RENAME TO devices');db.close()}
})
