import {repairCommand,near} from './repair.ts'
import {clean} from './memory.ts'
import {findArea,layoutOf} from './workspace.ts'
import {type Plan} from './planner.ts'

export type Action={month?:string,view?:string,group?:string,minutes?:number,mode:'calendar'|'tasks'|'timer'|'search'|'close'|'mail'|'theme'|'page'|'panel'|'group'|'form'|'menu'|'check'|'language'|'undo'|'play',target:string}
// Interface languages that a chat command may select. A test keeps this list in
// step with the available translations.
export const interfaceCodes=['pl','en','hi','ro','cs','ru','de','bg','lt','zh-CN','fr','es','it','ko','ja']
export type Guide={action:Action,text:string,pl:boolean,ask:boolean}
const panels=[
 ['Privacy',/prywatnos|privacy/,'Settings → Privacy'],
 ['Install Taskify',/zainstal|instalac|install/,'Settings → Install Taskify'],
 ['Settings',/ustawieni|settings|konto|account|profil|powiadomieni|notifications?|push|prywatn|privacy|medication|leki|tabletki|model ai|cloud|eksport|export|kopi[ae]/,'Settings → Device & reminders / Tasky · Intelligence'],
 ['Tasky memory',/pamiec|pamieta|memory|zapomin|wzorce|learning|patterns/,'Tasky → Memory → Notes / Planning patterns'],
 ['Customise workspace',/sfer|grup|podgrup|obszar|workspace|area|groups?|kolejnosc|menu/,'Customise → Areas / My groups'],
 ['Monthly budget',/budzet|budget|dochod|income|rezerw/,'Finance → Edit budget'],
 ['Focus',/skupien|focus|timer/,'Study → Focus'],
 ['Reminders',/przypomnieni|reminders?/,'Reminders → Permissions & notifications'],
 ['Search',/wyszuk|szukaj|search/,'Search · Ctrl K']
] as const
const pages=[
 ['Today',/dzis|today/],['Calendar',/kalendar|calendar/],['Tasks',/zadani|tasks?/],
 ['Insights',/statystyk|postep|insights|progress|statistics/],['Finance',/rachun|finans|wydatk|financ|bills?|expenses?/],
 ['Shopping',/zakup|shopping/],['Study',/nauk|study/],['Goals',/cele?|celu|oszczed|goals?|saving/],['Routines',/rutyn|routines?|habit|nawyk|budzik|alarm/]
] as const
export function guide(raw:string,p:Plan):Guide|undefined{
 const s=clean(repairCommand(raw.trim())).replace(/^(?:tasky|sluchaj)[ ,!]+/,'').replace(/[?.!]+$/,'')
 const pl=/^(?:dodaj|utworz|jak|gdzie|co |ustaw|wlacz|przelacz|zmien|otworz|przejdz|pokaz|zwin|rozwin|pomoc|pomoz)/.test(s)
 const ask=/^(?:jak (?:moge |mam |sie |w taskify )?(?:ustawi|zmieni|przelacz|wlacz|wylacz|doda|stworzy|utworzy|znale|zapis|usun|zobacz|sprawdzi|korzyst|edyt|skas|zrobic|zaplano)|gdzie |where |how (?:can |do |to )|pomoc$|help$)/.test(s)
 const calendarAlias=/^(?:pokaz(?: mi)?|otworz(?: mi)?|open(?: my)?|show(?: my)?) (?:plan|planner|kalendarz|calendar)$/.test(s)
 const open=/^(?:otworz|przejdz do|open|go to|take me to) /.test(s)
 const result=(mode:Action['mode'],target:string,path:string,done=''):Guide=>({
  pl,ask,action:{mode,target},text:ask?path+(pl?'. Mogę to zrobić teraz. Chcesz?':'. Shall I do that for you?'):done||(pl?'Otwieram ':'Opening ')+path+'.'
 })
 const back=/^(?:wroc(?: do (?:czatu|rozmowy|tasky))?|powrot do czatu|back to (?:the )?chat|go back to (?:the )?chat|return to (?:the )?chat)$/.test(s)
 // Resolve exact commands before typo repair. “Włącz” and “wyłącz” are one edit apart.
 const close=!/^(?:wlacz|otworz|open|show) /.test(s)&&s.match(/^(\w+) (?:mi |the )?(.+)$/)
 if(back||close&&['zamknij','wylacz','schowaj','close','hide'].some(v=>v===close[1]||v[0]===close[1][0]&&near(close[1],v))&&
  (['calendar','kalendarz','study','nauke','nauka','tasks','zadania','finanse','finance','goals','cele','shopping','zakupy','routines','rutyny','insights','statystyki','today','dzis'].some(n=>n===close[2]||near(close[2],n))||!!findArea(layoutOf(p),close[2]))){
  const polish=/^(?:wr|pow|za|wy|sch)/.test(s)
  return {pl:polish,ask:false,action:{mode:'page',target:'Tasky'},text:polish?'Wracam do rozmowy.':'Back to our chat.'}
 }
 if(/\b(?:e-?maile?m?|mailowo|e-?mails?)\b/.test(s)&&(ask||/^(wlacz|wylacz|enable|disable|turn on|turn off)/.test(s))){
  const enable=!/wylacz|turn off|disable/.test(s)
  return result('mail',enable?'enable':'disable','Settings → Device & reminders → Email reminders',pl?'Sprawdź ustawienia i potwierdź zmianę.':'Check the settings and confirm the change.')
 }
 if(calendarAlias||s==='wlacz kalendarz'||s==='wlacz calendar')return result('page','Calendar','Calendar',/^(?:pokaz|otworz|wlacz)/.test(s)?'Otwieram kalendarz.':'Opening Calendar.')
 if((ask||/^(?:ustaw|wlacz|zmien|przelacz|change|set|switch|use) /.test(s))&&/motyw|theme|wyglad|tryb (?:jasny|ciemny)|dark mode|light mode|^(?:zmien|przelacz|ustaw) (?:(?:z ?powrotem|s ?powrotem|jednak) )?(?:na )?(?:jasn|ciemn)\w*$|^(?:switch|change|set) (?:back )?to (?:light|dark)$/.test(s)){
  const light=/jasn|light|pearl/.test(s)
  if(!light&&!/ciemn|dark/.test(s))return result('panel','Settings','Settings → Pearl theme / Dark theme')
  return result('theme',light?'pearl':'dark','Settings → '+(light?'Pearl theme':'Dark theme'),pl?(light?'Włączam jasny motyw.':'Włączam ciemny motyw.'):(light?'Switching to Pearl.':'Switching to dark mode.'))
 }
 if(/^(?:zwin|rozwin|collapse|expand) (?:panel|menu|sidebar)/.test(s))
  return result('menu',/zwin|collapse/.test(s)?'close':'open','Menu')
 if(!open&&!ask&&/^(?:dodaj|utworz|add|create|new) (?:now[eay] |a )?(?:zadanie|rachunek|wydatek|cel|wydarzenie|nauke|zakup|nawyk|task|bill|expense|goal|event|study|shopping|habit)$/.test(s)){
  const item=s.split(' ').at(-1)!
  const kind:Record<string,string>={zadanie:'Task',task:'Task',rachunek:'Bill',bill:'Bill',wydatek:'Expense',expense:'Expense',cel:'Goal',goal:'Goal',wydarzenie:'Event',event:'Event',nauke:'Study',study:'Study',zakup:'Shopping',shopping:'Shopping',nawyk:'Habit',habit:'Habit'}
  return result('form',kind[item],kind[item])
 }
 if(!open&&!ask&&!s.startsWith('wlacz '))return
 if(/samopoczuc|check[ -]?in|jak sie czuje/.test(s))return result('check','','Tasky → Check in')
 const name=s.replace(/^(?:otworz|wlacz|przejdz do|open|go to|take me to) (?:grupe |group |sfere |area )?/,'')
 const area=findArea(layoutOf(p),name)
 const group=p.groups.find(g=>clean(g)===name)
 if(open&&group&&(!area||/grupe |group /.test(s)))return result('group',group,group)
 if(open&&/^(?:tasky|czat|chat)$/.test(name))return result('page','Tasky','Tasky')
 if(open&&/^(?:plan|moj plan|moje plany|plan dnia|my plan|plan na dzis)$/.test(name))return result('page','Today',pl?'plan dnia':'today’s plan')
 const pageNames:Record<string,string>={Today:'plan dnia',Calendar:'kalendarz',Tasks:'zadania',Insights:'statystyki',Finance:'finanse',Shopping:'zakupy',Study:'naukę',Goals:'cele',Routines:'rutyny'}
 if((open||s.startsWith('wlacz '))&&area)return result('page',area.key,pl&&area.name===area.key?pageNames[area.key]||area.name:area.name)
 if(!open&&!ask&&!pages.some(([key])=>clean(key)===name||clean(pageNames[key])===name))return
 if(ask&&/dodac|utworzyc|stworzyc|add|create|ustawic/.test(s)){
  const kind=/budzik|alarm/.test(s)?'Alarm':/rachun|bill/.test(s)?'Bill':/nauk|study/.test(s)?'Study':/cel|goal/.test(s)?'Goal':/wydatek|expense/.test(s)?'Expense':/wydarzen|event/.test(s)?'Event':/zadani|task\b/.test(s)?'Task':''
  if(kind)return result('form',kind,({Alarm:'Routines → Alarm',Bill:'Finance → Add bill',Study:'Study → New study',Goal:'Goals → New goal',Expense:'Finance → New expense',Event:'Calendar → New event',Task:'Tasks → New task'})[kind])
 }
 if(open&&!pages.some(([key])=>[clean(key),clean(pageNames[key])].includes(name))){
  const matches=pages.filter(([key])=>[clean(key),clean(pageNames[key])].some(alias=>near(name,alias)))
  if(matches.length===1){
   const key=matches[0][0]
   return result('page',key,pl?pageNames[key]:key)
  }
 }
 for(const [title,re,path] of panels)if(re.test(s))return result('panel',title,pl&&!ask?({Privacy:'prywatność','Install Taskify':'instalację Taskify',Settings:'ustawienia','Tasky memory':'pamięć','Customise workspace':'ustawienia przestrzeni','Monthly budget':'budżet miesięczny',Focus:'minutnik',Reminders:'przypomnienia',Search:'wyszukiwarkę'} as Record<string,string>)[title]:path)
 for(const [title,re] of pages)if(re.test(s))return result('page',title,pl?pageNames[title]:title)
 if(ask&&/taskify|pomoc|help/.test(s))return result('panel','Customise workspace',pl?'W Customise możesz ustawić sfery, grupy i kolejność menu':'Use Customise for areas, groups and menu order')
}
