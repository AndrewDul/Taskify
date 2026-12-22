import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {merge,talk} from '../shared/tasky.ts'
import {empty} from '../shared/planner.ts'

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
 async function request(path,body,cookie='',status=200,origin=base){
  const r=await fetch(base+'/api/'+path,{method:body?'POST':'GET',headers:{cookie,origin,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined})
  assert.equal(r.status,status,path)
  return {value:await r.json(),cookie:(r.headers.get('set-cookie')||'').split(';')[0]}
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
 const start={...empty(),memory:['my private plan']}
 const offer=talk('I am flying to Paris tomorrow',start)
 const plan=merge(start,talk('Yes',start,new Date(),'',offer.dialog).change)
 assert.equal(plan.projects.length,1)
 await request('state',{rev:0,plan},a.cookie)
 const db=new DatabaseSync(join(folder,'planner.db'),{readOnly:true})
 try{
  const pages=db.prepare('SELECT box FROM tasky_memory').all()
  assert.equal(pages.length,1)
  assert.ok(!Buffer.from(pages[0].box).includes('my private plan'))
 }finally{db.close()}
 await request('state',{rev:0,plan:empty()},a.cookie,409)
 await request('activity',{message:true},a.cookie)
 await request('ask',{consent:true,prompt:'Hi'},a.cookie,503)
 assert.deepEqual((await request('me',undefined,a.cookie)).value.plan,plan)
 assert.deepEqual((await request('me',undefined,b.cookie)).value.plan,empty())
 await request('admin',undefined,a.cookie,404)
 await request('push',{endpoint:'https://example.invalid/'},a.cookie,400)
 assert.deepEqual((await request('portfolio')).value,{registered:2,active30:2})
 await request('logout',{},a.cookie)
 await request('activity',{},a.cookie,401)
 const signed=await request('login',account)
 assert.deepEqual(signed.value.plan,plan)
 await request('delete',{confirm:account.email},signed.cookie)
 assert.deepEqual((await request('portfolio')).value,{registered:1,active30:1})
 await request('activity',{},signed.cookie,401)
})
