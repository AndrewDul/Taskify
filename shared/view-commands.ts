import {destinations} from './direct-commands.ts'
import {clean} from './memory.ts'
import {dateKey,shift,type Plan} from './planner.ts'
import {dayKey} from './day-actions.ts'
import {dueDate} from './organiser.ts'
import {repairCommand} from './repair.ts'
import {guide,type Guide,type Action} from './control.ts'

export function viewCommand(raw:string,p:Plan,selected=dateKey(),today=dateKey()):Guide|undefined{
 const s=clean(repairCommand(raw.trim())).replace(/^(?:(?:tasky|prosze|please)[ ,]+)+/,'').replace(/[?!. ]+$/,'')
 const pl=!/^(?:open|show|switch|add|create|close|go|next|previous|filter|start|pause|reset|resume|search|find|hide|view|select|expand|collapse)\b/.test(s)
 const t=(a:string,b:string)=>pl?a:b
 const action=(mode:Action['mode'],target:string,text:string,extra:Partial<Action>={}):Guide=>({pl,text,ask:false,action:{mode,target,...extra}})
 const open=s.replace(/^(?:pokaz|otworz|wlacz|wyswietl|przelacz|przejdz|open|show|go|switch|view)(?: mi| me)? (?:do |na |to |the )?/,'')
 const cal=(date:string,view?:string,group?:string)=>action('calendar',date,t('Otwieram kalendarz. ','Opening Calendar. ')+date+(group?' · '+group:''),{view,group})
 const step=open.match(/^(poprzedni|nastepny|kolejny|previous|next) (dzien|tydzien|miesiac|week|day|month)(?: w kalendarzu)?$/)
 if(step){
  const direction=/previous|poprzedni/.test(step[1])?-1:1
  const unit=/^(?:day|dzien)$/.test(step[2])?'Day':/week|tydzien/.test(step[2])?'Week':'Month'
  const d=new Date(selected+'T12:00')
  if(unit==='Month'){
   const n=d.getDate()
   d.setDate(1);d.setMonth(d.getMonth()+direction)
   d.setDate(Math.min(n,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()))
  }
  return cal(unit==='Month'?dateKey(d):shift(selected,direction*(unit==='Week'?7:1)),unit)
 }
 const filter=open.match(/^(?:filtruj kalendarz|kalendarz (?:grupy|dla grupy)|filter calendar|calendar for group)(?: po grupie| by group)? (.+)$/)
 if(filter){
  const name=p.groups.find(g=>clean(g)===filter[1])
  if(name||/^(?:all|wszystkie|wszystkie grupy)$/.test(filter[1]))return cal(selected,undefined,name)
 }
 if(/^(?:dzien|tydzien|miesiac|day|week|month|dzienny|tygodniowy|miesieczny)$/.test(open.replace(/^(?:widok |calendar |kalendarz )/,'').replace(/ (?:view|w kalendarzu)$/,''))&&(open!==s||/widok|view|kalendarz|calendar/.test(s))){
  return cal(selected,/tydz|tygod|week/.test(open)?'Week':/dzien|day/.test(open)?'Day':'Month')
 }
 const phrase=open.match(/^(?:(?:w |in (?:the )?)?(?:kalendarzu?|calendar)(?: na| for| on)?(?: (.+))?|(.+) (?:w kalendarzu|in (?:the )?calendar))$/)
 if(phrase){
  const when=phrase[1]||phrase[2]||''
  if(/^(?:co ma[m]? zaplanowane|co mam|moj plan|co jest zaplanowane|plan|szkic)$/.test(when))return cal(selected)
  if(when){
   const day=dayKey(when,today)??(/^\d{1,4}[. /-]/.test(when)?dueDate(when,today):undefined)
   if(day)return cal(day,'Day')
  }
 }
 if(open!==s){
  const tasks=open.match(/^(otwarte|ukonczone|wykonane|wszystkie|open|done|completed|all) (?:zadania|tasks)$/)
  if(tasks)return action('tasks',/open|otwarte/.test(tasks[1])?'Open':/all|wszystkie/.test(tasks[1])?'All':'Done',t('Otwieram zadania.','Opening tasks.'))

  if(/^(?:konto|account|logowanie|sign in)$/.test(open))return action('panel','Account',t('Otwieram konto.','Opening account.'))
  if(/^(?:budzet|budzet miesieczny|monthly budget|budget)$/.test(open))return action('panel','Monthly budget',t('Otwieram budżet.','Opening budget.'))
  if(/^(?:moj |my )?(?:calendar|kalendarz|shopping|zakupy|study|nauka|nauke|cele|goals|finance|finanse|tasks|zadania|routines|rutyny|insights|statystyki|health|zdrowie|work|praca|today|dzis|przypomnienia|reminders|ustawienia|settings|pamiec|memory|wyszukiwarka|search|prywatnosc|privacy|skupienie|timer|focus|workspace|obszary|install taskify|instalacja|grupe .+|group .+)$/.test(open)||p.groups.some(g=>clean(g)===open)){
   const g=guide((pl?'otworz ':'open ')+open.replace(/^(?:moj |my )/,''),p)
   if(g)return g
  }
 }
 const empty=s.match(/^(?:dodaj|utworz|add|create) (?:(?:zadanie|wpis|sesje|task|an entry|a task) )?(?:do|w|in|to) (?:grupy |grupie |group |the group )?(.+)$/)
 if(empty){
  const option=destinations(p).find(o=>o.name===empty[1])
  if(option){
   const target=/^(?:study|nauka|nauki)$/.test(option.name)||option.group==='University'?'Study':/^(?:shopping|zakupow)$/.test(option.name)?'Shopping':'Task'
   return action('form',target,t('Otwieram formularz. Grupa ','Opening form. Group ')+option.group+'.',{group:option.group})
  }
 }
 const search=s.match(/^(?:wyszukaj|szukaj|search for|find in planner) (?!w pamieci\b|in memory\b)(.+)$/)
 if(search)return action('search',search[1],t('Wyszukuję.','Searching.'))
 const focus=s.match(/^(uruchom|wlacz|zacznij|wznow|wstrzymaj|zatrzymaj|pauzuj|zresetuj|start|resume|pause|reset) (?:timer|minutnik|skupienie|sesje skupienia|focus|focus timer)(?: (?:na |for )?(\d+) (?:minut\w*|min\w*))?$/)
 if(focus){
  const cmd=/pause|wstrzymaj|zatrzymaj|pauzuj/.test(focus[1])?'pause':/reset/.test(focus[1])?'reset':'start'
  if(!focus[2]||+focus[2]>=1&&+focus[2]<=180)return action('timer',cmd,t('Otwieram minutnik.','Opening timer.'),{minutes:Number(focus[2])||undefined})
 }
 if(/^(?:zamknij|schowaj|close|hide) (?:okno|okienko|ustawienia|pamiec|przypomnienia|wyszukiwarke|panel|window|settings|memory|search|reminders|form|formularz)$/.test(s))
  return action('close','',t('Zamykam okno.','Closing window.'))
 if(/^(?:dodaj|utworz|nowy|nowa|add|new|create) (?:nowy |nowa |a )?(?:alarm|budzik|lek|przypomnienie o leku|medication|habit|nawyk)$/.test(s))
  return action('form',/lek|medication/.test(s)?'Medication':/habit|nawyk/.test(s)?'Habit':'Alarm',t('Otwieram formularz.','Opening form.'))
}
