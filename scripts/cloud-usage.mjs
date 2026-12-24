import {closeSync,existsSync,fsyncSync,mkdirSync,openSync,readFileSync,statSync,unlinkSync,writeSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'

// One register of everything that any check sends to Cloudflare. Each suite keeps
// its own ledger as well, but the free allowance belongs to the account, so it is
// counted here, for all suites together. The file is only ever added to.
export class BudgetStop extends Error{}
export const allowance=10000,spare=1000
// The documentation says that the allowance starts again at midnight UTC. On
// 24 December 2026 it was still refused three hours later, as if the last 24 hours
// counted. Both are checked and the stricter one decides. In a public report the
// service came back 15 minutes after the 24 hours, so half an hour is added.
export const rolling=24*36e5+30*6e4
const real=resolve(import.meta.dirname,'../artifacts/cloudflare/usage.jsonl')
// Another file is possible only with invented credentials, which cannot spend anything.
export const usageFile=()=>process.env.CF_TOKEN==='fake-only'&&process.env.TASKIFY_USAGE_FILE||real
const damaged=1500
export const dayOf=at=>new Date(at).toISOString().slice(0,10)
export function append(file,event){
 const handle=openSync(file,'a+')
 try{
  // A line cut short by a crash must not swallow the next one.
  const text=readFileSync(file)
  writeSync(handle,(text.length&&text.at(-1)!==10?'\n':'')+JSON.stringify(event)+'\n')
  fsyncSync(handle)
 }finally{closeSync(handle)}
}
export const alive=pid=>{try{process.kill(pid,0);return true}catch(error){return error.code==='EPERM'}}
export function readRegister(file){
 const rows=[],byId=new Map();let opened=false
 for(const line of existsSync(file)?readFileSync(file,'utf8').split('\n').filter(Boolean):[]){
  let e
  // A damaged line may hide a request, so it counts as one, on every day.
  try{e=JSON.parse(line)}catch{rows.push({id:'damaged',neurons:damaged,settled:false});continue}
  if(e.type==='open')opened=true
  else if(e.type==='import'||e.type==='reserve'){
   // The same record is never counted twice.
   if(byId.has(e.id))continue
   const row={id:e.id,at:Date.parse(e.at),source:e.source,neurons:e.neurons,requests:e.requests||1,settled:e.type==='import'&&e.settled!==false,...e.mark?{mark:e.mark}:{}};rows.push(row);byId.set(e.id,row)
  }else if(byId.has(e.id)&&['settle','fail','void'].includes(e.type)){
   const row=byId.get(e.id)
   if(e.type==='settle')Object.assign(row,{neurons:e.neurons,settled:true})
   else if(e.type==='void')row.neurons=0
   else row.failed=true
   if(e.ids)row.ids=e.ids
  }else throw new BudgetStop('The register of Cloudflare has an unknown format')
 }
 return Object.assign(rows,{opened})
}
// What is left, by the calendar and by the last 24 hours.
export function usageAt(rows,now){
 const sum=list=>list.reduce((n,r)=>n+r.neurons,0),today=dayOf(now)
 // A time that cannot be read, or that lies ahead, always counts.
 const day=sum(rows.filter(r=>!Number.isFinite(r.at)||r.at>now||dayOf(r.at)===today)),last24=sum(rows.filter(r=>!Number.isFinite(r.at)||r.at>now-rolling))
 return {day,last24,used:Math.max(day,last24),left:Math.max(0,allowance-spare-Math.max(day,last24)),decides:last24>=day?'the last 24 hours':'the day in UTC'}
}
// A short lock around "read, decide, write", for checks that run side by side.
export function together(file,work){
 const lock=file+'.busy',until=Date.now()+5000
 mkdirSync(dirname(file),{recursive:true})
 for(;;){
  try{const h=openSync(lock,'wx');writeSync(h,String(process.pid));closeSync(h);break}
  catch(error){
   if(!['EEXIST','EPERM','EBUSY','EACCES'].includes(error.code))throw error
   // Left behind by a process that ended in the middle.
   try{const pid=Number(readFileSync(lock,'utf8'));if((pid&&!alive(pid)||!pid&&Date.now()-statSync(lock).mtimeMs>2000))unlinkSync(lock)}catch{/* Another process was faster. */}
   if(Date.now()>until)throw new BudgetStop('The register of Cloudflare is busy')
   Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,15)
  }
 }
 try{return work()}finally{try{unlinkSync(lock)}catch{/* Already gone. */}}
}
// A missing register would look like an unused allowance, so nothing starts then.
export function openUsage({source,file=usageFile(),clock=Date.now}){
 const rows=()=>{const list=readRegister(file);if(!list.opened)throw new BudgetStop('The register of Cloudflare is missing. Run node scripts/import-usage.mjs');return list}
 rows()
 return {
  file,now:()=>usageAt(rows(),clock()),
  // Written before the request leaves, at its highest possible price.
  admit(id,neurons){together(file,()=>{
   const u=usageAt(rows(),clock())
   if(neurons>u.left)throw new BudgetStop('Free allowance: '+Math.round(u.used)+' of '+allowance+' neurons used in '+u.decides+', '+spare+' are kept back')
   append(file,{type:'reserve',id,at:new Date(clock()).toISOString(),source,neurons})
  })},
  note(event){together(file,()=>append(file,event))}
 }
}
// Identifiers for a question to the provider. They stay in the local files.
export function traceOf(headers){
 const ids={}
 for(const [key,name] of [['ray','cf-ray'],['request','cf-ai-req-id']]){const v=headers?.get?.(name);if(v&&/^[\w-]{6,80}$/.test(v))ids[key]=v}
 return Object.keys(ids).length?ids:undefined
}
export const ledgerOf=source=>join(dirname(usageFile()),source+'.jsonl')
