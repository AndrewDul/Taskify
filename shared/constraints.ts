import {journeyTime,done,minutes,windowFor,validOrder,type Plan} from './planner.ts'
import {sensitiveText,clean,eligible} from './memory.ts'
import type {Reply} from './tasky.ts'

export function constraints(raw:string,p:Plan):(Reply&{pl:boolean})|undefined{
 const s=clean(raw.trim()).replace(/[.!?]+$/,'')
 const pl=!/\b(?:travel|journey|return from|breaks?|depends on|first|remove dependency|planning rules)\b/.test(s)
 const t=(a:string,b:string)=>pl?a:b
 const actual=s.match(/^(dojazd (?:na|do)|powrot z|travel to|return from) (.+?) (?:zajal(?: mi)?|trwal|took(?: me)?) (\d+) min\w*$/)
 const show=s.match(/^(?:ile trwa dojazd (?:na|do)|show journey for) (.+)$/)
 const clear=s.match(/^(?:usun pomiary dojazdu (?:na|do)|clear journey for) (.+)$/)
 if(actual||show||clear){
  const title=(actual?.[2]||show?.[1]||clear![1]).replace(/^["„]|["”]$/g,'')
  const candidates=p.items.filter(i=>i.kind==='Event'&&!i.private&&!sensitiveText([i.title,i.notes,i.group].join(' '))&&clean(i.title)===title)
  if(candidates.length!==1)return {pl,text:t('Podaj dokładny, unikalny tytuł wydarzenia.','Give the exact title of one event.')}
  const event=candidates[0]
  if(clear)return {pl,text:t('Usunąć pomiary dla ','Clear measured times for ')+event.title+'?',change:{journey:{id:event.id}}}
  const samples=event.journey?{...event.journey}:{out:[],back:[]}
  if(actual){
   const minutes=Number(actual[3])
   if(minutes>240)return {pl,text:t('Podaj czas od 0 do 240 minut.','Use 0 to 240 minutes.')}
   const side=/^(?:powrot|return)/.test(actual[1])?'back':'out'
   samples[side]=[...samples[side],minutes].slice(-5)
  }
  const item={...event,journey:samples}
  const text=event.title+' · '+t('dojazd ','travel ')+journeyTime(item,'out',p.travel)+t(' min, powrót ',' min, return ')+journeyTime(item,'back',p.travel)+' min.'
  return actual?{pl,text:text+t(' Zapisać pomiar?',' Save this measurement?'),change:{journey:{id:item.id,samples}}}:{pl,text}
 }
 const trip=s.match(/^(?:(?:uwzglednij |ustaw )?(\d+) min\w* (?:na )?dojazdu na spotkania|dojazd na spotkania (?:zajmuje mi |to )?(\d+) min\w*|(?:allow )?(\d+) min\w* travel (?:to|for) meetings)$/)
 const pause=s.match(/^(?:ustaw |zostaw |allow )?(\d+) min\w* (?:przerwy miedzy zadaniami|breaks? between tasks)$/)
 if(trip||pause){
  const n=Number(trip?.slice(1).find(Boolean)||pause?.[1])
  const max=trip?180:60
  if(n>max)return {pl,text:t('Podaj liczbę minut od 0 do ','Choose minutes from 0 to ')+max+'.'}
  return {pl,text:trip?t('Rezerwować przed i po każdym wydarzeniu po ','Allow travel before and after every event of ')+n+' min?':
   t('Ustawić minimalną przerwę między zadaniami na ','Set the minimum break between tasks to ')+n+' min?',change:trip?{travel:n}:{rest:n}}
 }
 if(/^(?:pokaz zasady planowania|show planning rules)$/.test(s)){
  const entries=new Map(p.items.filter(eligible).map(i=>[i.id,i.title]))
  const lines=p.items.filter(i=>i.after&&entries.has(i.after)&&entries.has(i.id)).map(i=>entries.get(i.after!)+' → '+i.title)
  return {pl,text:[t('Dojazd w każdą stronę','Travel each way')+' · '+(p.travel||0)+' min',t('Minimalna przerwa','Minimum break')+' · '+(p.rest||0)+' min',...lines].join('\n')}
 }
 const pair=s.match(/^(?:najpierw|first) (.+?),? (?:potem|pozniej|then) (.+)$/)
 const reverse=s.match(/^(.+?) (?:zalezy od|depends on) (.+)$/)
 const remove=s.match(/^(?:usun zaleznosc dla|remove dependency for) (.+)$/)
 if(!pair&&!reverse&&!remove)return
 const find=(name:string)=>{
  const hits=p.items.filter(i=>eligible(i)&&!done(i,i.date)&&clean(i.title)===name)
  return hits.length===1?hits[0]:undefined
 }
 const last=find(pair?.[2]||reverse?.[1]||remove![1])
 const first=find(pair?.[1]||reverse?.[2]||'')
 if(!last||!remove&&!first)return {pl,text:t('Podaj dokładne, jednoznaczne tytuły otwartych zadań.','Use unique, exact titles of open tasks.')}
 const order={id:last.id,after:first?.id}
 if(!validOrder(p.items.map(i=>i===last?{...i,after:order.after}:i)))
  return {pl,text:t('To utworzyłoby zamknięty cykl zależności.','That would create a circular dependency.')}
 if(first&&last.time&&!first.time)
  return {pl,text:t('Najpierw nadaj godzinę pierwszemu zadaniu.','Give the first task a time first.')}
 if(first&&last.time){
  const slot=windowFor(p.items,{...last,after:first.id},last.date,p.rest||0)
  if(!slot||minutes(last.time)<slot.start)return {pl,text:t('Obecne godziny na to nie pozwalają.','Existing times prevent this order.')}
 }
 return {pl,text:(remove?t('Usunąć zależność dla ','Remove dependency for ')+last.title:t('Zastosować kolejność ','Use this order ')+first!.title+' → '+last.title)+'?',change:{order}}
}
