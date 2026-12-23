import {clean,sensitiveText} from './memory.ts'
import {blank,busyIntervals,clock,dateKey,monday,shift,type Item,type Plan,type Pulse} from './planner.ts'
import {datePhrase,dueDate} from './organiser.ts'
import {pace} from './day.ts'
import {readTiming} from './timing.ts'
import type {Reply} from './tasky.ts'

export const chatLimit=16000
type Work={date:string,description:string,study:boolean}
type Request={pl:boolean,work:Work[],project:string,exam:string[],subject:string,start:number,end:number,block:number,rest:number}
type Turn=Reply&{pl:boolean,pending?:Request}
const weekdays=['monday|poniedzialek','tuesday|wtorek','wednesday|sroda|srode','thursday|czwartek','friday|piatek','saturday|sobota|sobote','sunday|niedziela|niedziele']
const marker=/\b(?:(?:w |we |on )?(?:poniedzialek|wtorek|srod[ae]|czwartek|piatek|sobot[ae]|niedziel[ae]|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(?:the )?day after tomorrow|jutro|tomorrow|pojutrze|dzis(?:iaj)?|today|(?:the )?(?:next|following) day|(?:kolejnego|nastepnego) dnia|(?:kolejny|nastepny) dzien|za \d+ dni|in \d+ days?)\b/g
const hours=/(?<![\d.:-])\b(?:(?:miedzy|od|from|between)\s+)?(\d{1,2})(?::(\d\d))?\s*(rano|w nocy|wieczorem|am|pm)?\s*(?:a|do|to|and|[-–])\s*(\d{1,2})(?::(\d\d))?\s*(rano|w nocy|wieczorem|am|pm)?\b/
const pause=/\b(?:przerw\w*|breaks?|odpoczyn\w*)\b/
const exam=/\b(?:assessment\w*|assesment\w*|egzamin\w*|kolokwium|zaliczeni\w*|exams?|deadline)\b/
const study=/\b(?:uczyc sie|powtarzac|ucze sie|nauk[aie]|study|revise|revision|learn|learning|studying)\b/
function workDate(key:string,today:string,previous:string){
 const day=weekdays.findIndex(names=>names.split('|').includes(key.replace(/^(?:on |w |we )/,'')))
 if(day>=0){
  const date=shift(monday(previous),day)
  return date<previous?shift(date,7):date
 }
 const distance=key.match(/\d+/)
 if(distance)return shift(today,Math.min(61,Number(distance[0])))
 return dueDate(key,today)??shift(previous,1)
}
const trim=(s:string)=>s.replace(/^[\s,.:;–!?-]+|[\s,.:;–!?-]+$/g,'').trim()

// Correct only structural words. Keep the original offsets to preserve names and free text.
const cues=['pojutrze','jutro','tomorrow','following','kolejnego','nastepnego','miedzy','between','przerwy','breaks','godzine','godziny','minutes','minut','assessment','egzamin','tygodnia','uczyc','zaplanowac','zaplanuj','schedule']
function close(a:string,b:string){
 if(Math.abs(a.length-b.length)>1)return false
 if(a.length<b.length)return close(b,a)
 let i=0
 while(i<b.length&&a[i]===b[i])i++
 return a.slice(i+1)===b.slice(i+Number(a.length===b.length))||
  a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2)
}
function normalise(raw:string){
 const offsets:number[]=[]
 let s='',at=0
 for(const m of clean(raw).matchAll(/[a-z]{4,}/g)){
  const word=m[0]
  const fixed=cues.includes(word)?word:cues.find(c=>close(c,word))||word
  s+=clean(raw.slice(at,m.index))
  offsets[s.length]=m.index
  s+=fixed
  at=m.index+word.length
  offsets[s.length]=at
 }
 s+=clean(raw.slice(at))
 const pos=(i:number)=>{let j=i;while(j>0&&offsets[j]===undefined)j--;return (offsets[j]||0)+i-j}
 return {s,slice:(from:number,to:number)=>raw.slice(pos(from),pos(to))}
}
function windowMinutes(m:RegExpMatchArray){
 const minute=(h:number,min:number,period:string)=>{
  if(h>23||min>59||period&&h>12&&/am|pm/.test(period))return NaN
  if(/pm|wieczorem/.test(period)&&h<12)h+=12
  if(/am|w nocy/.test(period)&&h===12)h=0
  return h*60+min
 }
 const start=minute(+m[1],+(m[2]||0),m[3]),stop=minute(+m[4],+(m[5]||0),m[6])
 const end=stop<start&&stop<=360?stop+1440:stop
 return {start,end}
}
function rhythm(s:string){
 const every=s.match(/\b(?:co|every|after|po)\s+(\d+|jedna|an?|one|each)?\s*(godzin\w*|h(?:ours?)?|min\w*)\b/)
 const block=(Number(every?.[1])||1)*(every?.[2].startsWith('min')?1:60)
 const rest=s.replace(every?.[0]||'','').match(/(\d+)[ -]*(?:min\w*|m)\b/)
 return {block,rest:rest?Number(rest[1]):10}
}
function deadlines(text:string,today:string){
 text=text.replace(/\b(january|february|march|april|may|june|july|august|september|october|november|december) (\d{1,2})(?:st|nd|rd|th)?(?:,)?\b/g,'$2 $1')
 const dates:string[]=[]
 let phrase
 while((phrase=datePhrase(text))){
  const date=dueDate(phrase,today)
  if(!date)return ['']
  if(dates.length&&/\b(?:jednak|poprawka|actually|correction|instead)\b/.test(text.split(phrase)[0]))dates.length=0
  dates.push(date)
  text=text.slice(text.indexOf(phrase)+phrase.length)
 }
 return [...new Set(dates)]
}

function extract(raw:string,today:string):Request|undefined{
 const {s,slice}=normalise(raw)
 const marks=[...s.matchAll(marker)]
 const range=s.match(hours)
 if(!marks.length||marks.length<2&&(!range||!pause.test(s))||
  !/\b(?:planuj\w*|zaplan\w*|rozplan\w*|uloz\w*|ogar[nm]\w*|pomoz\w*|organiz\w*|plan\w*|schedule|help|fit|chce|need|musze)\b/.test(s))return
 if(marks.length<2&&(raw.length<120||!/[;,]|\band then\b/.test(s)))return
 if(!range&&!pause.test(s)&&raw.length<125)return
 const pl=/\b(?:jutro|dzis\w*|pojutrze|dnia|chce|juz|przerw\w*|miedzy|musze|uloz|planowac|rozplanuj|zaplanuj|od|poniedzialek|wtorek|srode|czwartek|piatek)\b/.test(s)
 const first=marks[0].index
 const named=s.slice(0,first).match(/\b(?:gra|gre|projektem|projekt|project|game|book|ksiazka)\s+([^.,!?;]{1,42})/)
 const project=named?trim(slice(named.index!+named[0].length-named[1].length,named.index!+named[0].length)):''
 const work:Work[]=[]
 let date=today,subject='',examDates:string[]=[]
 const cut=s.slice(first).search(/\b(?:kazdego dnia|codziennie moge|mam czas|i nie wiem|nie wiem ile|jestem dostepn\w*|i(?: am|'m) (?:free|available)|every day i|my availability|pomoz\w* mi|can you help)\b/)
 const breaks=s.search(pause)
 const end=Math.min(...[range?.index,breaks,first+cut].filter((n):n is number=>n!==undefined&&n>first),s.length)
 const limit=s.slice(first,end)
 const final=limit.search(exam)
 const school=limit.search(/\b(?:jeszcze do tego|do tego musze|poza tym|univer\w*|uniwer\w*|na uczelni|college|also (?:i |need |have )?|do konca tygodnia|by (?:the )?end of (?:the )?week)\b/)
 const split=school>=0&&study.test(limit.slice(school))&&/konca tygodnia|end of (?:the )?week/.test(limit.slice(school))?school:-1
 const stop=first+Math.min(...[split,final].filter(n=>n>=0),limit.length)
 if(exam.test(s))examDates=deadlines(s,today)
 if(!examDates.length&&final>=0)examDates=['']
 for(const [i,m] of marks.entries()){
  if(m.index>=stop){
   // A day after a constraint must never silently disappear from the draft.
   if(m[0]!=='today'&&!/^dzis/.test(m[0]))work.push({date,description:'',study:false})
   break
  }
  const key=m[0]
  date=workDate(key,today,date)
  const from=m.index+key.length,to=Math.min(marks[i+1]?.index??stop,stop)
  const body=s.slice(from,to)
  const prefix=body.match(/^[\s,.:-]*(?:ja |i |potem |then |the |chce |musze |mam |bede |need to |want to |will |have to )*/)?.[0]||''
  const description=trim(slice(from+prefix.length,to)).replace(/\s+(?:a|i|and|then|bo mam|mam|my|i have an?|a potem)$/i,'')
  work.push({date,description,study:study.test(body)})
 }
 if(split>=0){
  const from=first+split
  const chunk=s.slice(from,end)
  const learn=chunk.match(study)!
  const start=from+learn.index!+learn[0].length
  const tail=s.slice(start,end).search(/\b(?:bo mam|mam |do konca tygodnia|by (?:the )?end|for (?:my |an? )?(?:exam|assessment)|my (?:exam|assessment)|egzamin|assessment)\b/)
  subject=trim(slice(start,tail<0?end:start+tail))
  const sunday=shift(monday(today),6)
  if(sunday<work[0]?.date)work.push({date:today,description:'',study:true})
  for(let d=work[0]?.date||today;d<=sunday&&d<=shift(today,6);d=shift(d,1)){
   work.push({date:d,description:subject,study:true})
  }
 }
 return {pl,project,subject,exam:examDates,work,...(range?windowMinutes(range):{start:540,end:1020}),...rhythm(breaks>=0?s.slice(Math.max(0,breaks-15)):'')}
}

function chunks(s:string){
 const parts:string[]=[]
 for(const part of s.split(/[,;]\s*|\s+(?:oraz|and then|a potem)\s+/i).map(trim).filter(Boolean)){
  const last=parts.at(-1)
  if(last&&last.length+part.length<95&&last.split(', ').length<2)parts[parts.length-1]+=', '+part
  else parts.push(part)
 }
 return parts
}

function schedule(req:Request,p:Plan,now:Date,pulse?:Pulse,adapt=true):Turn{
 const {pl,work,project,start,end,exam,subject}=req
 const t=(a:string,b:string)=>pl?a:b
 const retry=(text:string,choices?:string[])=>({pl,text,pending:req,choices})
 const today=dateKey(now)
 const fmt=(date:string)=>new Date(date+'T12:00').toLocaleDateString(pl?'pl-PL':'en-GB',{day:'numeric',month:'long'})
 const tired=pace(pulse)===10
 const block=tired?Math.min(25,req.block):req.block
 const rest=Math.max(req.rest,p.rest||0)
 if(!work.length||work.some(w=>!w.description||w.date<today||w.date>shift(today,60))||work.length>40)
  return {pl,text:t('Podaj proszę zadania przy każdym dniu, na najbliższe dwa miesiące.','Please include a task for each day within the next two months.')}
 if(!(end>start))return retry(t('W jakich godzinach masz czas? Napisz np. „od 9 do 16”.','When are you free? Try “from 9 to 16”.'))
 if(block<5||block>240||rest>120||rest<1)return retry(t('Jak często i na ile minut chcesz robić przerwy?','How often and for how long should I schedule breaks?'))
 if(exam.length>1||exam[0]===''||exam[0]<today){
  const options=exam.filter(d=>d>=today)
  const outline=[project||work[0].description.slice(0,55),subject,clock(start)+'–'+clock(end),block+t(' min pracy i ',' min work and ')+rest+t(' min przerwy',' min rest')].filter(Boolean)
  return retry(t('Mam już zadania i czas na naukę. ','I’ve got the tasks and study time. ')+outline.join(' · ')+'. '+(options.length>1?
   t('Który termin zaliczenia przyjąć? ','Which deadline should I use? ')+options.map(fmt).join(t(' czy ',' or '))+'?':
   t('Jaka jest poprawna data zaliczenia?','What is the correct deadline?')),options.length?options:undefined)
 }
 const items:Item[]=[],summary:string[]=[]
 const scheduled=work.filter(w=>!subject||!exam[0]||w.description!==subject||w.date<exam[0])
 if(subject&&!scheduled.some(w=>w.study))return retry(t('Zaliczenie wypada przed nauką. Kiedy jest zaliczenie?','The assessment comes before the study sessions. When is it due?'))
 let studyMinutes=0,total=0
 for(const day of [...new Set(scheduled.map(w=>w.date))].sort()){
  const blocked=busyIntervals({...p,items:p.items.concat(items)},day,rest)
  let cursor=Math.max(start,day===today?now.getHours()*60+now.getMinutes()+1:0)
  let from=-1
  for(const w of scheduled.filter(w=>w.date===day)){
   const timing=readTiming(w.description,day,pl)
   if('error' in timing)return {pl,text:fmt(day)+' · '+timing.error}
   const parts=timing.duration||w.study?[trim(timing.text)]:chunks(w.description)
   for(const part of parts){
    if(!part||part.length>1200||/\b(?:o|at)\s+\d{1,2}\b/.test(clean(part)))return {pl,text:fmt(day)+' · '+t('Podaj osobno zadania o stałych godzinach i długie listy.','Please separate fixed appointments and long lists.')}
    let left=timing.duration||block,index=0
    if(timing.time)cursor=Math.max(cursor,Number(timing.time.slice(0,2))*60+Number(timing.time.slice(3)))
    while(left>0){
     const duration=Math.min(block,left)
     for(const b of blocked){
      if(cursor+duration<=b.start)break
      if(cursor<b.end)cursor=b.end
     }
     if(cursor+duration>end||timing.time&&cursor%1440!==Number(timing.time.slice(0,2))*60+Number(timing.time.slice(3))&&index===0){
      if(adapt&&!timing.time){
       for(const shorter of [50,45,30,25].filter(n=>n<block)){
        const alt=schedule({...req,block:shorter},p,now,pulse,false)
        if(alt.change)return {...alt,text:t('Pełne bloki się nie mieszczą. Mogę skrócić je do ','Full sessions won’t fit. I can shorten them to ')+shorter+' min. '+alt.text}
       }
      }
      return retry(fmt(day)+' · '+t('Brakuje miejsca na „','There is no room for “')+part.slice(0,75)+t('”. Podaj szerszy zakres godzin lub krótsze bloki, np. „przerwy co 30 minut na 10 minut”.','”. Try a wider window or shorter blocks, e.g. “breaks every 30 minutes for 10 minutes”.'))
     }
     if(items.length>=80)return {pl,text:t('To ponad 80 bloków. Podzielmy plan na tygodnie.','That is over 80 blocks. Let’s plan one week at a time.')}
     const date=shift(day,Math.floor(cursor/1440)),time=clock(cursor)
     const label=w.study?t('Nauka','Study'):project
     const detail=part.replace(/^(?:oraz |and )/i,'').replace(/^(?:doda[cć]|zrobi[cć]|przygotowa[cć]|stworzy[cć]|zaprojektowa[cć])\s+(?=.{3})/i,'')
     const title=(label?label+' · ':'')+detail
     const item=blank(w.study?'Study':'Task',date,w.study?'University':project||'Work')
     items.push({...item,title:(title.length>150?title.slice(0,149)+'…':title)+(timing.duration&&timing.duration>block?' · '+(++index):''),notes:title.length>150?part:'',time,duration})
     total+=duration
     if(w.study)studyMinutes+=duration
     if(from<0)from=cursor
     cursor+=duration+rest
     left-=duration
    }
   }
  }
  summary.push(fmt(day)+' '+clock(from)+'–'+clock(cursor-rest))
 }
 const due=exam[0]
 if(due){
  const title=t('Zaliczenie','Assessment')+(subject?' · '+subject:'')
  items.push({...blank('Event',due,'University'),title:title.slice(0,160),notes:subject})
 }
 const span=(n:number)=>[n>=60?Math.floor(n/60)+' h':'',n%60?n%60+' min':''].filter(Boolean).join(' ')
 const allocation=[total>studyMinutes?(project||t('Praca','Work'))+' '+span(total-studyMinutes):'',studyMinutes?t('Nauka ','Study ')+span(studyMinutes):''].filter(Boolean)
 const lead=tired?t('Proponuję krótsze bloki. ','I suggest shorter sessions. '):t('Proponuję taki podział. ','Here’s how I’d split it. ')
 const text=lead+allocation.join(', ')+'. '+summary.join(', ')+'. '+t('Po każdych ','After every ')+block+t(' min zostawiam co najmniej ',' min I’ve left at least ')+rest+t(' min przerwy.',' min to rest.')+(due?t(' Zaliczenie ',' Assessment ')+fmt(due)+'.':'')+t(' Pasuje Ci taki plan?','Does that work for you?')
 return {pl,text,change:{items},pending:req}
}

// A clarification lives only in the open conversation. Always rerun the calendar check.
export function planningTurn(raw:string,p:Plan,now=new Date(),pulse?:Pulse,previous?:Request):Turn|undefined{
 const today=dateKey(now)
 const input=raw.normalize('NFC').trim().replace(/\s+/g,' ')
 const s=clean(input)
 if(/^(?:jak (?:mozesz|moglbys) (?:mi )?pom[ou]c|w czym (?:mi )?pomozesz|co potrafisz|what can you do|how can you help)(?: mi| me)?[?!. ]*$/.test(s)){
  const pl=!/^(?:what|how)/.test(s)
  return {pl,text:pl?'Mogę rozłożyć kilka spraw na dni, znaleźć czas na naukę i odpoczynek, przypomnieć o ważnych rzeczach albo sprawdzić budżet. Opowiedz, co masz na głowie. Przed zapisem pokażę Ci propozycję.':'I can fit tasks around your day, make time for study and breaks, set reminders or review your budget. What’s on your mind? I’ll show you a draft before saving.'}
 }
 if(previous&&input.length<140){
  const date=dueDate(s,today)??previous.exam.find(d=>d&&String(+d.slice(-2))===s.replace(/[.!?]/g,''))
  const range=s.match(hours)
  const pauseChange=pause.test(s)&&/\d/.test(s)
  if(!s.match(marker)&&(date&&previous.exam.length||range||pauseChange)){
   const req={...previous,...(range?windowMinutes(range):{}),...(pauseChange?rhythm(s):{})}
   if(date&&previous.exam.length)req.exam=[date]
   return schedule(req,p,now,pulse)
  }
 }
 if(input.length<40||input.length>chatLimit)return
 const req=extract(input,today)
 if(!req)return
 if(sensitiveText(input))return {pl:req.pl,text:req.pl?'Oddziel proszę prywatne informacje od listy zadań. Zachowam je poza planem.':'Please separate private details from the task list. I’ll keep them out of the plan.'}
 return schedule(req,p,now,pulse)
}
