import {briefKey,clean,isEpisode,sensitiveText,topic,withoutMemory} from './memory.ts'
import {dateKey,monday,shift,type Plan} from './planner.ts'
import type {Reply} from './tasky.ts'

type Point={day:string,recorded:string,note:string,key:string,until?:string}
const cache=new WeakMap<Plan,{rows:Point[],notes:string[],dates:string[],past:Plan['past']}>()
export function timeline(p:Plan){
 const cached=cache.get(p)
 if(cached&&cached.notes.length===p.memory.length&&cached.notes.every((note,i)=>note===p.memory[i]&&cached.dates[i]===(p.memoryDates?.[i]||''))&&
  cached.past?.length===p.past?.length&&!cached.past?.some(({note,from,until},i)=>{
   const old=p.past?.[i]
   return note!==old?.note||from!==old.from||until!==old.until
  }))return cached.rows
 const keys=new Set<string>(),rows:Point[]=[]
 for(const [i,note] of p.memory.entries()){
  if(sensitiveText(note))continue
  const recorded=p.memoryDates?.[i]||''
  const key=topic(note)
  if(key)keys.add(key)
  rows.push({note,key,recorded,day:isEpisode(note)?note.split(' · ')[1]:recorded})
 }
 const earlier=(p.past||[]).flatMap(({note,from,until})=>{
  const key=topic(note)
  return key&&keys.has(key)&&!sensitiveText(note)?[{key,note,day:from,recorded:from,until}]:[]
 })
 const ordered:Point[]=[...earlier,...rows].sort((a,b)=>a.day.localeCompare(b.day))
 cache.set(p,{rows:ordered,notes:p.memory.slice(),dates:p.memory.map((_,i)=>p.memoryDates?.[i]||''),past:p.past?.map(row=>({...row}))})
 return ordered
}
function date(word:string,today:string){
 if(/^(dzis|dzisiaj|today)$/.test(word))return today
 if(/^(wczoraj|yesterday)$/.test(word))return shift(today,-1)
 if(/^(przedwczoraj|the day before yesterday)$/.test(word))return shift(today,-2)
 if(/^\d{4}-\d\d-\d\d$/.test(word)&&dateKey(new Date(word+'T12:00'))===word)return word
}

export function timelineTurn(raw:string,p:Plan,today=dateKey()):(Reply&{pl:boolean})|undefined{
 if(withoutMemory(raw))return
 const s=clean(raw.trim()).replace(/[.?!]+$/,'')
 const pl=!/^(?:show|remember|what|my |how|when|turn |enable|disable|forget|i |yesterday|on |today|event |now |the day |tell me)/.test(s)
 const t=(a:string,b:string)=>pl?a:b
 const mode=s.match(/^(wlacz|wylacz|enable|disable|turn on|turn off) (?:historie pamieci|pamiec autobiograficzna|memory history|autobiographical memory)$/)
 if(mode){
  const history=/^(?:wlacz|enable|turn on)$/.test(mode[1])
  return {pl,text:history?t('Zachowywać poprzednie wersje zatwierdzonych preferencji, zainteresowań i ustaleń? Możesz później usunąć całą historię.','Keep older versions of approved preferences, interests and decisions? You can erase them later.'):
   t('Wyłączyć historię i usunąć poprzednie wersje? Aktualne notatki i wydarzenia zostaną.','Turn off history and erase older versions? Current notes and events will stay.'),change:{history}}
 }
 if(sensitiveText(s)||/\b(?:nie zapisuj|nie zapamietuj|nie chce|don.t|do not|moze|chyba|maybe|perhaps)\b/.test(s))return
 const body=raw.trim().replace(/^(?:zapami[eę]taj(?:,? [żz]e)?|remember(?: that)?)\s+/iu,'').replace(/[.!]+$/,'')
 const folded=clean(body)
 const interest=folded.match(/^(?:od teraz |teraz |now )?(?:moje (?:glowne )?zainteresowanie to |my (?:main )?interest is |najbardziej interesuje mnie |najbardziej interesuje sie |interesuje sie |i am most interested in |i am interested in )(.+)$/)
 const event=folded.match(/^(?:wydarzenie |event |on )?(wczoraj|przedwczoraj|dzis(?:iaj)?|yesterday|today|the day before yesterday|\d{4}-\d\d-\d\d)[,: ]+(.+)$/)
 const explicit=body!==raw.trim().replace(/[.!]+$/,'')
 if(!raw.includes('?')&&(interest||event&&(explicit||/^(?:wydarzenie |event )/.test(folded)||/^(?:zdal[ae]m|skonczyl[ae]m|ukonczyl[ae]m|rozpoczalem|rozpoczelam|poznal[ae]m|dostal[ae]m|i (?:finished|completed|passed|met|started)) /.test(event[2])))&&!/[\r\n]|\b(?:dodaj|przypomnij|ustaw|add|schedule|remind|instead)\b/.test(folded)){
  const day=event?date(event[1],today):today
  if(!day||day>today)return {pl,text:t('Podaj prawidłową datę przeszłego wydarzenia.','Give a valid date for a past event.')}
  const value=body.slice(-((interest?.[1]||event![2]).length)).trim()
  const note=interest?(pl?'Moje główne zainteresowanie to ':'My main interest is ')+value:
   (pl?'Wydarzenie':'Event')+' · '+day+' · '+value
  if(!value||note.length>300)return {pl,text:t('Podaj krótszą notatkę.','Use a shorter note.')}
  if(p.memory.some(n=>clean(n)===clean(note)))return {pl,text:t('Już to pamiętam.','I already remember that.')}
  return {pl,text:interest?t('Zapamiętać to jako Twoje główne zainteresowanie?','Remember this as your main interest?'):
   t('Zapamiętać to wydarzenie z podaną datą?','Remember this event with that date?'),change:{memory:note}}
 }
 const project=s.match(/^(?:jak zmienialy sie ustalenia (?:o projekcie|projektu)|co (?:wczesniej |poprzednio )ustalilismy (?:o projekcie|w projekcie)|historia projektu|what did we (?:originally |previously )?agree about project|history of project) (.+)$/)?.[1]
 const interests=/^(?:jak zmienialy sie moje zainteresowania|co mnie (?:wczesniej|kiedys) interesowalo|what were my interests|how have my interests changed)$/.test(s)
 const current=/^(?:co mnie (?:teraz )?najbardziej interesuje|jakie jest moje (?:glowne )?zainteresowanie|what is my main interest)$/.test(s)
 const preferences=/^(?:jak zmienialy sie moje preferencje|what were my preferences|how have my preferences changed)$/.test(s)
 const week=s.match(/^(?:co (?:sie wydarzylo|wydarzylo sie|robilem|robilam)|what (?:happened|did i do)) (w tym tygodniu|w zeszlym tygodniu|w poprzednim tygodniu|this week|last week)$/)?.[1]
 const start=week&&shift(monday(today),/tym|this/.test(week)?0:-7)
 const on=s.match(/^(?:co (?:sie wydarzylo|wydarzylo sie|robilem|robilam)|what (?:happened|did i do)) (?:on )?(wczoraj|dzis(?:iaj)?|przedwczoraj|today|yesterday|\d{4}-\d\d-\d\d)$/)?.[1]
 const history=s.match(/^(?:pokaz (?:moja )?(?:os czasu|historie pamieci)|show (?:my )?(?:timeline|memory history))(?: (?:dla|for) (.+))?$/)
 if(!project&&!interests&&!on&&!history&&!current&&!preferences&&!week)return
 const day=on&&date(on,today)
 const end=start&&shift(start,6)
 const rows=timeline(p).filter(r=>project?briefKey(r.note)===project:interests||current?r.key==='main-interest'&&(!current||!r.until):
  preferences?/^(?:time-|favourite-)/.test(r.key):
  start&&end?isEpisode(r.note)&&r.day>=start&&r.day<=end:
  on?r.day===day&&isEpisode(r.note):!history?.[1]||clean(r.note).includes(history[1]))
 if(!rows.length)return {pl,text:t('Nie mam na ten temat zatwierdzonych wspomnień.','I have no approved memories for that request.')}
 const label=t('Data nieznana','Unknown date')
 const lines=rows.slice(-12).map(row=>{
  const when=row.day||label
  const span=row.until?when+' → '+row.until:when
  const text=isEpisode(row.note)?row.note.split(' · ').slice(2).join(' · '):row.note
  const recorded=row.recorded&&row.recorded!==row.day?t(' (zapisano ',' (recorded ')+row.recorded+')':''
  return span+' · '+text+recorded
 })
 return {pl,text:(rows.length>12?t('Ostatnie 12 wpisów','Latest 12 entries')+'\n':'')+lines.join('\n')}
}
