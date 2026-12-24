import {overlaps} from './schedule.ts'
import {blank,dateKey,done,fit,freeSlots,minutes,onDay,rank,shift,type Item,type Plan} from './planner.ts'
import {activeMemory,activeProjects,briefKey,clean,memoryRequest,patterns,preferredStart,preferredTime,projectProgress,recall,requestsMemory,sensitiveText,sessionLength,searchMemory,studySuggestion,wellbeingText} from './memory.ts'
import {feedback,hasRule} from './feedback.ts'
import type {Reply} from './tasky.ts'
import {deadlineOffer} from './conversation.ts'

// Only the current question is kept in the tab. A plan is persisted on approval.
export type Question={
 topic:'trip'|'goal'|'routine'|'priorities'|'study'
 stage:'offer'|'place'|'date'|'travel'|'steps'|'routine'|'time'|'subject'
 pl:boolean; title?:string; due?:string; travel?:string; routine?:'pause'|'evening'|'appointment'
}
const yes=/^(?:tak|jasne|pewnie|ok|dobrze|chetnie|poprosze|tak prosze|tak poprosze|yes|yes please|please|sure|okay|go ahead|pomoz mi)[.!, ]*$/
export const decline=/^(?:nie|no|nie teraz|nie dziekuje|nie chce|nie trzeba|dziekuje nie|no thanks|not now|no thank you|stop|cancel|anuluj|skip|pomin)[.!, ]*$/
const months=['stycznia|january','lutego|february','marca|march','kwietnia|april','maja|may','czerwca|june','lipca|july','sierpnia|august','wrzesnia|september','pazdziernika|october','listopada|november','grudnia|december']
const dated=new RegExp('\\b(\\d{1,2}) ('+months.join('|')+')(?: (\\d{4}))?\\b')
const iso=/\b(\d{4})-(\d{2})-(\d{2})\b/
const ukDate=/\b(\d{1,2})[./](\d{1,2})[./](\d{4})\b/
// Every full or named date in a text and the place where it stands.
export function datesIn(s:string,today:string){
 const found:{date:string,at:number,text:string}[]=[]
 for(const re of [iso,ukDate,dated])for(const m of s.matchAll(new RegExp(re,'g'))){
  const date=dueDate(m[0],today)
  if(date)found.push({date,at:m.index,text:m[0]})
 }
 for(const m of s.matchAll(/\b(?:pojutrze|day after tomorrow|jutro|jutra|jutrzejsz\w*|tomorrow)\b/g))found.push({date:shift(today,/pojutrze|after/.test(m[0])?2:1),at:m.index,text:m[0]})
 return found
}
export const datePhrase=(s:string)=>s.match(iso)?.[0]||s.match(ukDate)?.[0]||s.match(dated)?.[0]
export function dueDate(s:string,today:string){
 const named=s.match(dated),uk=s.match(ukDate)
 let result=s.match(iso)?.[0]
 if(uk)result=uk[3]+'-'+uk[2].padStart(2,'0')+'-'+uk[1].padStart(2,'0')
 if(named){
  const month=months.findIndex(m=>m.split('|').includes(named[2]))+1
  const tail='-'+String(month).padStart(2,'0')+'-'+named[1].padStart(2,'0')
  result=(named[3]||today.slice(0,4))+tail
  if(!named[3]&&result<today)result=String(Number(today.slice(0,4))+1)+tail
 }
 if(result)return dateKey(new Date(result+'T12:00'))===result?result:undefined
 if(/\b(pojutrze|day after tomorrow)\b/.test(s))return shift(today,2)
 if(/\b(jutro|jutra|tomorrow)\b/.test(s))return shift(today,1)
 if(/\b(dzis|dzisiaj|today)\b/.test(s))return today
}
function destination(raw:string){
 const m=raw.match(/(?:\b(?:do|to)|\bna wyjazd do)\s+([\p{L}][\p{L}’' -]{0,55})/iu)
 return m?.[1].split(/\s+(?:na|w|we|od|za|jutro|pojutrze|for|on|from|in|next|tomorrow|by|i|and|samolotem|autem|pociągiem|pociagiem)\b/i)[0].trim()
}
function transport(s:string){
 if(/\b(samolot\w*|flight\w*|flying|fly|plane|lece|lecimy)\b/.test(s))return 'plane'
 if(/\b(pociag\w*|train|kolej\w*)\b/.test(s))return 'train'
 if(/\b(autem|samochod\w*|car|driving|drive)\b/.test(s))return 'car'
 if(/\b(inne|inaczej|autobus\w*|bus|other|coach|jeszcze nie wiem|undecided)\b/.test(s))return 'other'
}
const say=(d:Question,pl:string,en:string)=>d.pl?pl:en
export function nextQuestion(d:Question):Reply{
 const t=(pl:string,en:string)=>say(d,pl,en)
 const ask=(text:string,choices?:string[]):Reply=>({text,dialog:d,choices})
 if(d.stage==='offer'){
  const texts={
   trip:t('Chcesz, żebym pomógł Ci zorganizować wyjazd i ułożył listę przygotowań?','Would you like a trip checklist with dates and priorities?'),
   goal:t('Chcesz, żebym podzielił ten cel na mniejsze kroki i rozłożył je w czasie?','Shall I break this goal into steps and give them dates?'),
   priorities:t('Chcesz, żebym wybrał najważniejsze zadania na dzisiaj i znalazł na nie czas?','Shall I prioritise today’s tasks and look for free slots?'),
   routine:t('Chcesz, żebym pomógł zaplanować małą zmianę w codziennej rutynie? Możemy wybrać jedną rzecz, bez zapisywania opisu problemu.','Would you like help scheduling one small routine? We can do that without saving the details of what you shared.'),
   study:t('Mogę zaplanować czas na naukę i powtórki. Chcesz, żebym ułożył taki plan?','I can organise study and revision sessions. Shall we make a plan?')
  }
  return ask(texts[d.topic],d.pl?['Tak','Nie teraz']:['Yes','Not now'])
 }
 if(d.stage==='place')return ask(t('Dokąd jedziesz?','Where are you going?'))
 if(d.stage==='date')return ask(t(d.topic==='trip'?'Kiedy wyjeżdżasz?':'Jaki jest termin realizacji celu?',d.topic==='trip'?'When are you travelling?':'When do you want to finish?')+t(' Podaj datę, np. 15 stycznia lub RRRR-MM-DD.',' Use a date such as 15 January or YYYY-MM-DD.'))
 if(d.stage==='travel')return ask(t('Jak planujesz podróżować?','How will you travel?'),d.pl?['Samolotem','Pociągiem','Autem','Inaczej']:['Plane','Train','Car','Other'])
 if(d.stage==='routine')return ask(t('Co chcesz uwzględnić w prywatnej grupie Wellbeing?','What would you like in your private Wellbeing group?'),d.pl?['Wieczorne wyciszenie','Przerwa na oddech','Umówić wizytę']:['Wind down','Breathing break','Arrange an appointment'])
 if(d.stage==='time')return ask(t('O której godzinie chcesz dostać przypomnienie?','What time would you like a reminder?'))
 if(d.stage==='subject')return ask(t('Co konkretnie chcesz osiągnąć?','What exactly would you like to achieve?'))
 return ask(t('Jakie kroki są potrzebne? Wypisz je po przecinku w kolejności wykonania lub wybierz szkic.','Which steps will get you there? List them in order, separated by commas, or choose a draft.'),[t('Zaproponuj kroki','Suggest steps')])
}
function projectDraft(d:Question,p:Plan,today:string,steps?:string[]):Reply{
 const t=(pl:string,en:string)=>say(d,pl,en)
 const trip=d.topic==='trip',due=d.due!,title=(trip?t('Wyjazd · ','Trip · '):'')+d.title!
 const existing=activeProjects(p).find(x=>clean(x.title)===clean(title)&&x.due===due)
 if(existing)return {text:t('Ten plan już istnieje. Następny krok — ','This plan already exists. Next step — ')+projectProgress(p,existing).next?.title}
 const group=title.slice(0,42)
 const transportTask=d.travel==='plane'?t('Sprawdź lot, odprawę i limit bagażu','Check the flight, check-in and baggage allowance'):
  d.travel==='train'?t('Sprawdź rozkład i bilety na pociąg','Check train times and tickets'):
  d.travel==='car'?t('Zaplanuj trasę, postoje i parking','Plan your route, stops and parking'):
  t('Sprawdź połączenia i dojazd','Check transport options')
 const study=d.topic==='study'
 const tasks=steps||(study?[t('Określ zakres i zbierz materiały','Set the scope and gather materials'),t('Zaplanuj pierwszą sesję ćwiczeń','Do a first practice session'),t('Przećwicz trudniejsze zagadnienia','Practise the difficult topics'),t('Zrób ostatnią powtórkę','Do a final review')]:
 trip?[transportTask,t('Sprawdź dokumenty i rezerwacje','Check documents and reservations'),t('Przygotuj listę rzeczy i spakuj się','Make a packing list and pack'),t('Potwierdź godzinę i miejsce wyjazdu','Confirm the departure time and place')]:
 [t('Ustal pierwszy konkretny rezultat','Define the first deliverable'),t('Przygotuj pierwszą wersję','Prepare a first version'),t('Sprawdź wynik i nanieś poprawki','Review and refine the result'),t('Zamknij ostatni etap','Finish the final step')])
 const span=Math.round((Date.parse(due)-Date.parse(today))/86400000)
 const duration=trip?20:study?sessionLength(p,group):30
 const items=tasks.map((task,index)=>{
  const daysBefore=trip?[21,14,2,1][index]:Math.round(span*(1-index/Math.max(1,tasks.length-1)))
  const date=shift(due,-Math.min(span,daysBefore))
  const priority=index===0||index===tasks.length-1||date<=shift(today,1)?'High':'Medium'
  return {...blank(study?'Study':'Task',date,group),title:task,duration,priority} as Item
 })
 return {text:t('To propozycja. Sprawdź daty i priorytety przed zapisem.','Check these dates and priorities before saving.'),
  change:{items,groups:[group],project:{kind:trip?'Trip':'Goal',title,due,steps:items.map(i=>i.id)}}}
}
function routineDraft(d:Question,p:Plan,now:Date,s:string):Reply{
 const t=(pl:string,en:string)=>say(d,pl,en)
 const match=s.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/)
 if(!match)return {...nextQuestion(d),text:t('Podaj godzinę w formacie 24-godzinnym, np. 20:30.','Please give a 24-hour time, for example 20:30.')}
 const time=match[1].padStart(2,'0')+':'+match[2]
 const today=dateKey(now),date=dueDate(s,today)
 if(datePhrase(s)&&!date)return {...nextQuestion(d),text:t('Sprawdź datę i godzinę.','Check the date and time.')}
 const day=date||shift(today,minutes(time)<=now.getHours()*60+now.getMinutes()?1:0)
 if(day<today||new Date(day+'T'+time)<=now)return {...nextQuestion(d),text:t('Ta godzina już minęła. Podaj przyszły termin.','This time has passed. Please choose a future time.')}
 const once=d.routine==='appointment',duration=d.routine==='pause'?5:15
 const title=d.routine==='pause'?t('Przerwa na oddech','Breathing break'):once?t('Umów wizytę','Arrange an appointment'):t('Wieczorne wyciszenie','Wind down')
 const end=once?'':shift(day,6)
 const item:Item={...blank(once?'Task':'Habit',day,'Wellbeing'),title,time,end,duration,private:true,remind:true}
 if(overlaps(p,[item],today))return {...nextQuestion(d),text:t('Ten termin koliduje z planem. Wybierz inną godzinę.','That time clashes with your plan. Choose another time.')}
 return {text:once?t('Mogę przypomnieć o umówieniu wizyty. Niczego nie rezerwuję.','I can remind you to arrange the appointment. No booking will be made.'):
  t('Proponuję przypomnienie przez siedem dni. Powiadomienie ukryje tytuł.','Try this for seven days. Notifications will hide the title.'),
  change:{items:[item],groups:['Wellbeing']}}
}
function continuePlanning(d:Question,raw:string,p:Plan,now:Date):Reply{
 const s=clean(raw),today=dateKey(now)
 const t=(pl:string,en:string)=>say(d,pl,en)
 const ask=(stage:Question['stage'])=>nextQuestion({...d,stage})
 if(decline.test(s))return {text:t('W porządku. Niczego nie zapisuję.','No changes made.')}
 if(d.topic==='trip'){
  const date=dueDate(s,today)
  d={...d,due:datePhrase(s)?date:date||d.due,travel:transport(s)||d.travel}
 }
 switch(d.stage){
 case 'offer':
  if(!yes.test(s)){
   const consent=/^(tak|jasne|pewnie|ok|yes|sure)[,!. ]+/.test(s)
   if(d.topic!=='trip'||!consent||!d.due&&!d.travel||/\b(nie|bez|not|no|but|ale)\b/.test(s))return nextQuestion(d)
  }
  if(d.topic==='routine')return ask('routine')
  if(d.topic==='priorities'){
   const pending=onDay(p,today).filter(i=>!i.time&&!done(i,today)).sort((a,b)=>rank(a)-rank(b))
   if(!pending.length)return {text:t('Na dziś nie ma zadań bez godziny. Co chcesz zaplanować?','No untimed tasks today. What would you like to plan?')}
   const earliest=Math.max(preferredStart(preferredTime(activeMemory(p,today))),5*Math.ceil((now.getHours()*60+now.getMinutes()+1)/5))
   const items=fit(p,today,earliest).slice(0,hasRule(p.memory,'single')?1:3)
   return items.length?{text:t('Te zadania zmieszczą się w wolnych godzinach.','These priorities fit your free time.'),change:{items}}:
    {text:t('Dziś brakuje czasu. Najważniejsze zadanie — ','No space left today. First priority — ')+pending[0].title}
  }
  if(!d.title)return ask(d.topic==='trip'?'place':'subject')
  break
 case 'place':
 case 'subject':{
  const title=d.stage==='place'?(destination(raw)||raw.replace(/^(do|to) /i,'')):raw
  if(title.length>85||sensitiveText(title)||!/\p{L}/u.test(title))return nextQuestion(d)
  d={...d,title,due:dueDate(s,today)||d.due}
  break
 }
 case 'date':d={...d,due:dueDate(s,today)};break
 case 'travel':d={...d,travel:transport(s)};break
 case 'steps':{
  const steps=/^(zaproponuj|suggest)/.test(s)?undefined:raw.split(/[,;\n]/).map(v=>v.trim()).filter(Boolean)
  if(steps&&(!steps.length||steps.length>15||steps.some(v=>v.length>160||sensitiveText(v))))return nextQuestion(d)
  if(!d.due||d.due<today)return ask('date')
  return projectDraft(d,p,today,steps)
 }
 case 'routine':{
  const routine=/oddech|breath/.test(s)?'pause':/wizyt|appointment/.test(s)?'appointment':/wiecz|wycisz|wind down|sen|sleep/.test(s)?'evening':undefined
  return routine?nextQuestion({...d,stage:'time',routine}):nextQuestion(d)
 }
 case 'time':return routineDraft(d,p,now,s)
 }
 if(!d.due||d.due<=today)return ask('date')
 if(d.topic==='trip')return d.travel?projectDraft(d,p,today):ask('travel')
 return ask('steps')
}

export function organise(raw:string,p:Plan,now:Date,dialog?:Question):Reply|null{
 const s=clean(raw.trim().replace(/^tasky[ ,!]+/i,''))
 const today=dateKey(now)
 if(dialog&&!/^(?:tasky |dodaj |ustaw |utworz |zapamietaj |add |set |remember |plan my day|co (?:mam|pamietasz)|what (?:is|do|are) )/.test(s))return continuePlanning(dialog,raw,p,now)
 const about=s.match(/^(co ustalilismy|co pamietasz|what did we (?:agree|decide)|what do you remember) (?:o |dla |about |for )(?:projekcie |projektu |project )?(.+?)[?.!]?$/)
 if(about&&about[2]!=='mnie'&&about[2]!=='me'){
  const note=p.memory.find(m=>briefKey(m)===about[2])
  if(note&&!activeMemory(p,today).includes(note))return {text:(/^co /.test(s)?'To ustalenie wymaga sprawdzenia. Jaki jest aktualny termin?':'This decision needs review. What is the current deadline?')+'\n'+note}
  return {text:note||(!/ustalilismy|agree|decide/.test(s)&&searchMemory(p,about[2]).slice(0,5).join('\n'))||(/^co /.test(s)?'Nie mam zapisanych ustaleń dla tego tematu.':'I have no saved decisions for this topic.')}
 }
 if(memoryRequest(s))return {text:recall(p,!/^what|^show/.test(s),/cele|goals/.test(s))}
 if(/^(?:do czego (?:mamy )?wrocic|otwarte tematy|what should we revisit|open topics)\b/.test(s)){
  return {text:p.openTopics?.join('\n')||(/^(open|what)/.test(s)?'No open topics.':'Nie ma otwartych tematów.')}
 }
 const later=raw.trim().match(/^(wr[oó][cć]my (?:p[oó][zź]niej )?do|wr[oó][cć] do tego p[oó][zź]niej|let['’]s revisit|come back to)\s+(.+)$/i)
 if(later){
  const topic=later[2].trim(),pl=/^wr/i.test(later[1])
  if(sensitiveText(topic)||topic.length>300)return {text:pl?'Podaj krótki temat bez poufnych danych.':'Use a short topic without private details.'}
  if(p.openTopics?.some(t=>clean(t)===clean(topic)))return {text:pl?'Ten temat jest już na liście.':'That topic is already on the list.'}
  return {text:pl?'Zostawić ten temat na kolejną rozmowę?':'Keep this topic for our next conversation?',change:{topic}}
 }
 if(requestsMemory(s)){
  if(sensitiveText(s))return {text:/^remember/.test(s)?'Keep sensitive details out of planner memory.':'Nie zapisuję poufnych szczegółów w pamięci planera.'}
  return null
 }
 const offer=(topic:Question['topic'],pl:boolean,extra:Partial<Question>={})=>nextQuestion({topic,pl,stage:'offer',...extra})
 if(/^(?:dodaj |ustaw |przypomnij |add |set |remind |create |utworz |zapamietaj )/.test(s))return null
 if(!sensitiveText(s)){
  const offerDate=deadlineOffer(raw,p.memory,today)
  if(offerDate)return offerDate
  const preference=feedback(s)
  if(preference)return preference
  if(/^(?:co (?:zauwazyles|odkladam)|jak mi idzie|what (?:have you noticed|do i put off)|how am i doing)\b/.test(s)){
   const pl=/^(co |jak )/.test(s),t=(a:string,b:string)=>pl?a:b
   if(!p.learnPatterns)return {text:t('Możesz włączyć analizę zadań w Memory → Planning patterns.','Enable Planning patterns in Memory to review progress.')}
   const {total,completed,leading,delayed,typical}=patterns(p,today)
   const lines=[t('Ukończone zadania','Completed tasks')+' '+completed+'/'+total+'.']
   if(leading)lines.push(t('Najczęściej odhaczasz zadania '+({morning:'rano',afternoon:'po południu',evening:'wieczorem',night:'nocą'})[leading as 'morning'|'afternoon'|'evening'|'night']+'.','Most completions are marked in the '+leading+'.'))
   if(typical)lines.push(t('Mediana czasu nauki','Median study time')+' '+typical+' min.')
   if(delayed)lines.push(t('Kilka razy przesunięte zadanie','Repeatedly postponed task')+' — '+delayed.title+'. '+t('Napisz „Pomóż mi zacząć”, a znajdę 10 minut na pierwszy krok.','Say “Help me start” to find ten minutes for the first step.'))
   const suggestion=studySuggestion(p,pl)
   if(suggestion&&/^(co zauwazyles|what have you noticed)/.test(s))return {...suggestion,text:lines.concat(suggestion.text).join('\n')}
   return {text:lines.join('\n')}
  }
  if(/^(pomoz mi zaczac|help me start)[.!?]?$/.test(s)){
   const pl=s.startsWith('pomoz')
   const {delayed}=patterns(p,today)
   if(!delayed)return {text:pl?'Które zadanie chcesz zacząć?':'Which task would you like to start?'}
   const titles=['Pierwszy krok · ','First step · '].map(prefix=>(prefix+delayed.title).slice(0,160))
   const title=titles[pl?0:1]
   if(p.items.some(i=>i.group===delayed.group&&titles.includes(i.title)&&!done(i,i.date)))return {text:pl?'Masz już pierwszy krok w planie.':'There is already a first step in your plan.'}
   for(const date of [today,shift(today,1)]){
    const start=date===today?Math.max(540,Math.ceil((now.getHours()*60+now.getMinutes()+1)/5)*5):540
    const [time]=freeSlots(p,date,start,1260,10,1,0)
    if(time)return {text:pl?'Zarezerwować 10 minut na pierwszy krok?':'Reserve ten minutes for a first step?',
     change:{items:[{...blank('Task',date,delayed.group),time,title,duration:10,priority:'High'}]}}
   }
   return {text:pl?'Dziś i jutro brakuje 10 minut do 21:00. Który dzień sprawdzić?':'No ten-minute gap before 9 pm today or tomorrow. Which day should I check?'}
  }
 }
 if(/(?:zle|slabo|malo|gorzej) (?:spie|sypiam)|nie (?:moge|umiem) (?:spac|zasnac)|nie (?:wysypiam|wyspalem|wyspalam)|problem\w* (?:ze? )?(?:snem|zasypianiem)|stresuje sie|duzo stresu|zestresowan|przytlacz|bezsenn/.test(s))return offer('routine',true)
 if(/(?:not sleeping|sleeping (?:badly|poorly)|struggl\w* (?:to sleep|with sleep)|can(?:not|'t|’t) sleep|trouble sleeping|stressed|burnt out)/.test(s))return offer('routine',false)
 if(sensitiveText(s))return null
 const tutor=s.match(/^(wytlumacz|naucz mnie|wyjasnij|teach me|explain)\b/)
 if(tutor)return offer('study',!/^teach|^explain/.test(s),{title:raw.slice(tutor[0].length).trim().slice(0,80)})
 const tripPL=/\b(?:wyjazd\w*|wyjezdzam|wyjezdzamy|jade do|jedziemy do|lece do|poleciec do|pojechac do|urlop|wakacje|wybieram sie do|podroz\w*)\b/.test(s)
 const tripEN=/\b(?:trip|holiday|travelling to|travel to|flying to|going on vacation|going away)\b/.test(s)
 if((tripPL||tripEN)&&!/\b(?:nie jade|nie lece|nie planuje|odwol\w*|cancelled|not going|not travelling|zrezygnowalem)\b/.test(s)){
  if(/^(?:co |kiedy |jakie |pokaz |what |when |show )/.test(s)){
   const projects=activeProjects(p).filter(x=>x.kind==='Trip')
   if(projects.length)return {text:recall({...p,projects},tripPL,true)}
   return null
  }
  return offer('trip',tripPL,{title:destination(raw),due:dueDate(s,today),travel:transport(s)})
 }
 const goal=s.match(/^(moim celem jest|moj cel to|moj cel|chce osiagnac|chce skonczyc|chce ukonczyc|chce zrobic|chce stworzyc|chce zbudowac|chce nauczyc sie|chce zakonczyc|musze skonczyc|my goal is to|my goal is|i want to finish|i need to complete)\b/)
 if(goal){
  const title=raw.slice(goal[0].length).replace(/^[\s:]+/,'').split(/\s+(?:do|by|przed|before)\s+(?=\d|jutr|tomorrow)/i)[0].trim().slice(0,85)
  return offer(/nauczyc sie/.test(s)?'study':'goal',!/^i |^my /.test(s),{title,due:dueDate(s,today)})
 }
 if(/nie wiem od czego zaczac|nie ogarniam|mam za duzo (?:zadan|na glowie)|nie wyrabiam/.test(s))return offer('priorities',true)
 if(/too (?:many tasks|much on my plate)|overwhelmed|where (?:do i|to) start/.test(s))return offer('priorities',false)
 const pl=/^(?:mam na imie|nazywam sie|studiuje|pracuje jako|jestem (?:student|programist)|wole |najlepiej (?:pracuje|ucze)|zwykle )/.test(s)
 const en=/^(?:my name is|call me |i study |i work as |i am a student|i prefer |i (?:work|study) best|i usually )/.test(s)
 if((pl||en)&&raw.length<=300&&!raw.includes('?')&&!/nie zapamietuj|do not remember|don't remember/.test(s)){
  if(p.memory.some(x=>clean(x)===s))return {text:pl?'Już to pamiętam.':'I already remember this.'}
  return {text:pl?'Czy zapamiętać to przy układaniu kolejnych planów?':'Remember this for future plans?',change:{memory:raw.trim()}}
 }
 return null
}
