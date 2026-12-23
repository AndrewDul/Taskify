import {ordered,windowFor,dateKey,shift,minutes,done,freeSlots,busyIntervals,rank,type Plan,type Item} from './planner.ts'
import {eligible,clean,savedLength,sensitiveText} from './memory.ts'
import {hasRule,proposeAdjustment} from './feedback.ts'
import {choiceReport} from './choices.ts'
import {offerAllowed} from './outreach.ts'
import {pace,freeMinutes} from './day.ts'
import type {Reply} from './tasky.ts'

const subject=(i:Item)=>i.title.split(' · ')[0].replace(/^(?:nauka|study|learning|learn)\s+/i,'').trim()
export function learningReport(p:Plan,today:string,pl:boolean):Reply{
 const t=(a:string,b:string)=>pl?a:b
 if(!p.learnPatterns)return {text:t('Jeśli chcesz porównać tygodnie, włącz Tasky memory → Planning patterns.','To compare weeks, enable Tasky memory → Planning patterns.')}
 const rows=p.items.filter(i=>eligible(i)&&i.date>=shift(today,-28)&&i.date<today)
 const week=(n:number)=>{
  const tasks=rows.filter(i=>i.date>=shift(today,-7*n)&&i.date<shift(today,-7*(n-1)))
  return tasks.filter(i=>done(i,i.date)).length+' / '+tasks.length
 }
 const delayed=rows.filter(i=>(i.pattern?.moved||0)>=2)
 const lines=[t('Ostatnie 7 pełnych dni','Last 7 full days')+' · '+week(1),t('Poprzedni tydzień','Previous week')+' · '+week(2),
  t('Zadania przesuwane wielokrotnie w ostatnich 28 dniach','Tasks moved at least twice over 28 days')+' · '+delayed.length]
 if(delayed.length)lines.push(t('Najczęściej przekładasz','Most often postponed')+' · '+delayed.sort((a,b)=>b.pattern!.moved!-a.pattern!.moved!)[0].title)
 const groups=new Map<string,Item[]>()
 for(const i of rows){
  if(i.kind!=='Study'||!done(i,i.date)||!i.pattern?.actual)continue
  const key=clean(subject(i))
  if(key)groups.set(key,[...groups.get(key)||[],i])
 }
 for(const [key,items] of [...groups].sort((a,b)=>b[1].length-a[1].length)){
  if(items.length<3||savedLength(p,key)||hasRule(p.memory,'shortStudy')||hasRule(p.memory,'regularStudy'))continue
  const times=items.map(i=>i.pattern!.actual!).sort((a,b)=>a-b)
  const mid=Math.floor(times.length/2),typical=Math.round((times[mid]+times[times.length-1-mid])/2)
  const name=subject(items[0])
  if(typical<5||typical>180||items.filter(i=>Math.abs(i.duration-typical)>=10).length<Math.ceil(items.length*.7))continue
  lines.push(name+' · '+items.length+t(' ukończonych sesji. Mediana faktycznego czasu to ',' completed sessions. Median time was ')+typical+t(' min. Przyjąć tę długość dla tego tematu?',' min. Use this length for that subject?'))
  return {text:lines.join('\n'),change:{memory:t('Sesje','Sessions')+' · '+name+' · '+typical+' min'}}
 }
 return {text:lines.join('\n')}
}
export function signals(p:Plan,now=new Date(),pl=true,translate?:(key:string)=>string){
 const today=dateKey(now),minute=now.getHours()*60+now.getMinutes()+1,start=Math.max(480,minute)
 const t=(a:string,b:string)=>pl?a:translate?.(b)??b
 const open=p.items.filter(i=>eligible(i)&&!done(i,i.date))
 const late=open.filter(i=>i.date<today)
 const due=open.filter(i=>i.date===today&&(!i.time||minutes(i.time)+i.duration<=minute))
 const demand=due.reduce((n,i)=>n+i.duration,0)
 const available=new Map<string,number>()
 function capacityOn(day:string){
  if(available.has(day))return available.get(day)!
  const total=freeMinutes(p,day,day===today?start:480)
  available.set(day,total)
  return total
 }
 const free=capacityOn(today)
 const risks=(p.projects||[]).flatMap(project=>{
  if(sensitiveText(project.title)||project.due>shift(today,7))return []
  const tasks=open.filter(i=>project.steps.includes(i.id))
  if(!tasks.length)return []
  const after=tasks.some(i=>i.date>project.due||i.date<today)
  const waiting=tasks.filter(i=>!i.time||i.date<today)
  let capacity=0
  for(let d=today;d<=project.due;d=shift(d,1))capacity+=capacityOn(d)
  return after||project.due<=shift(today,1)||waiting.reduce((n,i)=>n+i.duration,0)>capacity?[{project,tasks}]:[]
 }).sort((a,b)=>a.project.due.localeCompare(b.project.due))
 const warnings:string[]=[]
 if(risks.length)warnings.push(t('Sprawdź termin','Check deadline')+' · '+risks[0].project.title+' · '+risks[0].project.due)
 if(late.length)warnings.push(t('Zaległe zadania','Overdue tasks')+' · '+late.length)
 if(demand>free)warnings.push(minute>1260?t('Pozostało na dziś','Unfinished today')+' · '+demand+' min':t('Do 21:00 brakuje ','Short by ')+(demand-free)+t(' min na dzisiejsze zadania.',' min before 9 pm.'))
 const friction=p.learnPatterns&&open.find(i=>i.date<=today&&(i.pattern?.moved||0)>=2)
 if(friction)warnings.push(t('Często odkładane','Often postponed')+' · '+friction.title)
 const candidates=[...new Set([...risks.flatMap(r=>r.tasks.filter(i=>!i.time||i.date<today||i.date>r.project.due)),...[...late,...due].sort((a,b)=>rank(a)-rank(b)||a.date.localeCompare(b.date))])]
 return {warnings,candidates,free,start,risks}
}
export function initiative(p:Plan,now:Date,pl:boolean){
 const today=dateKey(now),hour=now.getHours(),minute=hour*60+now.getMinutes()
 if(!offerAllowed(p,now))return
 if(busyIntervals(p,today,p.rest||0).some(b=>b.start<=minute&&minute<b.end))return
 const {warnings,candidates,risks,free}=signals(p,now,pl)
 if(!warnings.length||!candidates.length)return
 const late=candidates.filter(i=>i.date<today)
 const why=risks.length?(pl?'Zbliża się termin projektu lub już minął.':'A project deadline is close or has passed.'):
  late.length?(pl?'Zaległe zadania':'Overdue tasks')+' · '+late.length:
  free<candidates.reduce((n,i)=>n+i.duration,0)?(pl?'Dzisiaj brakuje czasu na wszystkie zadania.':'There’s more work than time left today.'):
  (pl?'Jedno z zadań było już kilka razy przekładane.':'One task has been postponed several times.')
 return why+(pl?' Chcesz, żebym poszukał wolnego terminu?':' Would you like me to look for a free slot?')
}
export function promptLine(p:Plan,now:Date,pl:boolean,translate?:(key:string)=>string){
 if(p.suggestions==='off'||p.snoozeUntil&&dateKey(now)<p.snoozeUntil)return
 return signals(p,now,pl,translate).warnings[0]
}
export function guidance(p:Plan,now:Date,pl:boolean):Reply{
 const t=(a:string,b:string)=>pl?a:b
 const {warnings,candidates,start,risks}=signals(p,now,pl)
 if(!warnings.length)return {text:t('Nie widzę zaległości ani zagrożonych terminów w najbliższych dniach.','I see no overdue tasks or immediate deadline risks.')}
 const changes:Item[]=[],today=dateKey(now)
 const trial={...p,items:p.items.slice()}
 const pulse=p.checkins?.findLast(c=>c.day===today)?.scores
 for(const item of ordered(candidates.slice(0,12))){
  const due=(p.projects||[]).filter(x=>x.steps.includes(item.id)).map(x=>x.due).sort()[0]
  const limit=due&&due<shift(today,6)?due:shift(today,6)
  for(let d=today;d<=limit;d=shift(d,1)){
   const gap=Math.max(p.rest||0,d===today&&pace(pulse)===10?15:5)
   const window=windowFor(trial.items,item,d,gap)
   if(!window)continue
   const time=freeSlots({...trial,items:trial.items.filter(i=>i.id!==item.id)},d,Math.max(d===today?start:480,window.start),Math.min(1260,window.end),item.duration,1,gap)[0]
   if(!time)continue
   const next={...item,time,date:d}
   trial.items[trial.items.indexOf(item)]=next
   changes.push(next);break
  }
  if(changes.length>=3)break
 }
 const info=warnings.join('\n')+'\n'
 if(!changes.length)return {text:info+(risks.length?t('Sprawdź termin projektu i zajęte godziny. Nie znalazłem bezpiecznej zmiany.','Check the deadline and existing appointments. I found no safe move.'):t('Nie znalazłem wolnego miejsca na cały blok w tym tygodniu.','I could not fit a full block in the next seven days.'))}
 return {text:info+t('Proponuję zacząć od tych zadań. Zachowam ich długość i zostawię spotkania na miejscu.','Let’s start with these tasks. I’ll keep their lengths and leave meetings in place.'),change:{items:changes}}
}

export type Support={private?:boolean,pl:boolean,mode:'listen'|'offer',subject?:'work'|'study'|'time'|'people'|'progress',turn?:number}
export type PersonalReply=Reply&{pl:boolean,support?:Support,reaction?:'cheer'|'listening'|'puzzled',focus?:number}
export function chatStyle(p:Plan){
 return hasRule(p.memory,'direct')?'direct':hasRule(p.memory,'warm')?'warm':'neutral'
}
export function social(q:string,p:Plan):PersonalReply|undefined{
 const s=clean(q.trim()).replace(/[.!?]+$/,'')
 const pl=!/^(?:use |be |talk |speak |i |i.m |thanks|thank |how |what |let.s|can |just |good |we |finally|tell )/.test(s)
 const t=(a:string,b:string)=>pl?a:b
 const tone=/^(?:mow|pisz|odpowiadaj|rozmawiaj|talk|speak|be|use)(?: (?:do mnie|ze mna|to me|a))? (?:bardziej |more )?(swobodnie|na luzie|cieplej|po kolezensku|rzeczowo|konkretnie|bez emocji|neutralnie|friendly|casually|direct|matter-of-fact|neutral)(?: tone)?$/.exec(s)?.[1]
 if(tone||/^(?:wroc do neutralnego tonu|use a neutral tone)$/.test(s)){
  const style=/neutral/.test(s)?'neutral':/rzeczowo|konkretnie|bez emocji|direct|matter-of-fact/.test(s)?'direct':'warm'
  return {pl,...proposeAdjustment(style,pl),text:t('Tak mam się do Ciebie zwracać?','Use this tone when we chat?')}
 }
 const style=chatStyle(p)
 const short=style==='direct'||hasRule(p.memory,'brief')
 if(/^(?:co u ciebie|jak sie masz|jak tam(?: u ciebie)?|co slychac(?: u ciebie)?|jak ci mija dzien|how are you|what.s up)$/.test(s))
  return {pl,text:short?t('Jestem gotowy. Co robimy?','Ready. What’s next?'):style==='warm'?t('Miś na posterunku! Jak Ci mija dzień?','Bear on duty! How’s your day going?'):t('Jestem tutaj. Jak Ci mija dzień?','I’m here. How’s your day going?'),support:{pl,mode:'listen'}}
 if(/^(?:dzieki|dziekuje|dziekuje ci|wielkie dzieki|super[,]? dzieki|dzieki za pomoc|bardzo dziekuje|thanks|thanks a lot|thank you)$/.test(s))
  return {pl,text:short?t('Proszę.','Of course.'):style==='warm'?t('Do usług! Trzymam za Ciebie łapki.','Any time. Paws crossed for you!'):t('Nie ma sprawy.','You’re welcome.')}
 if(/^(?:(?:chce|chcialbym|chcialabym|musze|potrzebuje|mozemy|moze) (?:tylko |po prostu |chwile |troche )?(?:pogadac|porozmawiac|sie wygadac)|pogadajmy(?: chwile)?|po prostu posluchaj|wysluchaj mnie|nie chce rad|can we talk|i (?:just )?want to talk|just listen|let.s talk)$/.test(s))
  return {pl,reaction:'listening',support:{pl,mode:'listen'},text:short?t('Słucham.','I’m listening.'):t('Słucham. Co Ci chodzi po głowie?','I’m listening. What’s on your mind?')}
 if(/^(?:udalo mi sie|dalem rade|dalam rade|w koncu mi wyszlo|mam dobra wiadomosc|zdal[ae]m egzamin|i did it|i passed|i finally managed|we did it)\b/.test(s)&&!/\b(?:nie|not|but|ale|dodaj|add|remind|przypomnij)\b/.test(s))
  return {pl,reaction:style==='direct'?undefined:'cheer',text:short?t('Gratulacje.','Congratulations.'):style==='warm'?t('Brawo! Przybijam łapkę. Co najbardziej Ci pomogło?','High paw! What helped you the most?'):t('Gratulacje! Co najbardziej Ci pomogło?','Well done! What helped the most?'),
   support:short?undefined:{pl,mode:'listen',subject:'progress'}}
}

function listening(s:string,state:Support,p:Plan):PersonalReply{
 const {pl}=state,t=(a:string,b:string)=>pl?a:b
 const subject=/nie zdaze|termin|deadline|spozni|brak czasu|no time/.test(s)?'time':
  /egzamin|nauk|uczelni|studi|exam|study|university/.test(s)?'study':
  /szef|kolezank|kolega|przyjaci|rodzin|boss|friend|family/.test(s)?'people':
  /prac[ayue]|projekt|work|project/.test(s)?'work':state.subject
 const turn=(state.turn||0)+1
 const follow=subject===state.subject&&turn>1
 const line=subject==='time'?follow?t('Co by Ci dało trochę oddechu przed terminem?','What would give you some room before the deadline?'):t('Presja czasu potrafi przytłoczyć. Co najbardziej Cię teraz pogania?','Time pressure can feel overwhelming. What feels most urgent?'):
  subject==='study'?follow?t('W którym momencie nauka robi się najtrudniejsza?','When does studying feel hardest?'):t('Jak Ci ostatnio idzie nauka?','How has studying been going lately?'):
  subject==='work'?follow?t('Co chciałoby się zmienić w tej sytuacji?','What would you like to change about it?'):t('Co się wydarzyło w pracy?','What happened at work?'):
  subject==='people'?t('Co najbardziej zostało Ci w głowie po tym spotkaniu?','What stayed with you from that interaction?'):
  subject==='progress'?t('Co z tego chcesz powtórzyć następnym razem?','What would you do again next time?'):
  turn%2?t('Co jest w tym dla Ciebie najważniejsze?','Which part matters to you most?'):t('Możesz opowiedzieć mi o tym więcej.','You can tell me more about that.')
 const quiet=/bez rad|nie chce rad|tylko posluchaj|nie pytaj|no advice|no questions|just listen/.test(s)
 return {pl,support:{pl,mode:'listen',subject,turn,private:true},reaction:'listening',choices:[t('Nie teraz','Not now')],
  text:quiet||turn%3===0?t('Słucham.','I’m listening.'):(!follow&&chatStyle(p)==='warm'&&!hasRule(p.memory,'brief')?t('Jestem z Tobą. ','I’m here. '):'')+line}
}

export function personal(q:string,p:Plan,state?:Support,now=new Date()):PersonalReply|undefined{
 const s=clean(q.trim()).replace(/^(?:(?:hej|tasky|sluchaj|wiesz co|hey|listen|kurcze)[, !]+)+/,'').replace(/[.!?]+$/,'')
 const pl=state?.pl??!/\b(i|today|feel|my|workload|deadline risks|overdue|suggestions|help|show|the|what|how|thank|thanks|let|overwhelmed|focus|check|turn|enable|disable|stop|weekly|review|plan ahead|i'm)\b/.test(s)
 const t=(a:string,b:string)=>pl?a:b
 if(/^(?:czego sie nauczyles|czego nauczyles sie o mnie|jakie pory wybieram|what have you learn(?:t|ed)(?: about me)?)$/.test(s))return {pl,...choiceReport(p,dateKey(now),pl)}
 if(/^(?:co mi (?:wychodzi|nie wychodzi|pomaga)|jak (?:mi szlo|sobie radze)|porownaj tygodnie|jak skuteczny|przeanalizuj (?:moje )?nawyki|how (?:did i do|effective)|compare (?:my )?weeks|weekly review|what works for me)/.test(s))return {pl,...learningReport(p,dateKey(now),pl)}
 if(/^(?:sprawdz (?:moj )?(?:plan|terminy|zaleglosci|obciazenie)|co jest zagrozone|co mi zalega|plan ratunkowy|pomoz mi nadrobic|check (?:my )?(?:workload|deadlines|plan)|plan ahead|catch up|overdue tasks)$/.test(s))return {pl,...guidance(p,now,pl)}
 if(/^(wylacz|wlacz|wycisz|ukryj|turn off|turn on|mute|enable|disable) (?:proaktywne |plan )?(?:sugestie|podpowiedzi|suggestions)( na tydzien| na dzis| for a week| today)?$/.test(s)){
  const enabled=/^(wlacz|turn on|enable)/.test(s)
  const until=/tydzien|week/.test(s)?shift(dateKey(now),7):/dzis|today/.test(s)?shift(dateKey(now),1):undefined
  return {pl,text:enabled?t('Włączyć wskazówki o planie?','Enable planner suggestions?'):until?t('Wyciszyć wskazówki do ','Mute suggestions until ')+until+'?':p.outreach?t('Wyłączyć sugestie i usunąć reguły oraz historię reakcji?','Turn off suggestions and erase the rules and response history?'):t('Wyłączyć podpowiedzi o planie?','Turn off planner suggestions?'),
   change:{nudges:{mode:enabled||until?'on':'off',until:enabled?undefined:until}}}
 }
 if(state&&/^(nie|nie teraz|dziekuje|dzieki|stop|anuluj|no|not now|cancel|thanks)$/.test(s))
  return {pl,text:t('Jasne. Zostawiam plan bez zmian.','Of course. I’ll leave your plan as it is.')}
 const distress=/przytlacz|przerasta|za duzo na glowie|mam dosc|nic mi (?:dzis )?nie wychodzi|brak mi sil|nie mam (?:juz )?sily|jestem (?:zly|smutn|zirytowan|sfrustrowan)|wszystko mnie (?:denerwuje|wkurza)|stresuje|overwhelm|too much on my plate|i.m (?:upset|frustrated|angry|sad|stressed)/.test(s)
 if(!state&&!distress)return
 if(!state&&/nie (?:jestem|czuje)|not (?:feeling |really )?(?:overwhelm|sad|upset|frustrat)/.test(s))return
 const minutesMatch=s.match(/\b(\d{1,3})\s*min/)
 if(state?.mode==='offer'&&/^(?:chce pogadac|pogadajmy|po prostu posluchaj|tylko pogadac|just listen|let.s talk|talk)$/.test(s)){
  return {pl,support:{pl,mode:'listen',private:true},text:t('Jestem tutaj. Co było dziś najtrudniejsze? Możesz opisać tylko tyle, ile chcesz.','I’m here. What was the hardest part of today? Share as much or as little as you want.')}
 }
 if(state&&/^(?:uporzadkuj plan|pomoz mi z planem|plan|sort out my plan|help me plan)$/.test(s))return {pl,...guidance(p,now,pl)}
 if(state&&/^(?:maly krok|jeden maly krok|small step|one small step)$/.test(s)||state?.mode==='offer'&&/^(tak|yes|sprobujmy|dobra)$/.test(s)||minutesMatch&&state?.mode!=='listen'&&(state||distress)){
  const {candidates,free,start}=signals(p,now,pl)
  const candidate=candidates[0]
  const limit=Math.min(10,Number(minutesMatch?.[1]||10),pace(p.checkins?.filter(c=>c.day===dateKey(now)).at(-1)?.scores),candidate?.duration||10)
  const at=freeSlots(p,dateKey(now),start,1260,limit,1,0)[0]
  if(!free||!at)return {pl,text:t('Nie widzę teraz miejsca przed 21:00. Możemy wrócić do tego jutro.','There is no free slot before 9 pm. We can try tomorrow.')}
  return {pl,text:(candidate?t('Na początek tylko ','Let’s start with ')+candidate.title:t('Na początek wybierz jedną prostą rzecz','Pick one easy thing'))+' · '+limit+' min · '+at+'. '+t('To propozycja. Kiedy zechcesz, napisz „skupienie '+limit+' minut”.','When ready, say “focus '+limit+' minutes”.')}
 }
 if(state&&/^(dodaj|zaplanuj|ustaw|otworz|add|plan|open|set|przeloz|move|zapamietaj|remember|skupienie|focus|przypomnij|remind|zapomnij|forget|co pamietasz|what do you remember)\b/.test(s))return
 if(state?.mode==='listen')return social(q,p)??listening(s,state,p)
 const echo=/nie zdaze|termin|deadline|spozni/.test(s)?t('Presja czasu potrafi przytłoczyć.','Time pressure can feel overwhelming.'):
  /wkurz|zly|frustr|angry|denerw/.test(s)?t('Słyszę, że to Cię frustruje.','I hear how frustrating that is.'):
  state?t('Dziękuję, że mi o tym mówisz. Nie musimy od razu wszystkiego rozwiązywać.','Thanks for telling me. We don’t have to solve everything at once.'):
  t('Brzmi jak trudny dzień. Możemy na chwilę zwolnić.','That sounds like a difficult day. We can slow down.')
 return {pl,text:echo+' '+t('Chcesz pogadać, wybrać mały krok czy przejrzeć plan?','Would you like to talk, pick one small step or review the plan?'),
  support:{pl,mode:'offer'},choices:pl?['Pogadajmy','Mały krok','Uporządkuj plan','Nie teraz']:['Let’s talk','Small step','Sort out my plan','Not now']}
}
