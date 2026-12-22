import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {emailService,transport} from '../server/email.mjs'
import {blank,empty} from '../shared/planner.ts'
import {mailbox} from '../scripts/test-mailbox.mjs'

test('local SMTP requires verification, masks titles, groups simultaneous alerts and stops on opt-out',async t=>{
 const receiver=await mailbox()
 t.after(()=>receiver.close())
 assert.equal(transport({TASKIFY_TEST:'yes',TASKIFY_SMTP_HOST:'example.invalid'}),undefined)
 const send=transport({TASKIFY_TEST:'yes',TASKIFY_TEST_SMTP_PORT:receiver.port})
 const db=new DatabaseSync(':memory:')
 t.after(()=>db.close())
 db.exec("CREATE TABLE users(id INTEGER PRIMARY KEY,email TEXT,locked INTEGER); INSERT INTO users VALUES (1,'fixture@example.invalid',0),(2,'other@example.invalid',0)")
 const u=db.prepare('SELECT * FROM users WHERE id=1').get()
 let time=+new Date('2026-04-01T08:00:00')
 const privateItem={...blank('Medication','2026-04-01'),title:'Private synthetic title',time:'08:30',private:true,remind:true,repeat:'Daily'}
 let p={...empty(),health:true,items:[privateItem,{...privateItem,id:crypto.randomUUID()}]}
 let fail=false
 const service=emailService(db,{read:()=>p},async(...args)=>{if(fail)throw Error('Offline');return send(...args)},()=>time)
 assert.ok(await service.request(u,'view'))
 assert.equal(service.enabled(u.id),false)
 const code=receiver.messages[0].match(/Code: (\d{6})/)[1]
 assert.equal(service.verify(u,'other',code),false)
 assert.equal(service.verify(u,'view','000000'),false)
 assert.equal(service.verify(u,'view',code),true)
 assert.equal(service.verify(u,'view',code),false)
 assert.equal(service.enabled(2),false)
 time+=30*60000
 fail=true
 await service.tick()
 assert.equal(receiver.messages.length,1)
 time+=31000
 fail=false
 await Promise.all([service.tick(),service.tick()])
 await service.tick()
 assert.equal(receiver.messages.length,2)
 assert.match(receiver.messages[1],/Taskify reminder/)
 assert.doesNotMatch(receiver.messages[1],/Private synthetic title|Medication|other@example/)
 p=empty()
 service.schedule(u.id,p)
 time+=86400000
 await service.tick()
 assert.equal(receiver.messages.length,2)
 service.disable(u.id)
 assert.equal(service.enabled(u.id),false)
 assert.ok(await service.request(u,'view'))
 time+=601000
 assert.equal(service.verify(u,'view',receiver.messages.at(-1).match(/Code: (\d{6})/)[1]),false)
})

test('an older failed delivery cannot cancel a newer verification on another tab',async t=>{
 const receiver=await mailbox()
 t.after(()=>receiver.close())
 const db=new DatabaseSync(':memory:')
 t.after(()=>db.close())
 db.exec("CREATE TABLE users(id INTEGER PRIMARY KEY,email TEXT,locked INTEGER); INSERT INTO users VALUES (1,'test@example.invalid',0)")
 const user=db.prepare('SELECT * FROM users').get()
 const send=transport({TASKIFY_TEST:'yes',TASKIFY_TEST_SMTP_PORT:receiver.port})
 const slow=Promise.withResolvers()
 let first=true
 const service=emailService(db,{read:()=>empty()},(...args)=>{
  if(first){first=false;return slow.promise}
  return send(...args)
 })
 const earlier=service.request(user,'earlier')
 assert.ok(await service.request(user,'latest'))
 slow.reject(new Error('Earlier request timed out'))
 assert.equal(await earlier,false)
 const code=receiver.messages[0].match(/Code: (\d{6})/)[1]
 assert.equal(service.verify(user,'earlier',code),false)
 assert.equal(service.verify(user,'latest',code),true)
 assert.equal(service.enabled(user.id),true)
 service.disable(user.id)
 assert.equal(service.enabled(user.id),false)
})
