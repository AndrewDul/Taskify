import {clean,sensitiveText} from './memory.ts'
import {dateKey,done,finishAt,onDay,type Item,type Plan} from './planner.ts'
import {marker,workDate} from './calendar-words.ts'
import type {Reply} from './tasky.ts'

export function dayKey(phrase:string,today:string){
 const s=clean(phrase).trim().replace(/^(?:na |for |w |we |on )/,'')
 if(/^(?:dziesiejszy|dziejszy|dzisiejszy|dzis|dzisiaj|today)(?: dzien)?$/.test(s))return today
 const key=s.replace(/^(?:jutrzejszy(?: dzien)?|tomorrow['’]s (?:day|plan))$/,'jutro')
  .replace(/^poniedzialku$/,'poniedzialek').replace(/^wtorku$/,'wtorek').replace(/^srody$/,'sroda')
  .replace(/^czwartku$/,'czwartek').replace(/^piatku$/,'piatek').replace(/^soboty$/,'sobota').replace(/^niedzieli$/,'niedziela')
 if(Number(key.match(/\d+/)?.[0]||0)>61||!key||key.match(marker)?.[0]!==key)return
 return workDate(key,today,today)
}
const hidden=(i:Item)=>i.private||i.kind==='Medication'||sensitiveText([i.title,i.notes,i.group].join(' '))
export function lines(items:Item[],pl:boolean,includeDate=false){
 return items.map(i=>{
  const end=i.time&&finishAt(i.date,i.time,i.duration)
  const time=end?i.time+'–'+end.time+(end.date===i.date?'':' (+1)'):''
  const name=hidden(i)?pl?'Prywatny wpis':'Private entry':i.title
  return [includeDate&&i.date,time,name].filter(Boolean).join(' · ')
 }).join('\n')
}
export function removable(i:Item,date:string){
 return i.date===date&&!i.skipped?.includes(date)&&i.repeat==='Once'&&['Task','Study','Event'].includes(i.kind)&&!hidden(i)&&!done(i,date)
}
type Answer=Reply&{pl:boolean}
export function dayAction(raw:string,p:Plan,now=new Date()):Answer|undefined{
 const s=clean(raw.trim()).replace(/\s+/g,' ').replace(/[.!?]+$/,'').trim()
 const today=dateKey(now)
 const pl=!/^(?:how |what |show |remove |delete |clear |tell )/.test(s)
 const t=(a:string,b:string)=>pl?a:b
 if(/^(?:ile masz lat|jak stary jestes|ile lat masz|how old are you)$/.test(s))
  return {pl,text:t('Nie mam wieku jak człowiek. Jestem Tasky, cyfrowy miś w Taskify.','I don’t age like a person. I’m Tasky, the digital bear in Taskify.')}
 if(/^(?:co (?:ty )?(?:jeszcze )?(?:mozesz|potrafisz)(?: (?:robic|zrobic|dla mnie zrobic|zrobic dla mnie))?|w czym mozesz mi pomoc|what (?:else )?can you do for me)$/.test(s))
  return {pl,text:t('Mogę ułożyć Twój dzień, znaleźć wolną godzinę, przenieść zadania, sprawdzić wydatki albo otworzyć kalendarz. Możesz opisać kilka spraw naraz. Przed zapisem pokażę Ci plan.','I can plan your day, find time, move tasks, check spending or open your calendar. Tell me what you have in mind. I’ll show you a draft before saving.')}
 if(/^(?:(?:ty |tasky )?(?:jestes (?:do niczego|bezuzyteczny)|(?:(?:wgl|w ogole|dalej|nadal|znowu) )?nie (?:dzialasz|dzialsz|rozumiesz|pomagasz))|(?:you are|you're) (?:useless|not working))$/.test(s))
  return {pl:!s.startsWith('you'),text:s.startsWith('you')?'Sorry I missed the mark. What went wrong with the last request? I can check the plan or try a different action.':'Przepraszam, że nie pomogłem. Co poszło źle przy ostatnim poleceniu? Jeśli pominąłem coś w planie, napisz „pominąłeś” i podaj brakujący punkt.'}
 const view=s.match(/^(?:jak (?:mi )?(?:zaplanowales|ulozyles|rozpisales|zorganizowales)(?: mi)?|jak wyglada(?: moj)?|pokaz(?: mi)?(?: moj)?|co zaplanowales(?: mi)?(?: na)?|show(?: me)?(?: my)?|how did you plan(?: my)?|what did you plan for)(?: plan(?: na)?| dzien(?: na)?| harmonogram(?: na)?| schedule for| plan for)? (.+)$/)
 const erase=s.match(/^(?:(?:usun|skasuj|wyczysc) (?:wszystkie )?(?:zadania|wpisy|plan)(?: z| na)?|(?:remove|delete|clear) all (?:tasks|entries)(?: for| from| on)?) (.+)$/)
 // Keep the existing agenda shortcuts, including the user's brief reply preference.
 if(!erase&&(!view||/^(?:show (?:today|tomorrow)|pokaz (?:dzis|dzisiaj|jutro))$/.test(s)))return
 const date=dayKey((erase||view)![1],today)
 if(!date){
  if(erase)return {pl,text:t('Z którego dnia usunąć zadania? Niczego jeszcze nie usuwam.','Which day do you mean? Nothing has been removed.')}
  return
 }
 const rows=onDay(p,date)
 if(!erase){
  const active=rows.filter(i=>!done(i,date))
  return {pl,text:date+'\n'+(lines(active,pl)||t('Nie ma otwartych wpisów na ten dzień.','No open entries for this day.'))}
 }
 const items=rows.filter(i=>removable(i,date))
 if(!items.length)return {pl,text:date+' · '+t('Nie widzę jednorazowych, otwartych zadań do usunięcia.','No open one-off tasks to remove.')}
 const info=t('Pozostawiam serie, alarmy, prywatne i ukończone wpisy.','Repeating items, alarms, private and completed entries stay in place.')
 return {pl,text:date+' · '+t('Do usunięcia: ','To remove: ')+items.length+'. '+info+' '+t('Sprawdź listę i wybierz „Usuń” lub „Anuluj”.','Check the list and choose Remove or Cancel.'),
  change:{removeDay:{date,ids:items.map(i=>i.id)}}}
}
