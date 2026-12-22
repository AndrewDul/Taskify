import {blank,clock,dateKey,minutes,nextAlerts,shift,type Item,type Plan} from './planner.ts'
import {clean} from './memory.ts'
import type {Reply} from './tasky.ts'

type Period='morning'|'evening'|'any'
type Window={from?:string,to?:string}
export type Routine={pl:boolean,windows:Partial<Record<Period,Window>>,label?:boolean}
type Answer=Reply&{pl:boolean,routine?:Routine}
const periods:Period[]=['morning','evening','any']
const anchors=/\b(rano|ranem|poran\w*|morning|wieczor\w*|evening)\b/g
const period=(word:string):Period=>/wiecz|evening/.test(word)?'evening':'morning'
const hasTime=(v:Window)=>!!v.from&&!!v.to

// Accept only clock times in a scheduling turn. Never infer a time from a dose.
function readWindow(s:string,part:Period,previous:Window):Window|undefined{
 if(/\b(?:mg|ml|g|dawk\w*|doses?|razy|times|am|pm|tabletek|tabletki|pills?)\b/.test(s)&&/\d/.test(s))return
 const tokens=[...s.matchAll(/\b(\d+)(?::(\d+))?\b/g)]
 if(!tokens.length)return previous
 if(tokens.length>2||/\d[.,/]\d|\d:[:\s]|:\d+:|\d:(?!\d)/.test(s))return
 const values=[]
 for(const [,hour,min='00'] of tokens){
  const h=+hour
  if(hour.length>2||min.length!==2||h>23||+min>=60||part==='morning'&&h>=12||part==='evening'&&h<12)return
  values.push(clock(h*60+Number(min)))
 }
 let [from,to]=values
 if(!to){
  if(/najpozniej|latest|(?:^|\s)(?:do|by)\s/.test(s)||previous.from&&!previous.to)return previous.from&&previous.from>from?undefined:{from:previous.from,to:from}
  if(/najwczesniej|earliest|(?:^|\s)(?:od|from)\s/.test(s)||!previous.from&&previous.to)return previous.to&&previous.to<from?undefined:{from,to:previous.to}
  to=from
 }
 if(from<=to)return {from,to}
}

export function routineTurn(raw:string,p:Plan,state?:Routine,now=new Date()):Answer|undefined{
 const s=clean(raw.trim())
 if(!state){
  if(!/\b(?:tabletk\w*|tabletek|leki|lek|lekach|lekow|leku|pills?|medication|medicine)\b/.test(s)||
   !/przypom|pamiet|musze brac|zapomin|remind|remember|need to take/.test(s)||
   /^(?:gdzie|jak |where|how )|\b(?:jutro|dzis|tomorrow|today|poniedzialek|raz w tygodniu|weekly|jednorazowo|once)\b|nie przypominaj|\d{4}-\d\d-\d\d|\b(?:co tydzien|w weekend|w poniedzialek|w piatek|co drugi dzien|every other day)\b/.test(s))return
 }
 const pl=state?.pl??!/pill|remind|medication|medicine|need to take/.test(s)
 const t=(a:string,b:string)=>pl?a:b
 const windows={...state?.windows}
 const ask=(text:string,label=false):Answer=>({pl,text,routine:{pl,windows,label},choices:label?[t('Pomiń','Skip')]:undefined})
 if(/^(anuluj|cancel|stop|nie chce|nevermind)[.!]?$/.test(s))return {pl,text:t('Nic nie zapisuję.','Nothing saved.')}
 const format=t('Podaj godziny przypomnień w formacie 24-godzinnym, np. rano 08:00–11:00. Bez informacji o dawce.','Use 24-hour reminder times, e.g. morning 08:00–11:00. Leave out dose details.')
 const times=[...s.matchAll(anchors)]
 if(!state&&/\d/.test(s)&&!times.length&&!/codzien|daily|every day|musze brac|need to take/.test(s))return
 if(!state?.label||times.length&&/\d/.test(s)){
  const intro=state?'':t('Jasne, pomogę Ci o tym pamiętać. Ustalimy godziny codziennych przypomnień. ','Of course. Let’s set up daily reminders. ')
  if(times.length){
   delete windows.any
   for(const match of times)windows[period(match[0])]??={}
   for(const [i,m] of times.entries()){
    const key=period(m[0])
    const result=readWindow(s.slice(m.index!+m[0].length,times[i+1]?.index),key,windows[key]||{})
    if(!result)return ask(format)
    windows[key]=result
   }
  }else{
   const key=periods.find(k=>windows[k]&&!hasTime(windows[k]!))||'any'
   const result=readWindow(s,key,windows[key]||{})
   if(!result)return ask(format)
   windows[key]=result
  }
  const pending=periods.filter(k=>windows[k]&&!hasTime(windows[k]!))
  if(pending.length){
   const key=pending[0],w=windows[key]!
   const name=key==='any'?'':key==='morning'?t(' rano',' in the morning'):t(' wieczorem',' in the evening')
   const question=w.from?t('Kiedy najpóźniej','How late'):w.to?t('Kiedy najwcześniej','How early'):t('Kiedy najwcześniej i najpóźniej','How early and how late')
   return ask(intro+question+t(' chcesz dostać przypomnienie',' would you like a reminder')+name+'? '+
    (pending.length>1?t('Możesz podać oba zakresy, rano i wieczorem.','You can give both morning and evening windows.'):t('Możesz też podać jedną dokładną godzinę.','You can also give one exact time.')))
  }
  return ask(intro+t('Jeśli chcesz, wpisz krótką etykietę, żeby rozpoznać przypomnienie w planie i pod dzwonkiem. Możesz pominąć. Nie potrzebuję nazwy leku ani powodu. System pokaże neutralny komunikat.','Optionally enter a short label to recognise it in your plan and reminder list. You can skip it. I don’t need a medicine name or a reason. System alerts use a neutral title.'),true)
 }
 const skip=/^(pomin|bez etykiety|nie|skip|no|no label)[.!]?$/.test(s)
 const title=skip?t('Prywatne przypomnienie','Private reminder'):raw.trim().replace(/^(?:etykiet[ęae]|label)\s*[:\-]?\s*/i,'')
 if(!title||title.length>60||/\b\d+\s*(?:mg|ml|g|table\w*|pills?)\b|@|\d:\d/.test(clean(title)))return ask(t('Podaj krótką etykietę bez dawki lub wybierz Pomiń.','Use a short label without dose information or choose Skip.'),true)
 const today=dateKey(now)
 const items:Item[]=[]
 for(const key of periods){
  const w=windows[key]
  if(!w?.from||!w.to)continue
  const time=w.from,date=minutes(time)<=now.getHours()*60+now.getMinutes()?shift(today,1):today
  if(p.items.some(i=>i.kind==='Medication'&&i.remind&&i.time===time&&i.repeat==='Daily'&&(!i.end||i.end>=date))||items.some(i=>i.time===time))
   return {pl,text:t('Masz już codzienne przypomnienie o ','You already have a daily reminder at ')+time+t('. Sprawdź je w Rutynach. Nic nie dodano.','. Check Routines. Nothing was added.')}
  items.push({...blank('Medication',date,'Health'),title,time,repeat:'Daily',duration:1,private:true,remind:true,notes:w.from===w.to?'':w.from+'–'+w.to})
 }
 if(!items.length)return ask(format)
 return {pl,text:t('Proponuję początek każdego podanego przedziału. To godziny alertów. Sprawdź je i daty rozpoczęcia przed zapisem.','I suggest the start of each window for the alert. Check the times and start dates before saving.'),
  change:{items,grantHealth:true}}
}

// This cursor belongs to the mounted workspace. A backgrounded tab can
// catch up briefly on resume without replaying earlier alerts after sign-in.
export function foregroundAlerts(start=Date.now()){
 let cursor=start-10000
 const seen=new Map<string,number>()
 return (plan:Plan,now=Date.now())=>{
  const from=Math.max(now-5*60000,Math.min(now,cursor))
  cursor=now
  for(const [key,at] of seen)if(at<from-5*60000)seen.delete(key)
  return nextAlerts(plan,from,Infinity,now).filter(alert=>{
   if(seen.get(alert.id)===alert.at)return false
   seen.set(alert.id,alert.at)
   return true
  })
 }
}

export function deviceAlerts(p:Plan,now=Date.now()){
 const ringing=new Set(p.items.filter(i=>i.ring).map(i=>i.id))
 return nextAlerts(p,now).map(a=>ringing.has(a.id.slice(0,36))?{...a,kind:'Alarm' as const}:a)
}

export function reminderHelp(items:Item[],pl:boolean,native:string,mobile:boolean,standalone:boolean,push:boolean,email:'off'|'available'|'enabled'='off'){
 const t=(a:string,b:string)=>pl?a:b
 const times=items.filter(i=>i.remind&&i.time).map(i=>i.time+' · '+i.date+' · '+(pl?({Once:'jednorazowo',Daily:'codziennie',Weekly:'co tydzień',Weekdays:'w dni robocze',Monthly:'co miesiąc'})[i.repeat]:i.repeat)).join(', ')
 if(!times)return ''
 const delivery=native?native+t(' · W Ustawieniach włącz alerty i zezwól na alarmy. Gdy system nie obsługuje budzika, możliwe jest tylko powiadomienie. Otwieraj Taskify regularnie, aby odświeżyć harmonogram.',' · Enable alerts and alarm permissions in Settings. Unsupported alarms may fall back to notifications. Open Taskify regularly to refresh them.'):
  standalone?t('W pliku offline przypomnienia działają tylko w otwartej aplikacji.','The offline file needs to stay open.'):
  push?t('Push wymaga działającego serwera i uprawnień do powiadomień.','Push needs a running server and notification permission.'):
  t('Zostaw Taskify otwarte. Powiadomienia w tle wymagają konta, zgody i serwera.','Keep Taskify open. Enable notifications in Settings. Background push needs an account, permission and a running server.')
 return times+'. '+delivery+' '+(!native?t('Przeglądarka nie ustawia budzika systemowego. ','The browser cannot set a system alarm. '):'')+
  (email==='enabled'?t('Włączono ogólne przypomnienia e-mail. ','Generic reminder emails are on. '):email==='available'?t('E-mail włączysz w Ustawieniach. ','Enable email in Settings. '):t('E-mail jest niedostępny. ','Email is unavailable. '))+(mobile||native?t('Na telefonie','On your phone'):t('Na telefonie','For important reminders on your phone'))+
  t(' sprawdź Zegar → Budzik → +. Ustaw powtarzanie i sprawdź alarm.',' check Clock → Alarm → +. Enter the times and repeat settings, save and verify the alarm is on.')
}
