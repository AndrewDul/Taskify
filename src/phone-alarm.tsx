import {localLabel} from './i18n'
import React,{useState} from 'react'
import {AlarmClock,Copy} from 'lucide-react'
import {alarmShortcut} from '../shared/alarm'
import type {Item} from '../shared/planner'
import {native} from './device'
import {confirmAction} from './questions'

export function PhoneAlarm({item,pl=false,check}:{item:Item,pl?:boolean,check?:()=>boolean}){
 const [status,report]=useState('')
 const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)
 if(native||(!ios&&!/Android/.test(navigator.userAgent))||!['Alarm','Medication'].includes(item.kind)||!item.remind||!item.time)return null
 const t=(polish:string,english:string)=>localLabel(pl?polish:english,english)
 const canSend=ios&&!!alarmShortcut(item)
 const manual=t('Ustaw datę i powtarzanie osobno w Zegarze.','Check the date and repeat settings separately in Clock.')
 async function send(){
  if(check&&!check())return
  const ok=await confirmAction(
   t('Skrót Taskify Alarm otrzyma tylko godzinę ','The Taskify Alarm shortcut will receive only the time ')+item.time+
   t('. Sprawdź w Zegarze, czy nie masz już takiego budzika.','. Check Clock for an existing alarm first.'),
   t('Otwórz Skróty','Open Shortcuts'))
  if(!ok)return
  const url=alarmShortcut(item)
  if(!url){report(manual);return}
  report(t('Sprawdź, czy budzik jest włączony w Zegarze.','Check that the alarm is on in Clock.'))
  window.location.href=url
 }
 async function copy(){
  try{
   await navigator.clipboard.writeText(item.time)
   report(t('Skopiowano godzinę. Ustaw ją w Zegarze.','Time copied. Set the alarm in Clock.'))
  }catch{report(t('Wpisz godzinę ręcznie w Zegarze.','Enter the time manually in Clock.'))}
 }
 return <div className="wide phoneAlarm">
  <strong><AlarmClock size={16}/>{item.time} · {item.date}</strong>
  <span>{canSend?t('Użyj skrótu albo ustaw budzik w Zegarze.','Use your shortcut or set an alarm in Clock.'):
    !ios&&alarmShortcut(item)?t('Ustaw budzik w Zegarze lub poproś o to Gemini.','Set an alarm in Clock or ask Gemini.'):manual}</span>
  <div className="line">
   {canSend&&<button type="button" className="soft" onClick={send}>{t('Otwórz Skróty','Open Shortcuts')}</button>}
   <button type="button" className="soft" onClick={copy}><Copy/>{t('Kopiuj godzinę','Copy time')}</button>
  </div>
  {canSend&&<details><summary>{t('Pierwsze użycie na iPhonie','First use on iPhone')}</summary>
   {t('W Skrótach utwórz „Taskify Alarm”. Przekaż dane wejściowe skrótu jako godzinę do czynności „Utwórz alarm”. Po uruchomieniu sprawdź budzik w Zegarze.',
   'In Shortcuts, create “Taskify Alarm”. Use Shortcut Input as the time in Create Alarm. After running it, check the alarm in Clock.')}
  </details>}
  {status&&<span role="status">{status}</span>}
 </div>
}
