import {tr,groupLabel,uiLanguage} from './i18n'
import {askText,confirmAction} from './questions'
import {PhoneAlarm} from './phone-alarm'
import React,{useState} from 'react'
import {AlarmClock,Bell,CalendarPlus,Check,Download,Trash2,X} from 'lucide-react'
import {itemIssue} from '../shared/schedule'
import {gbp,correctDate,done,Item,itemSchema,kinds,Plan,scheduled} from '../shared/planner'
import {DurationPicker} from './duration'
import {calendar,native,sendDevice} from './device'
import {eligible} from '../shared/memory'
export function Dialog({title,close,children,inline}:{inline?:boolean,title:string,close:()=>void,children:React.ReactNode}){
 return <div className="shade" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}><section className="popup" role={inline?'region':'dialog'} aria-label={title} aria-modal={inline?undefined:true}><div className="popupTitle"><h2>{title}</h2><button className="icon" aria-label={tr("Close")} onClick={close}><X/></button></div>{children}</section></div>
}
export function Amount({label,v,set}:{label:string,v:number,set:(n:number)=>void}){
 return <label>{tr(label)} (£)<input type="number" step=".01" min="0" max="100000000" defaultValue={v?v/100:''} placeholder="0.00" onChange={e=>set(Math.round(+e.target.value*100))}/></label>
}
export function Editor({inline,occurrence,initial,p,close,save,remove,notify,settings}:{inline?:boolean;occurrence?:boolean;initial:Item;p:Plan;close:()=>void;save:(i:Item)=>Promise<boolean>;remove:()=>void;notify:(msg:string)=>void;settings:()=>void}){
 const [i,edit]=useState(initial),[err,error]=useState(''),[busy,wait]=useState(false)
 const canRecord=(item:Item)=>p.learnPatterns&&eligible(item)&&done(item,item.date)
 const set=(v:Partial<Item>)=>edit(o=>{
  const next=correctDate(o,{...o,...v})
  if(next.pattern?.actual===0&&!canRecord(next))next.pattern=initial.pattern
  return next
 })
 const old=occurrence||p.items.some(x=>x.id===i.id)
 async function dismiss(){
  if(JSON.stringify(initial)===JSON.stringify(i)||await confirmAction(tr('Discard your unsaved changes?'),tr('Discard')))close()
 }
 const linked=i.kind==='Shopping'?p.items.find(x=>x.purchase===i.id):p.items.find(x=>x.id===i.purchase)
 const timed=scheduled(i),forceTime=['Alarm','Medication'].includes(i.kind),med=i.kind==='Medication'
 const validate=()=>{
  if(med&&!p.health)return tr('Enable private reminders first.')
  const problem=itemIssue(i,p.items.find(old=>old.id===i.id))
  if(problem)return problem
  if(!itemSchema.safeParse(i).success)return tr('Check the title, time and repeat dates.')
  return ''
 }
 const check=()=>{
  if(!i.duration||i.pattern?.actual===0)return false
  const v=validate();error(v);return !v
 }
 return <Dialog inline={inline} title={uiLanguage!=='en'?tr(old?'Edit':'Add')+' · '+tr(i.bill?'Bill':i.kind):(old?'Edit ':'New ')+(i.bill?'bill':i.kind.toLowerCase())} close={dismiss}><form className="fields" onSubmit={async e=>{e.preventDefault();if(!check())return;wait(true);if(await save(i))close();else wait(false)}}>
 <label className="wide">{tr("Title")}<input autoFocus placeholder={i.kind==='Alarm'?tr('Wake up'):tr('What would you like to do?')} value={i.title} required maxLength={160} onChange={e=>set({title:e.target.value})}/></label>
 {!i.bill&&<label>{tr("Type")}<select disabled={!!i.deposits?.length||!!i.links?.length||!!linked||!!i.objective} value={i.kind} onChange={e=>{const kind=e.target.value as Item['kind'];set({kind,ring:undefined,repeat:kind==='Habit'?'Daily':'Once',remind:['Alarm','Medication'].includes(kind),end:'',checks:[],time:kind==='Alarm'?'07:00':kind==='Medication'?'08:00':i.time,duration:['Alarm','Medication'].includes(kind)?1:30})}}>{kinds.map(k=><option key={k} value={k}>{tr(k)}</option>)}</select></label>}
 <label>{tr("Group")}<select value={i.group} onChange={async e=>{if(e.target.value===''){const g=(await askText(tr('New group name'),'',tr('Create group')))?.trim();if(g&&g.length<=42)set({group:p.groups.find(n=>n.toLowerCase()===g.toLowerCase())||g})}else set({group:e.target.value})}}>{[...new Set([...p.groups,i.group])].map(g=><option key={g} value={g}>{groupLabel(g)}</option>)}<option value="">{tr("+ New group")}</option></select></label>
 <label>{i.bill?tr('First due date'):i.kind==='Goal'?tr('Target date'):tr('Date')}<input type="date" value={i.date} required onChange={e=>set({date:e.target.value})}/></label>
 {timed?<>{forceTime&&<label>{tr("Time")}<input type="time" required value={i.time} onChange={e=>set({time:e.target.value})}/></label>}
 <label>{tr("Priority")}<select value={i.priority} onChange={e=>set({priority:e.target.value as Item['priority']})}>{['High','Medium','Low'].map(v=><option key={v} value={v}>{tr(v)}</option>)}</select></label>
 {!forceTime&&<DurationPicker pl={uiLanguage==='pl'} key={i.kind} initial={i.duration} date={i.date} time={i.time} required={i.remind}
  onTime={time=>set({time})} onChange={duration=>set({duration})}/>}
 {canRecord(i)&&<DurationPicker pl={uiLanguage==='pl'} actual initial={i.pattern?.actual}
  onChange={actual=>set({pattern:{...i.pattern,actual}})}/>}
 <label>{tr("Repeat")}<select value={i.repeat} onChange={e=>set({repeat:e.target.value as Item['repeat'],end:''})}>{['Once','Daily','Weekdays','Weekly','Monthly'].map(v=><option key={v} value={v}>{tr(v)}</option>)}</select></label>
 {i.repeat!=='Once'&&<label>{tr("Repeat until")}<input type="date" min={i.date} value={i.end} onChange={e=>set({end:e.target.value})}/></label>}
 <label className="wide switch"><Bell/> {forceTime?tr('Schedule alert'):tr('Remind me at start')}<input type="checkbox" checked={i.remind} onChange={e=>set({remind:e.target.checked})}/></label>
 {native&&i.remind&&i.kind!=='Alarm'&&<label className="wide switch">{tr("Request a ringing alarm")}<input type="checkbox" checked={!!i.ring} onChange={e=>set({ring:e.target.checked?true:undefined})}/></label>}
 {(med||i.remind)&&<div className="wide hint">{med?tr('Use your own schedule. Notifications hide the name. Never rely on web push alone for a time-critical medicine. '):''}{native?tr('Allow phone alerts in Settings.'):tr('Browser reminders need permission. A web reminder cannot guarantee a wake-up alarm.')} <button type="button" className="link" onClick={settings}>{tr("Settings")}</button></div>}
 </>:<>
 {i.kind==='Goal'&&!i.deposits?.length&&<label className="wide switch">{tr("Goal without a savings target")}<input type="checkbox" checked={!!i.objective} onChange={e=>set({objective:e.target.checked?true:undefined,value:0,saved:0})}/></label>}
 {!i.objective&&<Amount label={i.kind==='Goal'?tr('Target amount'):tr('Amount')} v={i.value} set={value=>set({value})}/>}
 {i.kind==='Goal'&&<>
  {!i.objective&&(i.deposits?.length?<small>{tr("Saved")} {gbp(i.saved)} {tr("· Use Deposit or Withdraw in Goals.")}</small>:<Amount label="Already saved" v={i.saved} set={saved=>set({saved})}/>)}
  <label className="switch">{tr("Target reminder")}<input type="checkbox" checked={i.remind} onChange={e=>set({remind:e.target.checked,time:e.target.checked?'09:00':''})}/></label>
  {i.remind&&<label>{tr("Reminder time")}<input required type="time" value={i.time} onChange={e=>set({time:e.target.value})}/></label>}
 </>}
 {linked&&<small className="wide">{tr("Linked")} {linked.kind} · {linked.title} · {gbp(linked.value)}{tr(". Edit the recorded cost in Finance. Reopening a purchase keeps this expense.")}</small>}
 </>}
 {i.bill&&<>
  <label>{tr("Frequency")}<select disabled={occurrence&&initial.repeat==='Once'} value={i.repeat} onChange={e=>set({repeat:e.target.value as Item['repeat'],end:''})}>{['Once','Weekly','Monthly'].map(k=><option key={k} value={k}>{tr(k)}</option>)}</select></label>
  {i.repeat!=='Once'&&<label>{tr("Last due date (optional)")}<input type="date" min={i.date} value={i.end} onChange={e=>set({end:e.target.value})}/></label>}
  <label className="switch"><Bell/> {tr("Due date reminder")}<input type="checkbox" checked={i.remind} onChange={e=>set({remind:e.target.checked,time:e.target.checked?'09:00':''})}/></label>
  {i.remind&&<label>{tr("Reminder time")}<input required type="time" value={i.time} onChange={e=>set({time:e.target.value})}/></label>}
  <div className="wide hint">{old&&!occurrence?tr('Editing changes the whole series. For a new rate, end this series and add a new bill. '):''}{tr("Monthly bills use the last day of shorter months. Exclude this amount from other fixed costs.")} {i.remind&&tr('Enable device alerts in Settings for a notification.')}</div>
 </>}
 <label className="wide">{tr("Notes")}<textarea rows={2} placeholder={tr("Optional details")} maxLength={1200} value={i.notes} onChange={e=>set({notes:e.target.value})}/></label>
 {i.private&&<small className="wide">{tr("Private routine · excluded from AI context and calendar sharing.")}</small>}
 {timed&&!i.private&&!med&&<div className="wide line wrap">
 <button className="soft" type="button" onClick={()=>{if(check())calendar(i,'google')}}><CalendarPlus/>{native?tr('Phone calendar'):tr('Google Calendar')}</button>
 {!native&&<button type="button" className="soft" onClick={()=>{if(check())calendar(i,'ics')}}><Download/> {tr("Export .ics")}</button>}
 {i.kind==='Alarm'&&native==='Android'&&<button className="soft" type="button" onClick={()=>{if(check())sendDevice('clock',i.time)}}><AlarmClock/>{tr("Open Clock")}</button>}
 {i.kind==='Alarm'&&<PhoneAlarm key={i.date+i.time+i.repeat} item={i} check={check}/>}
 <small>{tr("Calendar export creates a separate copy")}{!i.time?tr(' at ')+'09:00':''}{tr(". Save changes here too.")}</small>
 </div>}
 {err&&<p role="alert" className="wide warn">{err}</p>}<div className="wide line bottom">{old&&<button type="button" className="icon danger" onClick={remove} aria-label={tr("Delete item")}><Trash2/></button>}<span className="grow"/><button type="button" className="soft" onClick={close}>{tr("Cancel")}</button><button type="submit" className="white" disabled={busy}><Check/>{old?tr('Save changes'):tr('Save')}</button></div>
 </form></Dialog>
}
