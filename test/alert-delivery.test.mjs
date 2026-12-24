import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {DatabaseSync} from 'node:sqlite'
import {setupPush} from '../server/push.mjs'
import {emailService} from '../server/email.mjs'
import {blank,dateKey,empty,shift} from '../shared/planner.ts'

process.env.TASKIFY_TEST='yes'
const folder=mkdtempSync(join(tmpdir(),'taskify-alerts-'))
test.after(()=>rmSync(folder,{recursive:true,force:true,maxRetries:5,retryDelay:100}))
const endpoint='https://fcm.googleapis.com/offline-only'
function setup(answers,later){
 const db=new DatabaseSync(':memory:'),sent=[]
 db.exec('CREATE TABLE sessions(sid TEXT,uid INTEGER,expires INTEGER)')
 const push=setupPush(folder,db,{next:()=>later,send:async url=>{sent.push(url);const a=answers.shift();if(a instanceof Error)throw a;return {ok:a<300,status:a}}})
 db.prepare('INSERT INTO sessions VALUES(?,?,?)').run('s1',1,Date.now()+1e9)
 db.prepare('INSERT INTO devices(endpoint,uid,sid,due) VALUES(?,?,?,?)').run(endpoint,1,'s1',Date.now()-1000)
 const row=()=>db.prepare('SELECT due,retries FROM devices').get()
 return {db,push,sent,row}
}
test('after one alert the next one is planned even if the browser never answers',async()=>{
 const later=Date.now()+3600000,{push,row,sent}=setup([201],later)
 assert.equal(push.status('s1').last,null)
 await push.tick()
 assert.equal(sent.length,1)
 assert.deepEqual({...row()},{due:later,retries:0})
 // The push service took the message. That is not a delivery.
 assert.equal(push.status('s1').last.state,'accepted')
 push.received('s1')
 assert.equal(push.status('s1').last.state,'received')
 await push.tick()
 assert.equal(sent.length,1,'one alert is sent once')
})
test('a failed alert is retried, then marked as failed without losing later ones',async()=>{
 const later=Date.now()+3600000,{db,push,row,sent}=setup([500,Error('offline'),500,500,201],later)
 for(let n=0;n<4;n++){
  await push.tick()
  if(n<3){assert.notEqual(row().due,later);assert.notEqual(push.status('s1').last?.state,'accepted')}
  db.prepare('UPDATE devices SET due=? WHERE due<>?').run(Date.now()-1,later)
 }
 assert.equal(sent.length,4)
 assert.deepEqual({...row()},{due:later,retries:0})
 assert.equal(push.status('s1').last.state,'failed')
})
test('a browser that asks for its inbox without a push is not a delivery',()=>{
 const {push}=setup([],null)
 push.received('s1')
 assert.equal(push.status('s1').last,null)
})
test('email knows accepted, failed and missed alerts',async()=>{
 const day=dateKey(),start=new Date(day+'T10:00').getTime(),plan={...empty(),items:[{...blank('Task',day),title:'Tajne',time:'10:30',remind:true},{...blank('Task',shift(day,1)),title:'Tajne',time:'11:00',remind:true}]}
 for(let [name,late,fails,state] of [['accepted',1000,0,'accepted'],['missed',3600000,0,'missed'],['failed',1000,9,'failed']]){
  const db=new DatabaseSync(':memory:')
  db.exec('CREATE TABLE users(id INTEGER PRIMARY KEY,email TEXT,locked INTEGER DEFAULT 0)')
  db.prepare('INSERT INTO users(id,email) VALUES(1,?)').run('a@example.invalid')
  let at=start,sent=0
  const mail=emailService(db,{read:()=>plan},async()=>{if(fails-->0)throw Error('offline');sent++},()=>at)
  db.prepare('INSERT INTO mail_alerts(uid,due) VALUES(1,?)').run(new Date(day+'T10:30').getTime())
  assert.equal(mail.status(1).last,null)
  at=new Date(day+'T10:30').getTime()+late
  for(let n=0;n<5;n++){await mail.tick();at+=30000}
  assert.equal(mail.status(1).last.state,state,name)
  assert.equal(sent,state==='accepted'?1:0,name)
  assert.equal(mail.status(1).next,new Date(shift(day,1)+'T11:00').getTime(),name)
  db.close()
 }
})
