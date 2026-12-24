import {tr} from './i18n.ts'
import {empty,id,planSchema,sample,type Plan} from '../shared/planner.ts'
import {entryIssue} from '../shared/schedule.ts'

export class PlanConflict extends Error {
 constructor(){super(tr('Another tab saved this plan. Your changes have not been saved.'))}
}

type Store=Pick<Storage,'getItem'|'setItem'>
type Exclusive=(write:()=>void)=>Promise<void>
export type Guest={raw:string|null,plan:Plan,demo:boolean}

export function readGuest(store:Store):Guest{
 const raw=store.getItem('guest')
 const demo=store.getItem('started')!=='yes'
 if(raw===null)return {raw,demo,plan:demo?sample():empty()}
 const value=JSON.parse(raw)
 const plan=planSchema.parse(value)
 return {raw,plan,demo:value.guestDemo===false?false:demo}
}

// Serialise the comparison and write across tabs. Older web views may only
// support IndexedDB. A read/write transaction on one store queues the writers.
async function exclusive(write:()=>void){
 if(navigator.locks)return navigator.locks.request('taskify-guest',write)
 if(typeof indexedDB==='undefined')throw Error(tr('Safe storage is unavailable in this browser.'))
 return new Promise<void>((resolve,reject)=>{
  const open=indexedDB.open('taskify-write-lock',1)
  open.onupgradeneeded=()=>open.result.createObjectStore('lock')
  open.onerror=()=>reject(open.error)
  open.onsuccess=()=>{
   const db=open.result
   const tx=db.transaction('lock','readwrite')
   tx.oncomplete=()=>{db.close();resolve()}
   tx.onabort=()=>{db.close();reject(tx.error)}
   tx.objectStore('lock').get('guest').onsuccess=()=>{
    try{write()}catch(error){reject(error);tx.abort()}
   }
  }
 })
}

export async function saveGuest(store:Store,base:Pick<Guest,'raw'|'demo'>,plan:Plan,lock:Exclusive=exclusive){
 const checked=planSchema.parse(plan)
 // Keep the original plan shape readable by older versions. A new stamp
 // distinguishes a later undo from the original snapshot.
 const raw=JSON.stringify({...checked,guestRevision:id(),guestDemo:base.demo})
 await lock(()=>{
  if(store.getItem('guest')!==base.raw)throw new PlanConflict()
  store.setItem('guest',raw)
 })
 // Return what the browser really holds, not what was meant to be written.
 const kept=store.getItem('guest')
 if(kept!==raw)throw kept===base.raw?Error(tr('The save could not be confirmed. Reload to check your plan.')):new PlanConflict()
 return {raw,plan:planSchema.parse(JSON.parse(kept)),demo:base.demo}
}

export async function restoreGuest(store:Store,damaged:string,file:string,lock:Exclusive=exclusive){
 const plan=planSchema.parse(JSON.parse(file))
 const ids=new Set(plan.items.map(i=>i.id))
 const missing=(key:string)=>!ids.has(key)
 const broken=tr('The backup refers to entries that are missing.')
 if(plan.lastTasks?.some(missing)||plan.projects?.some(p=>p.steps.some(missing)))throw Error(broken)
 for(const item of plan.items){
  const issue=entryIssue(item)
  if(issue)throw Error(issue)
  if(item.links?.some(missing)||item.purchase&&missing(item.purchase))throw Error(broken)
 }
 return saveGuest(store,{raw:damaged,demo:false},plan,write=>lock(()=>{
  if(store.getItem('guest')!==damaged)throw new PlanConflict()
  // A full disk must leave the original in place.
  const backup='taskify-recovery-'+id()
  store.setItem(backup,damaged)
  try{write()}catch(error){
   // Avoid filling the remaining quota with duplicate copies on every retry.
   if(store.getItem('guest')===damaged&&'removeItem' in store&&typeof store.removeItem==='function')store.removeItem(backup)
   throw error
  }
 }))
}
