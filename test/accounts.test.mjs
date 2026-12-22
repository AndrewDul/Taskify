import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {searchMemory} from '../shared/memory.ts'
import {logCheck} from '../shared/wellbeing.ts'
import {merge,talk} from '../shared/tasky.ts'
import {blank,dateKey,empty,shift} from '../shared/planner.ts'

test('HTTP server keeps accounts, usage and public counters separate',async t=>{
 const folder=mkdtempSync(join(tmpdir(),'taskify-test-'))
 process.env.TASKIFY_DATA=folder
 process.env.TASKIFY_TEST='yes'
 process.env.TASKIFY_OWNER='owner@example.invalid'
 delete process.env.CF_TOKEN
 const {server}=await import('../server/main.mjs')
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 t.after(async()=>{
  await new Promise(resolve=>server.close(resolve))
  assert.ok(!readFileSync(join(folder,'planner.db')).includes('my private plan'))
  rmSync(folder,{recursive:true})
 })
 const base='http://127.0.0.1:'+server.address().port
 const sessions=new Map()
 async function request(path,body,cookie='',status=200,origin=base,session=sessions.get(cookie)){
  const r=await fetch(base+'/api/'+path,{method:body?'POST':'GET',headers:{cookie,origin,'Content-Type':'application/json',...session?{'X-Taskify-Session':session}:{}},body:body?JSON.stringify(body):undefined})
  assert.equal(r.status,status,path)
  const result={value:await r.json(),cookie:(r.headers.get('set-cookie')||'').split(';')[0]}
  if(result.cookie&&result.value.session)sessions.set(result.cookie,result.value.session)
  return result
 }
 const account={email:'test@example.invalid',password:'test credentials for this run'}
 const second={...account,email:'second@example.invalid'}
 await request('state',{},'',401)
 await request('register',account,'',403,'https://other.invalid')
 await request('register',{...account,email:process.env.TASKIFY_OWNER},'',409)
 const a=await request('register',account),b=await request('register',second)
 assert.equal(a.value.ai,false)
 assert.ok(a.cookie)
 assert.deepEqual(a.value.plan,empty())
 const start=logCheck({...empty(),memory:['my private plan','Sesje · Robotics · 35 min']},{frustrated:8,sleep:4})
 await t.test('invalid new alerts and costs never advance the saved revision',async()=>{
  for(const item of [
   {...blank('Alarm'),title:'No alert',time:'09:30'},
   {...blank('Event','2001-01-01'),title:'Expired',time:'10:00',remind:true},
   {...blank('Expense'),title:'Missing amount'}
  ])await request('state',{rev:0,plan:{...start,items:[item]}},a.cookie,400)
  assert.deepEqual((await request('me',undefined,a.cookie)).value.plan,empty())
 })
 await t.test('another tab cannot apply changes after a cookie switch, even at the same revision',async()=>{
  assert.equal(a.value.rev,b.value.rev)
  assert.notEqual(a.value.session,b.value.session)
  assert.equal((await request('me',undefined,a.cookie)).value.session,a.value.session)
  for(const session of [a.value.session,'guest','']){
   for(const route of ['state','activity','push','ask','local','admin','logout','delete','session']){
    const data=route==='session'?undefined:{rev:0,plan:start}
    const result=await request(route,data,b.cookie,409,base,session)
    assert.equal(result.value.code,'SESSION_CHANGED')
   }
  }
  assert.deepEqual((await request('me',undefined,b.cookie)).value.plan,empty())
  assert.equal((await request('session',undefined,a.cookie)).value.session,a.value.session)
  await request('state',{plan:start},a.cookie,400)
 })
 const offer=talk('I am flying to Paris tomorrow',start)
 const plan=merge(start,talk('Yes',start,new Date(),'',offer.dialog).change)
 assert.equal(plan.projects.length,1)
 await request('state',{rev:0,plan},a.cookie)
 const db=new DatabaseSync(join(folder,'planner.db'),{readOnly:true})
 try{
  const pages=db.prepare('SELECT box FROM tasky_memory').all()
  assert.equal(pages.length,1)
  assert.ok(!Buffer.from(pages[0].box).includes('my private plan'))
  assert.ok(!Buffer.from(pages[0].box).includes('Robotics'))
  const row=db.prepare('SELECT box FROM users WHERE email=?').get(account.email)
  assert.ok(!Buffer.from(row.box).includes('frustrated'))
 }finally{db.close()}
 await request('state',{rev:0,plan:empty()},a.cookie,409)
 await t.test('local inference refuses unapproved, private and outdated prompts before calling a model',async()=>{
  const input={rev:1,model:'qwen3:4b',consent:true,prompt:'Help me choose'}
  await request('local',{...input,consent:false},a.cookie,400)
  await request('local',{...input,prompt:'my password'},a.cookie,400)
  await request('local',{...input,rev:0},a.cookie,409)
 })
 await request('activity',{message:true},a.cookie)
 await request('ask',{consent:true,prompt:'Hi'},a.cookie,503)
 assert.deepEqual((await request('me',undefined,a.cookie)).value.plan,plan)
 assert.deepEqual((await request('me',undefined,b.cookie)).value.plan,empty())
 await request('admin',undefined,a.cookie,404)
 await request('push',{endpoint:'https://example.invalid/'},a.cookie,400)
 await t.test('one wake-up returns all simultaneous alerts with separate tags and redacted titles',async sub=>{
  const date=shift(dateKey(),1)
  const items=['First reminder','Hidden name'].map((title,index)=>({
   ...blank('Task',date),title,time:'12:00',remind:true,...index?{private:true}:{}
  }))
  await request('push',{endpoint:'https://fcm.googleapis.com/taskify-offline-test'},b.cookie)
  await request('state',{rev:0,plan:{...empty(),items}},b.cookie)
  const at=new Date(date+'T12:00').getTime()
  const db=new DatabaseSync(join(folder,'planner.db'),{readOnly:true})
  try{assert.equal(db.prepare('SELECT due FROM devices').get().due,at)}finally{db.close()}
  sub.mock.method(Date,'now',()=>at+1000)
  const bell=(await request('bell',undefined,b.cookie)).value
  assert.deepEqual(bell.messages.map(m=>m.text),['First reminder','Private reminder'])
  assert.equal(new Set(bell.messages.map(m=>m.tag)).size,2)
  assert.ok(!JSON.stringify(bell).includes('Hidden name'))
  await request('push',{},b.cookie)
 })
 assert.deepEqual((await request('portfolio')).value,{registered:2,active30:2})
 await request('logout',{},a.cookie)
 await request('activity',{},a.cookie,409)
 const signed=await request('login',account)
 await request('state',{plan:empty(),rev:signed.value.rev},signed.cookie,409,base,a.value.session)
 assert.deepEqual(signed.value.plan,plan)
 assert.deepEqual(searchMemory(signed.value.plan,'robotics'),['Sesje · Robotics · 35 min'])
 assert.deepEqual(signed.value.plan.checkins[0].scores,{frustrated:8,sleep:4})
 await request('delete',{confirm:account.email},signed.cookie)
 assert.deepEqual((await request('portfolio')).value,{registered:1,active30:1})
 await request('activity',{},signed.cookie,409)
 await t.test('a concurrent save or logout discards a pending local model answer',async sub=>{
  const original=globalThis.fetch,model='qwen3:4b'
  let rev=1
  sub.mock.method(globalThis,'fetch',async (url,opts)=>{
   if(!url.startsWith('http://127.0.0.1:11434/'))return original(url,opts)
   if(url.endsWith('/tags'))return Response.json({models:[{name:model}]})
   if(rev===1)await request('state',{rev,plan:empty()},b.cookie)
   else await request('logout',{},b.cookie)
   return Response.json({model,done:true,message:{content:JSON.stringify({text:'Discard me'})}})
  })
  for(const code of ['STALE_PLAN','SESSION_CHANGED']){
   const {value}=await request('local',{rev,model,consent:true,prompt:'Suggest a hobby'},b.cookie,409)
   assert.equal(value.code,code)
   assert.equal(value.text,undefined)
   rev++
  }
 })
})
