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
  const raw=await askText((direction===1?'Deposit into ':'Withdraw from ')+goal.title+' (£)','','Review')
  if(raw===null)return
  const amount=pounds(raw)
  if(!amount)return notify('Enter a positive amount in pounds, with at most two decimal places.')
  try{
   const next=transfer(goal,direction*amount)
   if(await confirmAction('Change savings from '+gbp(goal.saved)+' to '+gbp(next.saved)+'? This also updates the remaining monthly budget.','Confirm transfer'))await save(next)
  }catch(e){notify((e as Error).message)}
 }
 async function link(item:Item,remove=false){
  const links=goal.links||[]
  if(await confirmAction((remove?'Unlink ':'Link ')+item.title+' · '+item.group+' — '+goal.title+'?',remove?'Unlink':'Link task'))
   await save({...goal,links:remove?links.filter(x=>x!==item.id):[...links,item.id]})
 }
 return <div className="stack">
  {!goal.objective&&<div className="line wrap">
   <small>{goal.saved>=goal.value?'Reached · surplus '+gbp(goal.saved-goal.value):gbp(goal.value-goal.saved)+' left'}</small>
   <button className="soft" onClick={()=>funds(1)}>Deposit</button>
   <button className="link" disabled={!goal.saved} onClick={()=>funds(-1)}>Withdraw</button>
   {!!goal.deposits?.length&&<details><summary>Transfers</summary>{goal.deposits.map((d,index)=><p key={index}>{d.date} · {gbp(d.amount)}</p>)}</details>}
  </div>}
  <details><summary>Linked tasks · {completed} / {linked.length} complete{matches.length?' · '+matches.length+' suggested':''}</summary>
   {linked.map(i=><div key={i.id} className="line"><button className="link" onClick={()=>open(i)}>{done(i,listDate(i,dateKey()))?'✓ ':''}{i.group} · {i.title}</button><button className="link" onClick={()=>link(i,true)}>Unlink</button></div>)}
   {matches.map(i=><button key={i.id} className="soft" onClick={()=>link(i)}>Link {i.group} · {i.title}</button>)}
   <select aria-label={'Link to '+goal.title} value="" onChange={e=>{const item=choices.find(i=>i.id===e.target.value);if(item)void link(item)}}>
    <option value="">Choose a task from any group</option>{choices.map(i=><option value={i.id} key={i.id}>{i.group} · {i.title}</option>)}
   </select>
  </details>
 </div>
}
