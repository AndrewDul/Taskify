import {tr,groupLabel,localLabel} from './i18n'
import React,{useState} from 'react'
import {CalendarDays,Check,Clock3,Pencil,RefreshCw,X} from 'lucide-react'
import {windowFor,minutes,dateKey,finishAt,freeSlots,gbp,itemSchema,scheduled,shift,type Item,type Plan} from '../shared/planner'
import {itemIssue,overlaps,horizon} from '../shared/schedule'
import {describeEdit} from '../shared/draft'
import {primary,type Language} from '../shared/languages'
import {DurationPicker,formatDuration} from './duration'
type Props={p:Plan,items:Item[],update:(items:Item[])=>void,lang:Language,busy:boolean,onEditing:(b:boolean)=>void}
export function Drafts({p,items,update,lang,busy,onEditing}:Props){
 const [draft,set]=useState<Item>(),[message,show]=useState('')
 const pl=lang.code==='pl-PL',t=(a:string,b:string)=>localLabel(pl?a:b,b)
 const rest={...p,items:p.items.filter(a=>!items.some(b=>a.id===b.id))}
 function edit(i?:Item){set(i);onEditing(!!i);show('')}
 function commit(){
  if(!draft)return
  if(!draft.duration)return show(t('Sprawdź czas trwania.','Check the duration.'))
  const valid=itemSchema.safeParse(draft)
  if(!valid.success)return show(t('Sprawdź pola i termin.','Check the fields and the date.'))
  const issue=itemIssue(draft,p.items.find(i=>i.id===draft.id),new Date(),pl)
  if(issue)return show(issue)
  const next=rest.items.concat(items.filter(i=>i.id!==draft.id))
  if(draft.time&&(draft.after||next.some(i=>i.after===draft.id))){
   const bound=windowFor(next,draft,draft.date,p.rest||0)
   if(!bound||minutes(draft.time)<bound.start||minutes(draft.time)+draft.duration>bound.end)
    return show(t('Sprawdź kolejność zależnych zadań i przerwy.','Check task order and rest time.'))
  }
  update(items.map(i=>i.id===draft.id?valid.data:i));edit()
 }
 function move(i:Item){
  const next={...rest,items:rest.items.concat(items.filter(a=>a.id!==i.id))}
  const base=i.date<dateKey()?dateKey():i.date
  for(let day=i.date<base?0:1;day<=7;day++){
   const date=shift(base,day)
   if(i.end&&date>i.end||p.projects?.some(project=>project.steps.includes(i.id)&&date>project.due))break
   const bounds=windowFor(next.items,i,date,Math.max(p.rest||0,5))
   if(!bounds)continue
   const now=new Date()
   const from=date===dateKey(now)?now.getHours()*60+now.getMinutes()+1:0
   const time=freeSlots(next,date,Math.max(540,bounds.start,from),Math.min(bounds.end,1260),i.duration,1,5)[0]
   if(time){edit({...i,date,time});return}
  }
  show(t('Brak wolnych terminów w ciągu tygodnia.','No free slot in the next seven days.'))
 }
 return <div className="drafts">
  {items.map(i=>{
   const timed=scheduled(i)
   const end=timed&&(i.time||i.kind!=='Event'||i.duration!==30)&&i.duration>1?finishAt(i.date,i.time,i.duration):null
   const when=new Date(i.date+'T12:00').toLocaleDateString(lang.code,{weekday:'short',day:'numeric',month:'short',year:'numeric'})
   const saved=p.items.find(old=>old.id===i.id)
   const patch=(a:Partial<Item>)=>set(old=>old&&({...old,...a}))
   return <div className="draftCard" key={i.id}>
    <div className="line"><b className="grow" dir="auto">{i.title}</b>
     <button className="icon" disabled={busy||!!draft} aria-label={tr('Edit ')+i.title} title={t('Edytuj','Edit')} onClick={()=>edit(i)}><Pencil/></button>
     {timed&&i.repeat==='Once'&&!i.private&&['Task','Study','Event'].includes(i.kind)&&<button className="icon" disabled={!!draft||busy} title={t('Inny termin','Find another time')} aria-label={tr('Reschedule ')+i.title} onClick={()=>move(i)}><RefreshCw/></button>}
    </div>
    <div className="line wrap draftMeta"><CalendarDays/>{when}{i.time&&<><Clock3/>{i.time}{end&&'–'+end.time+(end.date!==i.date?t(' (+1 dzień)',' (+1 day)'):'')}</>}{timed&&(i.time||i.kind!=='Event'||i.duration!==30)&&i.duration>1&&' · '+formatDuration(i.duration,pl)}</div>
    <small>{[i.bill?t('Rachunek','Bill'):tr(i.kind),groupLabel(i.group),timed?tr(i.priority):'',i.repeat!=='Once'?tr(i.repeat):'',i.end?'→ '+i.end:'',i.remind?'🔔':'',i.value?gbp(i.value):''].filter(Boolean).join(' · ')}</small>
    {saved&&<small>{describeEdit(saved,i,pl).split(' · ').map(tr).join(' · ')}</small>}
    {i.kind==='Medication'&&i.notes&&<small>{t('Przedział','Window')} · {i.notes}</small>}
    {draft?.id===i.id&&<div className="fields draftFields">
     <label className="wide">{t('Tytuł','Title')}<input value={draft.title} maxLength={160} onChange={e=>patch({title:e.target.value})}/></label>
     <label>{t('Data','Date')}<input type="date" value={draft.date} onChange={e=>patch({date:e.target.value})}/></label>
     {timed&&<label>{t('Priorytet','Priority')}<select value={draft.priority} onChange={e=>patch({priority:e.target.value as Item['priority']})}>{['High','Medium','Low'].map(v=><option key={v} value={v}>{tr(v)}</option>)}</select></label>}
     {(i.bill||i.kind==='Alarm'||i.kind==='Medication')?<label>{t('Godzina','Time')}<input type="time" value={draft.time} onChange={e=>patch({time:e.target.value})}/></label>
      :timed&&<DurationPicker pl={pl} initial={draft.duration} date={draft.date} time={draft.time} required={draft.remind}
        onTime={time=>patch({time})} onChange={duration=>patch({duration})}/>}
     {!timed&&!i.objective&&<label>GBP<input type="number" step=".01" min="0" defaultValue={draft.value/100} onChange={e=>patch({value:Math.round(+e.target.value*100)})}/></label>}
     <label>{t('Grupa','Group')}<select value={draft.group} onChange={e=>patch({group:e.target.value})}>{[...new Set([...p.groups,i.group])].map(g=><option key={g}>{g}</option>)}</select></label>
     {i.bill&&<>
      <label>{t('Częstotliwość','Frequency')}<select value={draft.repeat} onChange={e=>patch({repeat:e.target.value as Item['repeat'],end:''})}>
       <option value="Once">{t('Jednorazowo','Once')}</option>
       <option value="Weekly">{t('Co tydzień','Weekly')}</option>
       <option value="Monthly">{t('Co miesiąc','Monthly')}</option>
      </select></label>
      {draft.repeat!=='Once'&&<label>{t('Ostatni termin','Last due date')}<input type="date" value={draft.end} min={draft.date} onChange={e=>patch({end:e.target.value})}/></label>}
     </>}
     {i.kind==='Goal'&&draft.remind&&<label>{t('Godzina','Time')}<input type="time" required value={draft.time} onChange={e=>patch({time:e.target.value})}/></label>}
     {i.kind==='Goal'&&<label className="line"><input type="checkbox" checked={draft.remind} onChange={e=>patch({remind:e.target.checked,time:e.target.checked?'09:00':''})}/>{t('Przypomnienie','Reminder')}</label>}
     {(timed||i.bill)&&<label className="line"><input type="checkbox" checked={draft.remind} onChange={e=>patch({remind:e.target.checked})}/>{t('Przypomnienie','Reminder')}</label>}
     <div className="line wide wrap"><button className="soft" onClick={commit}><Check/>{t('Zmień szkic','Update draft')}</button>
      <button className="link" onClick={()=>edit()}><X/>{primary(lang.cancel)}</button></div>
    </div>}
   </div>
  })}
  {overlaps(p,items)&&<small className="late">{t('Terminy się nakładają. Serie sprawdzono przez '+horizon+' dni.','Times overlap. Repeating schedules checked for '+horizon+' days.')}</small>}
  {message&&<small role="alert">{message}</small>}
 </div>
}
