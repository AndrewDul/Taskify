import {clock,dateKey,done,minutes,occurs,shift,type Item,type Plan} from './planner.ts'
import {clean,sensitiveText} from './memory.ts'
import {dueDate} from './organiser.ts'
import {overlaps} from './schedule.ts'
import {talk,type Reply,type Change} from './tasky.ts'

export function conversationalInput(raw:string){
 return raw.trim().replace(/^(?:(?:hej|cze[śs][ćc]|s[łl]uchaj|prosz[eę]|tasky|hey|please|okay|ok|wiesz co)[, !]+)+(?=.)/iu,'')
  .replace(/^(?:czy )?(?:mo[zż]esz|m[oó]g[łl]by[sś]|dasz rad[eę]) (?:mi |prosz[eę] )?(doda[cć]|zaplanowa[cć]|prze[łl]o[zż]y[cć]|przesun[aą][ćc]|otworzy[cć]|ustawi[cć]|pokaza[cć]|przypomnie[cć]|zapami[eę]ta[cć]|usun[aą][ćc]) /iu,
   (_,verb:string)=>({dodac:'Dodaj',zaplanowac:'Zaplanuj',przelozyc:'Przełóż',przesunac:'Przesuń',otworzyc:'Otwórz',ustawic:'Ustaw',pokazac:'Pokaż',przypomniec:'Przypomnij',zapamietac:'Zapamiętaj',usunac:'Usuń'}[clean(verb)]||verb)+' ')
  .replace(/^(?:can|could|would) you (?:please )?(?=add |schedule |move |delete |open |set |show |remind |remember )/i,'')
  .replace(/^(?:dodasz|zapiszesz) mi /iu,'Dodaj ').replace(/^(?:mam do zrobienia|musz[eę] zrobi[cć]) /iu,'Dodaj zadanie ')
  .replace(/^(?:chcia[łl]bym|chcia[łl]abym|chc[eę]) (?:si[eę] uczy[cć]|uczy[cć] si[eę]) /iu,'Dodaj naukę ')
  .replace(/^(?:i want to|i need to|i'd like to) study /i,'Add study ')
  .replace(/[, ]+(?:prosz[eę]|please)[?!.]?$/iu,'').replace(/\?$/,'')
}

type Op='remove'|'finish'|'reopen'|'move'|'rename'|'priority'|'group'|'alert'|'silent'|'edit'
type Request={op:Op,name:string,arg:string,pl:boolean}
export type PickItem={request:Request,ids:string[],options:string[]}
export type Dialogue=Reply&{pl:boolean,pick?:PickItem,editor?:Item,focus?:number}
function parse(raw:string):Request|undefined{
 const s=clean(raw)
 const rules:[Op,RegExp][]=[
  ['group',/^(?:przenies|move) (.+?) (?:do grupy|to group) (.+)$/],
  ['rename',/^(?:zmien nazwe zadania|nazwij zadanie|rename task) (.+?) (?:na|to) (.+)$/],
  ['priority',/^(?:ustaw priorytet|zmien priorytet|set priority (?:of|for)) (.+?) (?:na|to) (.+)$/],
  ['silent',/^(?:wylacz przypomnienie (?:dla|o)|stop reminding me about) (.+)$/],
  ['alert',/^(?:wlacz przypomnienie dla|remind me about task) (.+?)(?: (?:o|at) (\d\d?:\d\d))?$/],
  ['move',/^(?:przeloz|przesun|przenies|move|reschedule) (.+?) (?:na |to )?((?:dzis(?:iaj)?|jutro|pojutrze|tomorrow|today|day after tomorrow|\d{4}-\d\d-\d\d|o |at |godzine |pol godziny |\d+ min|an hour ).*)$/],
  ['finish',/^(?:oznacz (.+) jako (?:zrobione|wykonane|gotowe|ukonczone|oplacone)|(?:ukoncz|zakoncz|zrobilem|zrobilam|odhacz|oplacilem|oplacilam|complete|finish|i finished|mark paid) (.+))$/],
  ['reopen',/^(?:otworz ponownie|cofnij ukonczenie|reopen|mark unpaid) (.+)$/],
  ['remove',/^(?:usun|skasuj|delete|remove) (.+)$/],
  ['edit',/^(?:edytuj|edit) (.+)$/]
 ]
 if(/^(?:usun|remove|delete|przenies|move|edytuj|edit) (?:sfere|area|obszar|grupe|group|podgrupe|subgroup|note|notatke|konto|account|historie|pamiec|wszystk\w*)\b/.test(s))return
 for(const [op,re] of rules){
  const m=s.match(re)
  if(!m)continue
  const name=(m[1]||m[2]).replace(/^(?:zadanie|sesje|spotkanie|task|event|rachunek|bill|cel|goal) /,'').replace(/^["„]|["”]$/g,'')
  const arg=m[2]&&op!=='finish'?raw.slice(-m[2].length):''
  return {op,name,arg,pl:!/^(?:move|reschedule|edit |delete |remove |complete|finish|reopen|i finished|mark |set |rename |remind |stop )/.test(s)}
 }
}
const relative=/^(?:(?:o )?(?:godzine|pol godziny|\d+ min\w*) (?:pozniej|wczesniej)|(?:an hour|\d+ minutes?) (?:later|earlier))$/
function adjust(i:Item,value:string,now:Date){
 const arg=clean(value),today=dateKey(now)
 if(relative.test(arg)){
  if(!i.time)return
  const delta=arg.includes('pol')?30:Number(arg.match(/\d+/)?.[0]||60)
  if(!delta||delta>1440)return
  const n=minutes(i.time)+delta*(/earlier|wczesniej/.test(arg)?-1:1)
  return {...i,time:clock((n+1440)%1440),date:shift(i.date,Math.floor(n/1440))}
 }
 const match=arg.match(/^(?:(dzis(?:iaj)?|jutro|pojutrze|today|tomorrow|day after tomorrow|\d{4}-\d\d-\d\d) *)?(?:(?:o |at )?(\d\d?)(?::(\d\d))?)?$/)
 if(!match||!match[1]&&!match[2]||Number(match[2])>23||Number(match[3])>59)return
 const date=match[1]?dueDate(arg,today):i.date
 if(!date)return
 return {...i,date,time:match[2]?match[2].padStart(2,'0')+':'+(match[3]||'00'):i.time}
}

export function dialogue(raw:string,p:Plan,pick?:PickItem,now=new Date(),draft?:Change):Dialogue|undefined{
 const s=clean(raw.trim()).replace(/[?!.]+$/,'')
 const pl=pick?.request.pl??!/^(?:add |schedule |forget |i |my |focus |start |what |show |turn |enable |disable |thanks|thank you|yes|no |actually|an hour|\d+ minutes? |change |remind |set )/.test(s)
 const t=(a:string,b:string)=>pl?a:b
 if(draft){
  if(!relative.test(s)||!draft.items?.length)return
  if(draft.items.length!==1||draft.items[0].repeat!=='Once'||!['Task','Event','Study','Alarm'].includes(draft.items[0].kind))
   return {pl,text:t('Wybierz konkretny wpis w szkicu, żeby zmienić godzinę.','Edit a specific entry to change the time.'),change:draft}
  const changed=adjust(draft.items[0],s,now)
  if(!changed||new Date(changed.date+'T'+changed.time)<=now)return {pl,text:t('Podaj przyszłą godzinę.','Choose a future time.'),change:draft}
  return {pl,text:t('Przesuwam propozycję na ','Moving the draft to ')+changed.date+' · '+changed.time+'.',change:{...draft,items:[changed]}}
 }
 if(/^(?:dzieki|dziekuje|super dzieki|ok dzieki|thanks|thank you)$/.test(s))return {pl,text:t('Nie ma sprawy. Jestem tutaj, gdy będziesz mnie potrzebować.','You’re welcome. I’m here when you need me.')}
 const focus=s.match(/^(?:wlacz skupienie|skupienie|zacznij skupienie|focus|start focus)(?: na| for)? (\d+) min\w*$/)
 if(focus&&+focus[1]>0&&+focus[1]<=180)return {pl,focus:+focus[1],text:t('Otwieram minutnik. Jeśli odliczanie już trwa, zachowam je.','Opening the timer. An existing countdown will continue.')}
 const forget=s.match(/^(?:zapomnij (?:notatke |o )?|forget (?:the note )?)(.+)$/)
 if(forget){
  const notes=p.memory.filter(n=>clean(n).includes(forget[1]))
  if(notes.length!==1||forget[1].length<3)return {pl,text:t('Nie znalazłem jednej pasującej notatki. Podaj dokładniejszy fragment.','I could not identify a single note. Give me a longer excerpt.')}
  return {pl,text:t('Usunąć z pamięci tę notatkę? Zadania pozostaną.','Forget this note and keep the tasks?'),change:{forget:notes[0]}}
 }
 if(/^(?:wlacz|wylacz|turn on|turn off|enable|disable) (?:analize zadan|uczenie nawykow|planning patterns|codzienne pytanie o samopoczucie|daily check-ins)$/.test(s)){
  const enable=/^(?:wlacz|turn on|enable)/.test(s)
  if(/codzienne|daily/.test(s))return {pl,text:enable?t('Pytać codziennie o samopoczucie?','Ask about your day again?'):t('Wyłączyć codzienne pytanie?','Stop asking about your day?'),change:{muteCheck:!enable}}
  return {pl,text:enable?t('Zapisywać pory ukończenia, przesunięcia i rzeczywisty czas zadań oraz pory przyjętych i odrzuconych propozycji?','Track completion periods, postponements and actual task minutes, plus times of day for accepted and declined drafts?'):t('Wyłączyć analizę i usunąć zapisane obserwacje? Zadania zostaną.','Stop tracking and erase observations? Your tasks will remain.'),change:{learn:enable}}
 }
 const multi=raw.split(/\s*(?:[,;]\s*|\s+(?:a potem|a nast[eę]pnie|i|and then|and)\s+)(?=(?:dodaj|zaplanuj|ustaw|przypomnij|add|schedule|set|remind) )/iu)
 if(multi.length>1&&/^(?:dodaj|zaplanuj|ustaw|przypomnij|add|schedule|set|remind)\b/.test(s)&&!sensitiveText(s)&&!/(?:grupe|group|projekt|project)\b/.test(s)){
  const changes=multi.slice(0,6).map(x=>talk(x,p,now)?.change)
  if(multi.length>5||changes.some(c=>!c?.items?.length||c.project||c.memory||c.items.some(i=>i.private||!['Task','Study','Event','Alarm','Habit'].includes(i.kind))))return {pl,text:t('Nie rozumiem wszystkich części. Rozdziel je proszę, nic nie zapisuję.','I could not schedule all parts. Please split the request. Nothing saved.')}
  const items=changes.flatMap(c=>c!.items!)
  const clash=overlaps(p,items,dateKey(now))
  return {pl,text:clash?t('Godziny się nakładają. Sprawdź oba wpisy.','The times overlap. Check the entries.'):t('Sprawdź wszystkie wpisy przed zatwierdzeniem.','Please check all entries before saving.'),change:{items}}
 }
 let request=pick?.request||parse(raw)
 if(!request&&relative.test(s))request={name:'to',op:'move',arg:s,pl}
 if(!request)return
 const {op,name,arg}=request
 const say=(a:string,b:string)=>request!.pl?a:b
 const answer=(text:string,change?:Change):Dialogue=>({text,change,pl:request!.pl})
 if(pick&&/^(?:anuluj|nie|cancel|no|stop)$/.test(s))return answer(say('Bez zmian.','No changes made.'))
 const candidates=p.items.filter(i=>!i.private&&i.kind!=='Medication')
 const ref=/^(?:to|je|go|ten wpis|ostatnie zadanie|it|that|that one)$/.test(name)
 const found=ref?candidates.filter(i=>p.lastTasks?.includes(i.id)):candidates.filter(i=>clean(i.title)===name)
 const rows=pick?pick.ids.map(id=>candidates.find(i=>i.id===id)).filter((i):i is Item=>!!i):found
 if(!rows.length||pick&&pick.ids.length!==rows.length)return answer(say('Nie widzę takiego wpisu. Podaj jego pełny tytuł.','I could not find that entry. Give its full title.'))
 if(rows.length>8)return answer(say('Za dużo pasujących wpisów. Wybierz datę w kalendarzu.','Too many matches. Pick a date in Calendar.'))
 const options=rows.map((i,n)=>(n+1)+'. '+i.title+' · '+i.group+' · '+i.date+' '+i.time)
 const index=!pick?0:/^[1-8]$/.test(s)?Number(s)-1:/^(?:pierwsz\w*|first)$/.test(s)?0:/^(?:drug\w*|second)$/.test(s)?1:pick.options.findIndex(x=>x.trim()===raw.trim())
 if(rows.length>1&&(!pick||!rows[index]))return {...answer(say('Który wpis masz na myśli?','Which entry did you mean?')),pick:{request,options,ids:rows.map(i=>i.id)},choices:options}
 const i=rows[index],today=dateKey(now)
 const edit=()=>({...answer(say('Otwieram wpis. Sprawdź rodzaj i zakres zmiany.','Opening the entry. Check the type and scope of the change.')),editor:i})
 if(op==='edit')return edit()
 if(op==='remove'){
  if(i.repeat!=='Once'||i.bill||i.deposits?.length||i.kind==='Expense')return edit()
  return answer(say('Usunąć wpis wraz z jego powiązaniami?','Remove the entry and its links?'),{remove:i.id})
 }
 let next:Item={...i}
 let label=say('Sprawdź zmianę przed zapisem.','Check this change before saving.')
 if(op==='finish'||op==='reopen'){
  if(i.kind==='Expense'&&!i.bill||i.kind==='Goal'&&!i.objective||i.kind==='Shopping'&&i.value)return edit()
  const d=i.repeat==='Once'?i.date:today
  if(!occurs(i,d))return edit()
  const finish=op==='finish'
  if(finish===done(i,d))return answer(say('Ten wpis ma już taki status.','That entry already has this status.'))
  next.checks=finish?[...i.checks,d]:i.checks.filter(x=>x!==d)
  label=(finish?say('Oznaczyć jako wykonane','Mark complete'):say('Otworzyć ponownie','Reopen'))+' · '+d+'?'
 }else if(op==='move'){
  if(i.repeat!=='Once'||i.kind==='Expense'||done(i,i.date))return edit()
  const changed=adjust(i,arg,now)
  if(!changed||changed.date<today||changed.time&&new Date(changed.date+'T'+changed.time)<=now)return answer(say('Podaj przyszły termin, np. jutro o 15:30.','Give a future time, e.g. tomorrow at 15:30.'))
  next=changed
  if(overlaps(p,[next],today))label=say('Ten termin koliduje z planem. Sprawdź godzinę.','That time overlaps another entry. Check the time.')
 }else if(op==='rename'){
  if(arg.length>160||sensitiveText(arg))return edit()
  next.title=arg
 }else if(op==='priority'){
  const value=clean(arg)
  if(!/^(wysoki|sredni|niski|high|medium|low)$/.test(value))return answer(say('Wybierz wysoki, średni lub niski priorytet.','Choose high, medium or low priority.'))
  next.priority=/wysoki|high/.test(value)?'High':/niski|low/.test(value)?'Low':'Medium'
 }else if(op==='group'){
  const group=p.groups.find(g=>clean(g)===clean(arg))
  if(!group)return answer(say('Podaj nazwę istniejącej grupy.','Give the name of an existing group.'))
  next.group=group
 }else{
  if(i.kind==='Alarm'||i.kind==='Shopping'||i.kind==='Expense'&&!i.bill)return edit()
  next.remind=op==='alert'
  if(arg)next.time=arg.padStart(5,'0')
  if(next.remind&&!next.time)return answer(say('Podaj godzinę przypomnienia w formacie 14:30.','Include the reminder time, e.g. 14:30.'))
 }
 return answer(label,{items:[next]})
}
