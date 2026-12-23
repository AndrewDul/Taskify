import {tr,uiLanguage} from './i18n'
import React,{useState} from 'react'
import {balance,feelings,periods,type Period} from '../shared/wellbeing'
import {type Plan} from '../shared/planner'
import {confirmAction} from './questions'
export function Balance({p,today,change,check}:{p:Plan,today:string,change:(next:Plan)=>Promise<boolean>,check:()=>void}){
 const [period,select]=useState<Period>('Day')
 const {entries,averages,start}=balance(p,today,period)
 return <section className="panel full stack">
  <div className="line wrap"><h2>{tr("Wellbeing")}</h2><button className="soft" onClick={check}>{tr("New check-in")}</button></div>
  <div className="line wrap"><div className="segment">{periods.map(k=><button className={k===period?'chosen':''} key={k} onClick={()=>select(k)}>{tr(k)}</button>)}</div></div>
  <small>{start} – {today} · {entries.length} {tr("check-ins. Averages use answered questions only.")}</small>
  {averages.map(a=><div key={a.key} className="activityBar"><span>{feelings[a.key][uiLanguage==='pl'?1:0]}</span><div style={{width:'100%'}}><i style={{width:a.mean*10+'%'}}/></div><small>{a.mean}/10 ({a.count})</small></div>)}
  <label className="switch">{tr("Daily check-in request")}<input type="checkbox" checked={!p.muteCheck} onChange={()=>void change({...p,muteCheck:!p.muteCheck})}/></label>
  {!!entries.length&&<details><summary>{tr("Responses")}</summary>{entries.slice().reverse().map(c=><div className="memoryRow" key={c.id}>
    <span>{c.day} · {c.time}<small>{Object.entries(c.scores).map(([k,v])=>feelings[k as keyof typeof feelings][uiLanguage==='pl'?1:0]+' '+v).join(' · ')}</small></span>
    <button className="link" onClick={async()=>{if(await confirmAction('Delete this check-in?','Delete'))await change({...p,checkins:p.checkins?.filter(x=>x.id!==c.id)})}}>{tr("Remove")}</button>
  </div>)}</details>}
  {!!p.checkins?.length&&<button className="link danger" onClick={async()=>{if(await confirmAction('Erase all saved wellbeing responses?','Erase history'))await change({...p,checkins:[]})}}>{tr("Erase wellbeing history")}</button>}
 </section>
}
