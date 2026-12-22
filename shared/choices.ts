import {dateKey,minutes,shift,type Plan} from './planner.ts'
import {activeMemory,eligible,preferredTime} from './memory.ts'
import type {Change,Reply} from './tasky.ts'

type Choice=NonNullable<Plan['planChoices']>[number]
const recent=(p:Plan,day:string)=>{
 const start=shift(day,-89)
 return (p.planChoices||[]).filter(row=>row.day>=start&&row.day<=day)
}
function period(time:string):Choice['period']|undefined{
 const at=minutes(time)
 if(at>=300&&at<1320)return at<720?'morning':at<1020?'afternoon':'evening'
}
// A cancellation says nothing about the reason. Count one decision per
// unambiguous draft and never store its title, exact time or identifier.
export function recordChoice(p:Plan,c:Change,accepted:boolean,day=dateKey()):Plan{
 if(!p.learnPatterns||!p.planChoices||!c.items?.length||c.memory||c.project||c.remove||c.budget||c.grantHealth)return p
 const {time,kind}=c.items[0],slot=period(time)
 if(!slot||kind!=='Task'&&kind!=='Study')return p
 if(c.items.some(i=>!eligible(i)||i.kind!==kind||period(i.time)!==slot||i.date<day||i.checks.length||p.items.some(old=>old.id===i.id)))return p
 const row:Choice={day,kind,period:slot,accepted}
 return {...p,planChoices:[...recent(p,day).slice(-39),row]}
}
export function choiceReport(p:Plan,day:string,pl:boolean):Reply{
 const t=(a:string,b:string)=>pl?a:b
 if(!p.learnPatterns||!p.planChoices)return {text:t('Żeby uwzględniać decyzje, powiedz „Włącz analizę zadań” i potwierdź.','Say “Enable planning patterns” and confirm to include draft choices.')}
 const rows=recent(p,day)
 const yes=rows.filter(row=>row.accepted).length
 const summary=t('Przyjęte propozycje — ','Accepted drafts — ')+yes+t(', odrzucone — ',', declined — ')+(rows.length-yes)+'. '
 for(const kind of ['Study','Task'] as const){
  const study=kind==='Study'
  if(preferredTime(activeMemory(p,day),study?'study':'work'))continue
  const sample=rows.filter(r=>r.kind===kind).slice(-12)
  if(sample.length<3)continue
  for(const slot of ['morning','afternoon','evening'] as const){
   const positives=sample.filter(r=>r.period===slot&&r.accepted).length
   const negatives=sample.filter(r=>r.period===slot&&!r.accepted).length
   const competing=sample.filter(r=>r.period!==slot&&r.accepted).length
   if(positives<2||positives-negatives-competing<2)continue
   const when=slot==='morning'?t('rano','in the morning'):slot==='afternoon'?t('po południu','in the afternoon'):t('wieczorem','in the evening')
   const memory=(study?t('Wolę się uczyć ','I prefer to study '):t('Wolę pracować ','I prefer to work '))+when+'.'
   const label=study?t('naukę','study'):t('zadania','tasks')
   return {text:summary+t('Czy zwykle planować ','Should I usually plan ')+label+' '+when+'?',change:{memory}}
  }
 }
 return {text:summary+t('Nie mam podstaw do zaproponowania nowej preferencji.','I have no clear reason to suggest a new preference.')}
}
