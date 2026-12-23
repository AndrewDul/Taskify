import {tr,groupLabel} from './i18n'
import React from 'react'
import {dateKey,done,gbp,listDate,type Item,type Plan} from '../shared/planner'
import {goalMatches,pounds,transfer} from '../shared/finance'
import {askText,confirmAction} from './questions'

export function GoalProgress({p,goal,save,notify,open}:{p:Plan,goal:Item,save:(i:Item)=>Promise<boolean>,notify:(s:string)=>void,open:(i:Item)=>void}){
 const linked=p.items.filter(i=>goal.links?.includes(i.id))
 const matches=goalMatches(p,goal)
 const choices=p.items.filter(i=>['Study','Task','Event','Habit'].includes(i.kind)&&!i.private&&!linked.includes(i))
 const completed=linked.filter(i=>done(i,listDate(i,dateKey()))).length
 async function funds(direction:number){
  const raw=await askText((direction===1?tr('Deposit into '):tr('Withdraw from '))+goal.title+' (£)','','Review')
  if(raw===null)return
  const amount=pounds(raw)
  if(!amount)return notify(tr('Enter a positive amount in pounds, with at most two decimal places.'))
  try{
   const next=transfer(goal,direction*amount)
   if(await confirmAction(tr('Change savings from ')+gbp(goal.saved)+' to '+gbp(next.saved)+tr('? This also updates the remaining monthly budget.'),tr('Confirm transfer')))await save(next)
  }catch(e){notify((e as Error).message)}
 }
 async function link(item:Item,remove=false){
  const links=goal.links||[]
  if(await confirmAction((remove?'Unlink ':'Link ')+item.title+' · '+item.group+' — '+goal.title+'?',remove?'Unlink':tr('Link task')))
   await save({...goal,links:remove?links.filter(x=>x!==item.id):[...links,item.id]})
 }
 return <div className="stack">
  {!goal.objective&&<div className="line wrap">
   <small>{goal.saved>=goal.value?'Reached · surplus '+gbp(goal.saved-goal.value):gbp(goal.value-goal.saved)+' left'}</small>
   <button className="soft" onClick={()=>funds(1)}>{tr("Deposit")}</button>
   <button className="link" disabled={!goal.saved} onClick={()=>funds(-1)}>{tr("Withdraw")}</button>
   {!!goal.deposits?.length&&<details><summary>{tr("Transfers")}</summary>{goal.deposits.map((d,index)=><p key={index}>{d.date} · {gbp(d.amount)}</p>)}</details>}
  </div>}
  <details><summary>{tr("Linked tasks ·")} {completed} / {linked.length} {tr("complete")}{matches.length?' · '+matches.length+' suggested':''}</summary>
   {linked.map(i=><div key={i.id} className="line"><button className="link" onClick={()=>open(i)}>{done(i,listDate(i,dateKey()))?'✓ ':''}{groupLabel(i.group)} · {i.title}</button><button className="link" onClick={()=>link(i,true)}>{tr("Unlink")}</button></div>)}
   {matches.map(i=><button key={i.id} className="soft" onClick={()=>link(i)}>{tr("Link")} {groupLabel(i.group)} · {i.title}</button>)}
   <select aria-label={tr('Link to ')+goal.title} value="" onChange={e=>{const item=choices.find(i=>i.id===e.target.value);if(item)void link(item)}}>
    <option value="">{tr("Choose a task from any group")}</option>{choices.map(i=><option value={i.id} key={i.id}>{groupLabel(i.group)} · {i.title}</option>)}
   </select>
  </details>
 </div>
}
