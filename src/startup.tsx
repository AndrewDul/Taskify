import {tr} from './i18n'
import React,{useEffect,useState} from 'react'
import {planSchema,type Plan} from '../shared/planner'
import {api,bindSession,download,standalone} from './device'
import {readGuest,restoreGuest,PlanConflict,type Guest} from './guest'
import {Dialog} from './editor'
import {confirmAction} from './questions'
import {ReplyOrb} from './neural'

type Session={session:string;mailConfigured?:boolean;mailEnabled?:boolean;email?:string;admin?:boolean;pub?:string;rev?:number;ai?:boolean;plan?:Plan}
export type Workspace={user:Session,initial:Plan,guest?:Guest}
type Problem={message:string,damaged?:string}
function loadWorkspace(user:Session):Workspace|Problem{
 try{
  if(user.email){
   if(!user.session||user.session==='guest'||!Number.isSafeInteger(user.rev))throw Error()
   return {user,initial:planSchema.parse(user.plan)}
  }
  if(user.session!=='guest'||user.plan)throw Error()
  const guest=readGuest(localStorage)
  return {user,guest,initial:guest.plan}
 }catch{
  if(!user.email&&user.session==='guest'){
   try{
    const damaged=localStorage.getItem('guest')
    if(damaged!==null)return {message:tr('Your guest plan could not be read. The original is untouched. Restore a valid Taskify export or download the original for recovery.'),damaged}
   }catch{}
  }
  return {message:tr('Could not read this workspace. Check your storage and local server. Saving is disabled.')}
 }
}
function Recovery({problem}:{problem:Problem}){
 const [error,show]=useState('')
 const raw=problem.damaged
 return <Dialog title={tr("Open your planner")} close={()=>location.reload()}><div className="stack">
  <p role="alert">{problem.message}</p>
  {raw!==undefined&&<>
   <button className="soft" onClick={()=>download('taskify-recovery.json','application/json',raw)}>{tr("Download original · unencrypted")}</button>
   <label>{tr("Restore a guest plan")}<input type="file" accept=".json" onChange={async e=>{
    const file=e.target.files?.[0]
    e.target.value=''
    if(!file||!await confirmAction(tr('Restore this export as your guest plan? A local copy of the unreadable original will be kept.'),'Restore'))return
    try{await restoreGuest(localStorage,raw,await file.text());location.reload()}
    catch(err){show(err instanceof PlanConflict?err.message:tr('Could not restore. Check the export and available space.'))}
   }}/></label>
  </>}
  {error&&<small role="alert">{error}</small>}
  <button className="white" onClick={()=>location.reload()}>{tr("Reload Taskify")}</button>
 </div></Dialog>
}
export function Startup({planner:Planner}:{planner:React.ComponentType<Workspace>}){
 const [state,set]=useState<Workspace|Problem|undefined>(()=>standalone?loadWorkspace({session:'guest'}):undefined)
 useEffect(()=>{
  if(standalone)return
  let active=true
  const changed=()=>{active=false;set({message:tr('The account changed or your session ended. Reload to open the current workspace.')})}
  const check=()=>{if(active&&!document.hidden)void api('session').catch(()=>{})}
  const storage=(e:StorageEvent)=>{if(e.key==='taskify-session')check()}
  window.addEventListener('taskify-session-changed',changed)
  api('me').then(user=>{
   if(!active)return
   const workspace=loadWorkspace(user)
   if('user' in workspace){
    bindSession(user.session)
    window.addEventListener('focus',check)
    window.addEventListener('pageshow',check)
    window.addEventListener('storage',storage)
    document.addEventListener('visibilitychange',check)
   }
   set(workspace)
  }).catch(()=>{if(active)set({message:tr('Could not verify the local session. Start the Taskify server and reload. Your plan has not been replaced.')})})
  return ()=>{
   active=false
   window.removeEventListener('taskify-session-changed',changed)
   window.removeEventListener('focus',check)
   window.removeEventListener('pageshow',check)
   window.removeEventListener('storage',storage)
   document.removeEventListener('visibilitychange',check)
  }
 },[])
 if(!state)return <div className="loading"><ReplyOrb phase="thinking"/> {tr("Opening Taskify")}</div>
 return 'message' in state?<Recovery problem={state}/>:<Planner {...state}/>
}

export function Conflict({plan,close}:{plan:Plan,close:()=>void}){
 return <Dialog title={tr("A newer plan is available")} close={close}><div className="stack">
  <p role="alert">{tr("Your edit was not saved. Keep editing to review it, or download your proposed plan before reloading. Reloading discards unsaved changes.")}</p>
  <button className="soft" onClick={()=>download('taskify-proposed.json','application/json',JSON.stringify(plan,null,2))}>{tr("Download proposed plan · unencrypted")}</button>
  <button className="soft" onClick={close}>{tr("Keep editing")}</button>
  <button className="white" onClick={()=>location.reload()}>{tr("Reload latest plan")}</button>
 </div></Dialog>
}
