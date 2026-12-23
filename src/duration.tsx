import {localLabel} from './i18n'
import React,{useState} from 'react'
import {finishAt,pad} from '../shared/planner'

export function formatDuration(total:number,pl=false){
 const h=Math.floor(total/60),m=total%60
 return [h?h+(pl?' godz.':' h'):'',m||!h?m+' min':''].filter(Boolean).join(' ')
}

// Keep unfinished input local. Zero fails the planner's validation for a required duration.
export function durationMinutes(hours:string,minutes:string){
 if(!/^\d*$/.test(hours)||!/^\d*$/.test(minutes)||+minutes>59)return 0
 const total=Number(hours)*60+Number(minutes)
 return total<=1440?total:0
}
function split(total?:number){
 return total?{hours:String(Math.floor(total/60)),minutes:pad(total%60)}:{hours:'',minutes:''}
}
type Props={
 initial?:number
 pl?:boolean
} & ({
 actual:true
 onChange:(minutes:number|undefined)=>void
} | {
 actual?:false
 date:string
 time:string
 required:boolean
 onTime:(time:string)=>void
 onChange:(minutes:number)=>void
})

export function DurationPicker(props:Props){
 const {pl,actual}=props
 const t=(en:string,polish:string)=>localLabel(pl?polish:en,en)
 const [fields,setFields]=useState(()=>split(props.initial))
 const errorId=React.useId()
 const total=durationMinutes(fields.hours,fields.minutes)
 const empty=actual&&!fields.hours&&!fields.minutes
 const invalid=!empty&&!total
 const end=!actual&&props.time&&props.date&&total?finishAt(props.date,props.time,total):null
 const title=actual?t('Actual duration (optional)','Faktyczny czas (opcjonalnie)'):t('Duration','Czas trwania')
 function update(next:typeof fields){
  setFields(next)
  if(props.actual&&!next.hours&&!next.minutes)props.onChange(undefined)
  else props.onChange(durationMinutes(next.hours,next.minutes))
 }
 function input(key:keyof typeof fields,label:string){
  return <label>{label}
   <input inputMode="numeric" placeholder={key==='hours'?'0':'00'} value={fields[key]}
    aria-invalid={invalid} aria-describedby={invalid?errorId:undefined} onFocus={e=>e.currentTarget.select()}
    onChange={e=>update({...fields,[key]:e.target.value})}/>
  </label>
 }
 return <div className="wide durationPicker" role="group" aria-label={title}>
  {actual&&<div className="durationHeading">{title}
   <button type="button" className="link" onClick={()=>update(split())}>{t('Clear','Wyczyść')}</button>
  </div>}
  <div className={actual?'durationGrid actualGrid':'durationGrid'}>
   {!actual&&<label className="durationStart">{t('Start time','Początek')}
    <input type="time" value={props.time} required={props.required} onChange={e=>props.onTime(e.target.value)}/>
   </label>}
   {input('hours',t('Hours','Godziny'))}
   {input('minutes',t('Minutes','Minuty'))}
   {!actual&&<label className="durationEnd">{t('Ends','Koniec')}
    <output aria-live="polite">{end?.time||'—'}{end&&end.date!==props.date&&<small>{t('next day','nast. dnia')}</small>}</output>
   </label>}
  </div>
  <div className="durationChoices">
   {[15,30,60,120,240].map(n=><button type="button" key={n} aria-pressed={n===total}
    onClick={()=>update(split(n))}>{formatDuration(n,pl)}</button>)}
  </div>
  {invalid&&<small id={errorId} role="alert" className="late">{t('Choose 1 minute to 24 hours. Enter 0–59 in Minutes.','Wybierz od 1 minuty do 24 godzin. W polu minut wpisz 0–59.')}</small>}
 </div>
}
