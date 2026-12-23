import {blank,clock,dateKey,freeSlots,minutes,shift,type Item,type Plan} from './planner.ts'
import {editList,listParts} from './list-edit.ts'
import {clean,sensitiveText} from './memory.ts'
import {hours,marker,windowMinutes,workDate} from './calendar-words.ts'
import {readTiming} from './timing.ts'
import type {Reply} from './tasky.ts'

export type DayList={pl:boolean,date:string,parts:string[],start?:number,end?:number}
type DayReply=Reply&{pl:boolean,list:DayList}

// A loose list for one day is not an assignment with an exam deadline.
export function dayList(raw:string,p:Plan,now:Date,prior?:DayList):DayReply|undefined{
 const s=clean(raw),today=dateKey(now)
 const days=s.match(marker)||[]
 if(days.length>1||sensitiveText(s.replace(/\b(?:ide spac|go to bed|zasypiam)(?= (?:o |at )?\d)/g,'')))return
 const pl=prior?.pl??/\b(?:zaplanuj|uloz|rozplanuj|rozpisz|ogarnij|dzis|jutro)\b/.test(s)
 const t=(a:string,b:string)=>pl?a:b
 const range=s.match(hours)
 const wake=s.match(/\b(?:wstaje|budze sie|pobudka|wake up|start)(?: o| at)? (\d\d?)(?::(\d\d))?/)
 const sleep=s.match(/\b(?:ide spac|zasypiam|do lozka|go to bed|bedtime|finish)(?: o| at)? (\d\d?)(?::(\d\d))?/)
 const hour=(m:RegExpMatchArray)=>+m[1]*60+Number(m[2]||0)
 const key=days[0]||(/\bjutrzejsz/.test(s)?'jutro':'')
 const date=key?workDate(key,today,today):prior?.date||today
 const bounds=range?windowMinutes(range):undefined
 const edited=prior&&editList(raw,prior.parts)
 if(edited===null)return {pl,list:prior!,text:t('Którą pozycję masz na myśli? Mam ich ','Which item do you mean? There are ')+prior!.parts.length+'.'}
 let parts=edited??prior?.parts
 if(!parts){
  if(!/^(?:(?:prosze|please|pomoz mi) )?(?:zaplanuj|uloz|rozplanuj|rozpisz|ogarnij|plan|schedule)\b/.test(s)||!/[;,]/.test(s)||/\b(?:egzamin\w*|assessment|deadline|exam|projekt|project|codziennie|daily|zapamietaj|remember|dodaj|add|usun|delete)\b/.test(s))return
  const body=raw.replace(/^(?:(?:prosze|proszę|please|pom[oó][żz] mi) )?(?:zaplanuj|u[łl][oó][żz]|rozplanuj|rozpisz|ogarnij|plan|schedule)\s*(?:mi |my )?(?:na |for )?(?:dzis(?:iaj)?|dzi[sś]|jutro|pojutrze|today|tomorrow)?(?:\s+(?:dzie[nń]|day))?[\s:,-]*/iu,'')
  let text=body
  if(wake&&sleep)text=text.replace(/[,;. ]+(?:wstaj[ęe]|budz[ęe] si[ęe]|wake up) (?:o |at )?\d\d?(?::\d\d)?[ ,]+(?:i |and )?(?:id[ęe] spa[ćc]|zasypiam|go to bed) (?:o |at )?\d\d?(?::\d\d)?[.! ]*$/iu,'')
  if(range)text=text.replace(/^(?:od |from )?\d\d?(?::\d\d)?\s*(?:do|to|[-–])\s*\d\d?(?::\d\d)?[\s,:-]*/i,'')
  if(range)text=text.replace(/[,; ]+(?:od |from )?\d\d?(?::\d\d)?\s*(?:do|to|[-–])\s*\d\d?(?::\d\d)?[.! ]*$/i,'')
  if(hours.test(clean(text))||/\b(?:wstaje|ide spac|wake up|go to bed)\b/.test(clean(text)))return
  parts=listParts(text)
  if(parts.length<2)return
 }else if(!edited&&!range&&!wake&&!sleep&&!key&&!/termin|deadline|pokaz|show|plan|dlaczego|why/.test(s))return
 const list=edited?{...prior!,parts}:{pl,date,parts,start:bounds?.start??(wake?hour(wake):prior?.start),end:bounds?.end??(sleep?hour(sleep):prior?.end)}
 const answer=(text:string):DayReply=>({pl,list,text})
 const {start,end}=list
 if(parts.length>40||parts.some(x=>x.length>150))return answer(t('Podziel listę na krótsze zadania.','Please split the list into shorter tasks.'))
 if(start===undefined||end===undefined||start<0||end>1440||end<=start||[wake,sleep].some(m=>m&&Number(m[2])>59))
  return answer(t('Nie potrzebuję terminu. Mam ','No deadline needed. I have ')+parts.length+t(' punktów na ',' items for ')+date+'. '+t('O której zaczynasz i kiedy kończysz dzień? Możesz napisać „od 8 do 23”.','When do you start and finish? Try “from 8 to 23”.'))
 const items:Item[]=[]
 let cursor=Math.max(start,date===today?now.getHours()*60+now.getMinutes()+1:0)
 for(const part of parts){
  const timing=readTiming(part,date,pl)
  if('error' in timing||timing.time||!timing.text.trim())return answer(t('Podaj osobno czynności ze stałą godziną.','List activities with fixed times separately.'))
  const name=clean(timing.text),study=/\b(?:nauk\w*|study|revision)\b/.test(name)
  const bedtime=/^(?:spanie|sen|sleep|bedtime)[.!]?$/.test(name)
  const duration=timing.duration||(bedtime?1:study?60:/telefon|call/.test(name)?15:30)
  const time=freeSlots({...p,items:p.items.concat(items)},date,bedtime?Math.max(cursor,end===1440?1439:end):cursor,bedtime?Math.min(end+duration,1440):end,duration,1,5)[0]
  if(!time)return answer(t('Nie mieści się „','There is no space for “')+part+'”. '+t('Możesz zmienić dzień lub podać szersze godziny.','Can we change the day or extend the hours?'))
  items.push({...blank(bedtime?'Event':study?'Study':'Task',date,study?'University':'Personal'),title:timing.text.trim(),time,duration})
  cursor=minutes(time)+duration
 }
 return {...answer(t('Tak ułożyłem dzień ','Here’s a draft for ')+date+' · '+clock(start)+'–'+clock(end)+'. '+t('Czasy bez podanej długości oszacowałem. Co przesunąć?','I estimated unspecified durations. What should move?')),change:{items}}
}
