import {brain} from './brain.mjs'
import {staticAsset} from './static.mjs'
import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {isDeepStrictEqual} from 'node:util'
import {randomBytes,createHash,timingSafeEqual,scrypt,createCipheriv,createDecipheriv} from 'node:crypto'
import {promisify} from 'node:util'
import {spawn} from 'node:child_process'
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {extname,resolve,sep} from 'node:path'
import {planIssue} from '../shared/schedule.ts'
import {empty,nextAlerts,planSchema} from '../shared/planner.ts'
import {sensitiveText,withoutMemory} from '../shared/memory.ts'
import {extractPlan} from './interpret.mjs'
import {cloudReply,getCloudConfig,requestAI} from './cloud.mjs'
import {detect,infer} from './local-model.mjs'
import {setupPush} from './push.mjs'
import {emailService} from './email.mjs'
import {localNotes} from '../shared/recall.ts'
import {semanticIndex} from './semantic.mjs'
import {planStore} from './plan-store.mjs'
const folder=resolve(process.env.TASKIFY_DATA||'.taskify')
mkdirSync(folder,{recursive:true,mode:0o700})
const token=()=>randomBytes(32).toString('hex')
const digest=s=>createHash('sha256').update(s).digest('hex')
const file=folder+'/local.key'
if(!existsSync(file))writeFileSync(file,randomBytes(32),{mode:0o600,flag:'wx'})
const key=readFileSync(file)
function seal(uid,value){
 const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv)
 c.setAAD(Buffer.from(String(uid)))
 const data=Buffer.concat([c.update(JSON.stringify(value)),c.final()])
 return Buffer.concat([iv,c.getAuthTag(),data])
}
function open(uid,box){
 if(!box)return empty()
 const c=createDecipheriv('aes-256-gcm',key,box.slice(0,12))
 c.setAAD(Buffer.from(String(uid)));c.setAuthTag(box.slice(12,28))
 return JSON.parse(Buffer.concat([c.update(box.slice(28)),c.final()]).toString())
}
const db=new DatabaseSync(folder+'/planner.db')
db.exec(`PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT UNIQUE, salt TEXT, pwd BLOB, created INTEGER,last INTEGER,logins INTEGER DEFAULT 0,rev INTEGER DEFAULT 0,box BLOB,locked INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS sessions(sid TEXT PRIMARY KEY,uid INTEGER,expires INTEGER);
 CREATE TABLE IF NOT EXISTS stats(uid INTEGER,day TEXT,messages INTEGER DEFAULT 0, replies INTEGER DEFAULT 0, tokens INTEGER DEFAULT 0, PRIMARY KEY(uid,day));`)
const plans=planStore(db,seal,open)
const vectors=semanticIndex(folder)
const push=setupPush(folder,db,{next(uid,after){
 const u=db.prepare('SELECT * FROM users WHERE id=?').get(uid)
 return u&&nextAlerts(plans.read(u),after,1)[0]?.at||null
}})
const port=Number(process.env.PORT||4173),base='http://127.0.0.1:'+port,root=resolve('dist')
const test=process.env.TASKIFY_TEST==='yes'
export const mail=emailService(db,plans)
const mailTimer=!test&&mail.configured?setInterval(()=>mail.tick().catch(()=>console.warn('Email reminder service unavailable')),15000).unref():undefined
const owner=process.env.TASKIFY_OWNER?.trim().toLowerCase()
const cloud=getCloudConfig(folder)
const hasAI=!!cloud
// The comparison of answer formats switches these on. Nothing else does.
const answers=()=>{const chosen=process.env.TASKIFY_ANSWER_FORMAT,format=['tools','list-chat'].includes(chosen)?chosen:'list';return {format,strict:format==='tools'||process.env.TASKIFY_STRICT_WISHES==='yes'}}
if(process.argv.includes('--require-ai')&&!hasAI){
 console.error('Workers AI is not configured for this folder and Windows user. Open the original Taskify folder or use Launch-Taskify.cmd.')
 process.exit(1)
}
const today=()=>new Date().toISOString().slice(0,10)
const max=1024*1024*2, rates=new Map()
function limit(k,n){
 const a=(rates.get(k)||[]).filter(t=>t>Date.now()-60000)
 if(a.length>=n)return true
 a.push(Date.now());rates.set(k,a);return false
}
const replyHeaders={'Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8'}
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json','.json':'application/json','.txt':'text/plain'}
export const server=createServer(async(req,res)=>{
 const send=(status,data)=>{res.writeHead(status,replyHeaders);res.end(JSON.stringify(data))}
 const fail=(status,error)=>send(status,{error})
 const ok=data=>send(200,data)
 const host=req.headers.host
 const actual=test?server.address()?.port:port
 if(![`127.0.0.1:${actual}`,`localhost:${actual}`].includes(host))return fail(403,'Local access only')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('Content-Security-Policy',"default-src 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'")
 try{
 const url=new URL(req.url,base),path=url.pathname
 if(!path.startsWith('/api/')){
  const target=resolve(root,'.'+(path==='/'?'/index.html':decodeURIComponent(path)))
  if(!target.startsWith(root+sep)||!types[extname(target)]||!existsSync(target))return fail(404,'File not found')
  const {headers,data}=staticAsset(target,types[extname(target)],req.headers['accept-encoding'])
  res.writeHead(200,headers)
  return res.end(data)
 }
 if(path==='/api/portfolio'&&req.method==='GET'){
  res.setHeader('Access-Control-Allow-Origin','*')
  return ok(db.prepare('SELECT count(*) AS registered,coalesce(sum(last>=?),0) AS active30 FROM users WHERE locked=0 AND email!=?').get(Date.now()-30*86400000,owner||''))
 }
 const write=req.method==='POST'
 if(write&&(req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json'))return fail(403,'Request not allowed')
 if(!write&&req.method!=='GET')return fail(405,'Unsupported method')
 let b={}
 if(write){
  let bytes=0,parts=[]
  for await(const part of req){bytes+=part.length;if(bytes>max)return fail(413,'Your planner is too large');parts.push(part)}
  b=JSON.parse(Buffer.concat(parts).toString())
 }
 const now=Date.now(),sid=digest(req.headers.cookie?.match(/(?:^|; )taskify=([0-9a-f]{64})(?:;|$)/)?.[1]||'')
 const u=db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id=s.uid WHERE s.sid=? AND s.expires>? AND u.locked=0').get(sid,now)
 // The tab must identify the session it loaded. The cookie alone can change in another tab.
 const binding=hash=>digest('taskify/view/'+hash)
 const view=(user,hash=sid)=>({mailConfigured:mail.configured,mailEnabled:!!user&&mail.enabled(user.id),session:user?binding(hash):'guest',email:user?.email,admin:!!owner&&user?.email===owner,rev:user?.rev,plan:user?plans.read(user):undefined,ai:hasAI,pub:push.pub})
 if(path==='/api/me')return ok(view(u))
 const expected=u?binding(sid):'guest'
 const supplied=req.headers['x-taskify-session']
 if((write||path==='/api/admin'||path==='/api/session')&&
    (u||supplied)&&supplied!==expected)
  return send(409,{code:'SESSION_CHANGED',error:'The account changed. Reload Taskify.'})
 if(path==='/api/session'&&!write)return ok({session:expected})
 if(write&&['/api/register','/api/login'].includes(path)){
  if(limit('login',12))return fail(429,'Too many attempts. Try in a minute.')
  const email=String(b.email).trim().toLowerCase()
  if(!/^[^@\s]{1,80}@[^@\s]{1,100}\.[a-z]{2,20}$/.test(email)||typeof b.password!=='string'||b.password.length<12||b.password.length>150)return fail(400,'Use a valid email and a password of 12–150 characters.')
  const get=()=>db.prepare('SELECT * FROM users WHERE email=?').get(email)
  let row=get()
  const salt=row?.salt||token()
  const pwd=await promisify(scrypt)(b.password,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024})
  if(path==='/api/register'){
   if(row||email===owner)return fail(409,'This email cannot be registered.')
   db.prepare('INSERT INTO users(email,salt,pwd,created,last) VALUES(?,?,?,?,?)').run(email,salt,pwd,now,now)
   row=get()
  }
  if(!row||row.locked||!timingSafeEqual(row.pwd,pwd))return fail(401,'Check your email and password.')
  const raw=token()
  db.prepare('DELETE FROM sessions WHERE expires<? OR sid=?').run(now,sid)
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(raw),row.id,now+30*86400000)
  db.prepare('UPDATE users SET logins=logins+1 WHERE id=?').run(row.id)
  res.setHeader('Set-Cookie','taskify='+raw+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000')
  return ok(view(row,digest(raw)))
 }
 function stillCurrent(){
  if(!u)return true
  const row=db.prepare('SELECT rev FROM users JOIN sessions ON users.id=sessions.uid WHERE sessions.sid=? AND sessions.uid=? AND expires>? AND locked=0').get(sid,u.id,Date.now())
  if(!row){send(409,{code:'SESSION_CHANGED',error:'The account changed. Reload Taskify.'});return false}
  if(row.rev!==u.rev){send(409,{code:'STALE_PLAN',error:'Reload the updated plan.'});return false}
  return true
 }
 if(path==='/api/chat'&&write){
  if(!hasAI||b.consent!==true||supplied!==expected)return fail(503,'Cloud AI is off.')
  if(typeof b.prompt!=='string'||!b.prompt.trim()||b.prompt.length>16000)return fail(400,'Check the message length.')
  if(u&&b.rev!==u.rev)return send(409,{code:'STALE_PLAN',error:'Reload the updated plan.'})
  if(limit('chat',45)||limit('chat-'+expected,30))return fail(429,'Please slow down.')
  const plan=u?plans.read(u):planSchema.parse(b.plan)
  const related=u?await vectors.find(u,plan,b.prompt.slice(0,450)).catch(()=>[]):[]
  if(!stillCurrent())return
  let result
  try{result=await brain(cloud,plan,b,new Date(),related,answers())}
  catch(e){return fail(/HTTP 429/.test(e.message)?429:502,'Cloudflare unavailable.')}
  if(!stillCurrent())return
  if(u)db.prepare('INSERT INTO stats(uid,day,tokens) VALUES(?,?,?) ON CONFLICT(uid,day) DO UPDATE SET tokens=tokens+excluded.tokens').run(u.id,today(),result.tokens)
  return ok(result.reply)
 }
 if(path==='/api/model'&&write)return ok({name:await detect(true)})
 if(path==='/api/local'&&write){
  if(b.consent!==true||typeof b.model!=='string'||!b.model||typeof b.prompt!=='string'||!b.prompt.trim()||sensitiveText(b.prompt)||b.prompt.length>(b.interpret===true?16000:900)||limit('local',15))return fail(400,'Check model settings')
  if(u&&b.rev!==u.rev)return send(409,{code:'STALE_PLAN',error:'Reload the updated plan.'})
  const plan=u?plans.read(u):planSchema.parse(b.plan)
  const history=Array.isArray(b.history)?b.history:[]
  const related=u&&b.interpret!==true&&!withoutMemory(b.prompt)&&!sensitiveText(b.prompt)?localNotes(plan,await vectors.find(u,plan,b.prompt)):[]
  if(!stillCurrent())return
  const {reply,tokens}=await infer(plan,b.prompt,history,related,b.model,b.interpret===true)
  if(!stillCurrent())return
  if(u)db.prepare('INSERT INTO stats(uid,day,tokens) VALUES(?,?,?) ON CONFLICT(uid,day) DO UPDATE SET tokens=tokens+excluded.tokens').run(u.id,today(),tokens)
  return ok(reply)
 }
 if(!u)return fail(401,'Sign in to your local account.')
 const uid=u.id
 if(path==='/api/recall'&&write){
  if(typeof b.query!=='string'||!b.query.trim()||b.query.length>450||sensitiveText(b.query)||limit('recall'+uid,60))return ok({matches:[]})
  const hits=await vectors.find(u,plans.read(u),b.query.trim())
  const current=db.prepare('SELECT rev FROM users JOIN sessions ON users.id=sessions.uid WHERE sessions.sid=? AND users.id=? AND locked=0 AND expires>?').get(sid,uid,Date.now())
  return ok({matches:current?.rev===u.rev?hits:[]})
 }
 if(path==='/api/admin'&&owner&&u.email===owner){
  if(write){
   if(b.id===uid||typeof b.locked!=='boolean')return fail(400,'Invalid account')
   if(b.locked)mail.disable(b.id)
   db.prepare('UPDATE users SET locked=? WHERE id=?').run(Number(b.locked),b.id)
   db.prepare('DELETE FROM sessions WHERE uid=?').run(b.id)
  }
  return ok(db.prepare('SELECT u.id,u.created,u.last,u.logins,u.locked,count(s.day) days,coalesce(sum(messages),0) messages,coalesce(sum(replies),0) replies,coalesce(sum(tokens),0) tokens FROM users u LEFT JOIN stats s ON s.uid=u.id WHERE u.id!=? GROUP BY u.id').all(uid))
 }
 if(path==='/api/alerts'&&!write)return ok({push:push.status(sid),email:mail.status(uid)})
 if(path==='/api/bell'&&!write){
   if(!db.prepare('SELECT endpoint FROM devices WHERE sid=?').get(sid))return fail(403,'Push disabled')
   const plan=plans.read(u)
   const alerts=nextAlerts(plan,now-300000,Infinity,now)
   const next=nextAlerts(plan,now,1)[0]
   db.prepare('UPDATE devices SET due=?,retries=0 WHERE sid=?').run(next?.at||null,sid)
   const latest=alerts.at(-1)
   push.received(sid)
   const messages=alerts.filter(a=>a.at===latest?.at).map(a=>({text:a.title,tag:a.id}))
   return ok({messages,text:latest?.title||'Open your planner to check your day.',tag:latest?.id})
 }
 if(!write)return fail(404,'Unknown endpoint')
 if(path==='/api/logout'||path==='/api/delete'){
  if(path==='/api/delete'){
   if(b.confirm!==u.email)return fail(400,'Email mismatch')
   for(const table of ['sessions','stats','devices'])db.prepare('DELETE FROM '+table+' WHERE uid=?').run(uid)
   db.prepare('DELETE FROM users WHERE id=?').run(uid)
  }else{
   db.prepare('DELETE FROM devices WHERE sid=?').run(sid)
   db.prepare('DELETE FROM sessions WHERE sid=?').run(sid)
  }
  vectors.clear()
  mail.cancel(uid)
  res.setHeader('Set-Cookie','taskify=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0')
  return ok({})
 }
 function track(messages=0,replies=0,tokens=0){
  db.prepare('UPDATE users SET last=? WHERE id=?').run(now,uid)
  db.prepare('INSERT INTO stats VALUES(?,?,?,?,?) ON CONFLICT(uid,day) DO UPDATE SET messages=messages+excluded.messages,replies=replies+excluded.replies,tokens=tokens+excluded.tokens').run(uid,today(),messages,replies,tokens)
 }
 if(path==='/api/snapshot'&&write){
  if(!Number.isSafeInteger(b.rev)||b.rev<0)return fail(400,'Missing plan revision.')
  return ok(b.rev===u.rev?{rev:u.rev}:{rev:u.rev,plan:plans.read(u)})
 }
 if(path==='/api/state'){
  const p=planSchema.safeParse(b.plan)
  if(!p.success)return fail(400,'Check dates, amounts and reminder times.')
  if(!Number.isSafeInteger(b.rev)||b.rev<0)return fail(400,'Missing plan revision.')
  if(b.rev===u.rev){
   const problem=planIssue(plans.read(u),p.data)
   if(problem)return fail(400,problem)
  }
  const wanted=JSON.parse(JSON.stringify(p.data)),written=plans.write(uid,b.rev,p.data)
  // Read the plan again after the transaction. Only this copy proves the save.
  // A repeat of the last save, for example after a lost answer, is confirmed
  // the same way and does not write a second time.
  const row=db.prepare('SELECT * FROM users WHERE id=?').get(uid)
  const stored=row?.rev===b.rev+1&&isDeepStrictEqual(JSON.parse(JSON.stringify(plans.read(row))),wanted)
  if(!written&&!stored)return send(409,{code:'STALE_PLAN',error:'A newer plan is available. Reload before editing.'})
  if(!stored)return send(500,{code:'UNCONFIRMED',error:'The save could not be confirmed. Reload to check your plan.'})
  // The plan is safe now. A problem with alerts must not look like a lost save.
  let alerts=null
  try{
   if(written){
    db.prepare('UPDATE devices SET due=?,retries=0 WHERE uid=?').run(nextAlerts(p.data,now,1)[0]?.at||null,uid)
    mail.schedule(uid,p.data)
   }
   alerts={push:push.status(sid).next,email:mail.status(uid).next}
  }catch{console.warn('Could not plan alerts')}
  if(written){vectors.clear();track()}
  return ok({rev:row.rev,stored,alerts})
 }
 if(path==='/api/activity'){track(+!!b.message,+!!b.reply);return ok({})}
 if(path==='/api/email'){
  if(b.action==='disable'){mail.disable(uid);return ok({enabled:false})}
  if(!mail.configured)return fail(503,'Email delivery is not configured on the local server.')
  if(b.action==='request'&&b.consent===true){
   if(limit('mail'+uid,2)||limit('mail',6))return fail(429,'Please wait before requesting another code.')
   return await mail.request(u,sid)?ok({sent:true}):fail(400,'Cannot send the verification code. Check email settings.')
  }
  if(b.action==='verify'&&mail.verify(u,sid,b.code))return ok({enabled:true})
  return fail(400,'Invalid or expired code. Request a new one.')
 }
 if(path==='/api/push'){
  if(!b.endpoint){db.prepare('DELETE FROM devices WHERE sid=?').run(sid);return ok({})}
  if(typeof b.endpoint!=='string'||b.endpoint.length>2200)return fail(400,'Invalid push subscription')
  push.origin(b.endpoint)
  const due=nextAlerts(plans.read(u),now,1)[0]?.at||null
  db.prepare('INSERT OR REPLACE INTO devices(endpoint,uid,sid,due) VALUES(?,?,?,?)').run(b.endpoint,uid,sid,due)
  if(b.test&&!limit('test',3)&&!await push.deliver(b.endpoint))return fail(502,'Push service unreachable. Check the network.')
  return ok({})
 }
 if(path==='/api/ask'){
  if(!hasAI||b.consent!==true)return fail(503,'Cloud AI is off.')
  if(limit('ai',12)||limit('user'+uid,5))return fail(429,'Please slow down.')
  if(typeof b.prompt!=='string'||b.prompt.length>(b.interpret===true?2400:900))return fail(400,'Check the prompt length.')
  const prompt=b.prompt
  if(sensitiveText(prompt))return fail(400,'Use private reminders.')
  if(b.interpret===true&&b.rev!==u.rev)return send(409,{code:'STALE_PLAN',error:'Reload the updated plan.'})
  const result=b.interpret===true?await extractPlan(prompt,(instructions,input)=>requestAI(cloud,{instructions,input,max_output_tokens:2600}),true):await cloudReply(cloud,plans.read(u),prompt,b.history)
  if(!stillCurrent())return
  track(0,0,result.tokens)
  return ok(result.reply)
 }
 return fail(404,'Unknown endpoint')
 }catch{return fail(400,'Could not complete the request. No action confirmed.')}
})
server.on('close',()=>{clearInterval(mailTimer);vectors.stop()})
server.on('error',e=>{if(e.code==='EADDRINUSE')console.error('Taskify may already be running at '+base);else console.error(e.message);process.exitCode=1})
server.once('close',()=>db.close())
if(!test)server.listen(port,'127.0.0.1',()=>{
 console.log('Taskify · '+base+' · local only · Cloud AI '+(hasAI?'configured':'off'))
 if(process.argv.includes('--open')&&process.platform==='win32')spawn('explorer.exe',[base],{windowsHide:true,detached:true,stdio:'ignore'}).unref()
})
