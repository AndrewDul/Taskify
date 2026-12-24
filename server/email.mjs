import nodemailer from 'nodemailer'
import {randomInt} from 'node:crypto'
import {nextAlerts} from '../shared/planner.ts'

// A test server must never inherit working delivery credentials from the host.
export function transport(env=process.env){
 const test=env.TASKIFY_TEST==='yes'
 const host=test?'127.0.0.1':env.TASKIFY_SMTP_HOST
 const from=test?'taskify@example.invalid':env.TASKIFY_SMTP_FROM
 const port=Number(test?env.TASKIFY_TEST_SMTP_PORT:env.TASKIFY_SMTP_PORT||465)
 if(!host||!from||!Number.isInteger(port)||port<=0||port>65535)return
 const user=env.TASKIFY_SMTP_USER,pass=env.TASKIFY_SMTP_PASSWORD
 if(!test&&(!user||!pass))return
 const client=nodemailer.createTransport({host,port,secure:!test&&port===465,requireTLS:!test,
  auth:test?undefined:{user,pass},connectionTimeout:8000,greetingTimeout:8000,socketTimeout:12000,
  disableFileAccess:true,disableUrlAccess:true})
 return async(to,subject,text)=>{
  if(!/^[^\s@,;<>"]+@[a-z0-9.-]+\.[a-z]{2,20}$/i.test(to)||test&&!to.endsWith('.invalid'))throw Error('Invalid recipient')
  const result=await client.sendMail({from,to:{address:to,name:''},subject,text})
  if(result.accepted.length!==1)throw Error('Mail was not accepted')
 }
}

export function emailService(db,plans,send=transport(),now=Date.now){
 db.exec('CREATE TABLE IF NOT EXISTS mail_alerts(uid INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,due INTEGER,retry INTEGER DEFAULT 0,attempts INTEGER DEFAULT 0)')
 const pending=new Map()
 // The last known step, in memory only. SMTP can accept a message, not deliver it.
 const last=new Map(),note=(uid,state)=>{last.set(uid,{state,at:now()})}
 const status=uid=>{
  const row=db.prepare('SELECT due FROM mail_alerts WHERE uid=?').get(uid)
  return {on:!!row,next:row?.due||null,last:last.get(uid)||null}
 }
 const enabled=uid=>!!db.prepare('SELECT 1 FROM mail_alerts WHERE uid=?').get(uid)
 const schedule=(uid,p,at=now())=>{
  if(enabled(uid))db.prepare('UPDATE mail_alerts SET due=?,retry=0,attempts=0 WHERE uid=?').run(nextAlerts(p,at,1)[0]?.at||null,uid)
 }
 const disable=uid=>{
  pending.delete(uid);last.delete(uid)
  db.prepare('DELETE FROM mail_alerts WHERE uid=?').run(uid)
 }
 async function request(u,sid){
  if(!send||enabled(u.id))return false
  for(const [id,x] of pending)if(x.expires<=now())pending.delete(id)
  const code=String(randomInt(100000,1000000))
  const ticket={code,sid,expires:now()+600000,left:5}
  pending.set(u.id,ticket)
  try{
   await send(u.email,'Taskify verification code','Code: '+code+'\nValid for ten minutes. Ignore this message if you did not request reminders.')
   return pending.get(u.id)===ticket
  }catch{
   if(pending.get(u.id)===ticket)pending.delete(u.id)
   return false
  }
 }
 function verify(u,sid,code){
  const ticket=pending.get(u.id)
  if(!send||!ticket||ticket.sid!==sid||ticket.expires<=now()||ticket.left--<=0||ticket.code!==code)return false
  const due=nextAlerts(plans.read(u),now(),1)[0]?.at
  pending.delete(u.id)
  db.prepare('INSERT OR REPLACE INTO mail_alerts(uid,due) VALUES(?,?)').run(u.id,due||null)
  return true
 }
 let busy=false
 async function tick(){
  if(!send||busy)return
  busy=true
  try{
   const time=now()
   const rows=db.prepare('SELECT uid FROM mail_alerts WHERE due<=? AND retry<=? LIMIT 50').all(time,time)
   for(const {uid} of rows){
    const u=db.prepare('SELECT u.*,m.due,m.attempts FROM users u JOIN mail_alerts m ON u.id=m.uid WHERE u.id=? AND u.locked=0 AND m.due<=?').get(uid,now())
    if(!u)continue
    const at=now(),p=plans.read(u)
    // Deliver a single generic notice even if several private reminders coincide.
    const wanted=nextAlerts(p,u.due-1,1,at).length>0
    if(wanted&&at-u.due>300000)note(uid,'missed')
    else if(wanted){
     try{
      await send(u.email,'Taskify reminder','You have a reminder in Taskify. Open your planner to see the details.')
      note(uid,'accepted')
     }catch{
      if(u.attempts<3){
       db.prepare('UPDATE mail_alerts SET attempts=attempts+1,retry=? WHERE uid=? AND due=?').run(at+30000,uid,u.due)
       continue
      }
      note(uid,'failed')
     }
    }
    db.prepare('UPDATE mail_alerts SET due=?,retry=0,attempts=0 WHERE uid=? AND due=?').run(nextAlerts(p,at,1)[0]?.at||null,uid,u.due)
   }
  }finally{busy=false}
 }
 return {configured:!!send,enabled,status,request,verify,schedule,disable,tick,cancel:uid=>pending.delete(uid)}
}
