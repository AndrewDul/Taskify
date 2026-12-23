import {tr} from './i18n'
import React,{useState} from 'react'
import {done,formatDay,gbp,onDay,report,shift,type Plan} from '../shared/planner'
import {layoutOf} from '../shared/workspace'

import {Balance} from './balance'
export function Insights({p,today,change,check}:React.ComponentProps<typeof Balance>){
 const [length,setLength]=useState(7)
 const finance=layoutOf(p).sections.includes('Finance')
 const days=Array.from({length},(_,index)=>{
  const date=shift(today,index-length+1),schedule=onDay(p,date).filter(i=>!i.private&&i.kind!=='Medication')
  const checked=schedule.filter(i=>done(i,date))
  const study=checked.filter(i=>i.kind==='Study').reduce((n,i)=>n+(i.pattern?.actual??i.duration),0)
  return {date,checked:checked.length,total:schedule.length,study,focus:p.focus[date]||0}
 })
 const total=(field:'study'|'focus'|'checked'|'total')=>days.reduce((n,d)=>n+d[field],0)
 const stats=report(p,today)
 const goals=p.items.filter(i=>i.kind==='Goal'&&!i.objective&&!i.private)
 const saved=goals.reduce((n,i)=>n+i.saved,0),target=goals.reduce((n,i)=>n+i.value,0)
 const max=Math.max(1,...days.map(d=>d.total))
 return <div className="stack"><section className="panel full">
  <div className="line wrap"><h2>{tr("Activity")}</h2><div className="grow"/><div className="segment">{[7,14,30].map(n=><button className={length===n?'chosen':''} key={n} onClick={()=>setLength(n)}>{n} {tr("days")}</button>)}</div></div>
  <div className="numbers">{[['Completed',total('checked')+' / '+total('total')],['Study',total('study')+' min'],[tr('Focus timer'),total('focus')+' min'],[tr('Active days'),days.filter(d=>d.checked||d.focus).length]].map(([label,value])=><div key={label}><small>{tr(String(label))}</small><b>{value}</b></div>)}</div>
  <small>{tr("Study uses actual minutes when recorded, otherwise the length of completed sessions. Timer minutes are separate. Private reminders are excluded.")}</small>
 </section>
 <section className="panel full"><h2>{tr("Completion by day")}</h2>
  {days.slice().reverse().map(d=><div key={d.date} className="activityBar"><span>{formatDay(d.date)}</span><div style={{width:100*d.total/max+'%'}}><i style={{width:100*d.checked/Math.max(1,d.total)+'%'}}/></div><small>{d.checked} / {d.total}</small></div>)}
 </section>
 <Balance p={p} today={today} change={change} check={check}/>
 {finance&&<section className="panel full"><h2>{formatDay(today,{month:'long'})} {tr("spending")}</h2>
  <div className="numbers">{[['Purchases',stats.spent],[tr('Named bills'),stats.billed],[tr('Unpaid'),stats.unpaid],['Remaining',stats.free]].map(([label,v])=><div key={label}><small>{tr(String(label))}</small><b>{gbp(+v)}</b></div>)}</div>
  {!!target&&<p>{tr("Savings goals ·")} {gbp(saved)} / {gbp(target)} · {Math.round(100*saved/target)}%</p>}
  <small>{tr("Net transfers to savings goals ·")} {gbp(stats.transferred)}</small>
 </section>}</div>
}
