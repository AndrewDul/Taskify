import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {once} from 'node:events'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {getCloudConfig} from '../server/cloud.mjs'
import {blank,dateKey,shift} from '../shared/planner.ts'

// Explicit live test only. Use a fresh local database and fictional calendar.
const cfg=getCloudConfig(process.env.TASKIFY_DATA||'.taskify')
if(!cfg)throw Error('Cloud AI is not configured.')
const dir=mkdtempSync(join(tmpdir(),'taskify-live-'))
Object.assign(process.env,{TASKIFY_TEST:'yes',TASKIFY_DATA:dir,CF_FREE_ONLY:'yes',CF_TOKEN:cfg.token,CF_ACCOUNT:cfg.account})
const {server}=await import('../server/main.mjs')
server.listen(0,'127.0.0.1')
await once(server,'listening')
const origin='http://127.0.0.1:'+server.address().port
let cookie=''
async function api(path,b){
 const r=await fetch(origin+'/api/'+path,{method:b?'POST':'GET',headers:{cookie,origin,'Content-Type':'application/json'},body:b?JSON.stringify(b):undefined})
 cookie=r.headers.get('set-cookie')?.split(';')[0]||cookie
 if(!r.ok)throw Error('HTTP '+r.status+' at '+path)
 return r.json()
}
try{
 const user=await api('register',{email:'planner@project.invalid',password:randomUUID()})
 assert.equal(user.ai,true)
 const tomorrow=shift(dateKey(),1)
 const meeting={...blank('Event',tomorrow,'Work'),title:'Spotkanie',time:'18:00',duration:60}
 await api('state',{rev:user.rev,plan:{...user.plan,items:[meeting]}})
 const history=[]
 const requests=[
  'Przygotowuję projekt Latarnia. Do wyboru są raport i slajdy. Raport jest pilniejszy. Nic nie dodawaj. Od czego zacząć? Odpowiedz jednym zdaniem.',
  'Na tę ważniejszą rzecz potrzebuję dwóch bloków po 45 minut. Kiedy mam jutro spotkanie? Tylko odpowiedz, jeszcze nie planuj.',
  'Mam czas od 17:00 do 20:00. Chcę 15 min przerwy przed i po tym spotkaniu. Podaj obie wolne godziny rozpoczęcia, bez tworzenia zadań.',
  'Zmieniam zdanie. Na razie tylko drugi blok. Podaj godzinę rozpoczęcia, nazwę projektu i nad czym mam pracować. Bez tworzenia zadań.',
  'Przygotuj teraz do zatwierdzenia tylko to jedno zadanie na jutro w grupie Work. Uwzględnij nazwę projektu w tytule. Użyj ostatnich ustaleń i wysokiego priorytetu.'
 ]
 let passed=0
 for(const [n,prompt] of requests.entries()){
  try{
   const reply=await api('ask',{prompt,history,consent:true})
   const items=reply.change?.items||[],slot=items[0]
   const conditions=[
    /raport/i.test(reply.text),/18[.:]00/.test(reply.text),
    /17[.:]00/.test(reply.text)&&/19[.:]15/.test(reply.text),
    /19[.:]15/.test(reply.text)&&/latarn/i.test(reply.text)&&/raport/i.test(reply.text),
    items.length===1&&slot.date===tomorrow&&slot.time==='19:15'&&slot.duration===45&&slot.priority==='High'&&slot.group==='Work'&&/latarn/i.test(slot.title)&&/raport/i.test(slot.title)
   ]
   const ok=conditions[n]&&(n===4||!reply.change)
   if(ok)passed++
   console.log(n+1,ok?'PASS':'REVIEW',reply.text.slice(0,195),items.map(i=>[i.title,i.date,i.time,i.duration,i.priority,i.group]))
   history.push('User: '+prompt,'Tasky: '+reply.text)
  }catch(error){
   console.log(n+1,'FAILED',error.message)
   history.push('User: '+prompt)
  }
 }
 assert.deepEqual((await api('me')).plan.items,[meeting])
 console.log('Live conversation:',passed,'of',requests.length,'passed. Calendar unchanged.')
 if(passed!==requests.length)process.exitCode=1
}finally{
 await new Promise(resolve=>server.close(resolve))
 rmSync(dir,{recursive:true})
}
