import {blank,busyIntervals,clock,dateKey,done,onDay,shift,type Item,type Plan} from './planner.ts'
import {activityName,commute,dayClauses} from './day-clauses.ts'
import {hours as words} from './polish.ts'
import {clean,sensitiveText} from './memory.ts'
import {marker,windowMinutes,hours} from './calendar-words.ts'
import {dayKey,lines} from './day-actions.ts'
import {overlaps} from './schedule.ts'
import type {Reply} from './tasky.ts'

type Step={title:string,kind:'Task'|'Study'|'Event',start?:number,end?:number,duration:number,estimate:boolean}
export type Story={date:string,steps:Step[],privatePart?:boolean,askBedtime?:boolean,review?:boolean,includePast?:boolean,question?:{index:number,field:'start'|'end',suggestion?:number},recovery?:boolean}
type Turn=Reply&{pl:true,story?:Story,collision?:boolean}
const prefix=/^(?:(?:prosze|hej|tasky|sluchaj)[ ,]+)*(?:zaplanuj|rozplanuj|rozpisz|zorganizuj|uloz|ogarnij)(?: mi)?(?: (?:dzien|plan))?(?: na)?\s+/
const day=/^(?:w |we )?(?:dzisiejszy|dziejszy|dziesiejszy|jutrzejszy|dzisiaj|dzis|jutro|pojutrze|poniedzialek|wtorek|srod[ae]|czwartek|piatek|sobot[ae]|niedziel[ae])(?: dzien)?\b/
function numeric(s:string){
 return s.replace(/^([a-z]+)(?= (?:rano|w nocy|wieczorem|pobudka)\b)/,(w)=>{
  const at=words.findIndex(x=>x===w||x.replace(/ej$/,'a')===w)
  return at<0?w:String(at)
 })
}
const privateNotice='Prywatne przypomnienie zostawiam poza tym szkicem. Ustaw je osobno, podając dokładną godzinę.'
const outline=(story:Story)=>story.steps.map(x=>x.title).join(' → ')+(story.privatePart?'\n'+privateNotice:'')
function parse(body:string,p:Plan):Pick<Story,'steps'|'privatePart'|'askBedtime'>|undefined{
 const s=clean(body)
 let askBedtime=false
 const privatePart=/\b(?:tabletk\w*|lek|leki|lekarstw\w*)\b/.test(s)
 // Do not retain medication details or infer an alert from an approximate hour.
 if(privatePart){
  const at=s.search(/\b(?:tabletk\w*|lek|leki|lekarstw\w*)\b/)
  const lead=s.slice(0,at).match(/(?:(?:okolo|o|kolo) \d{1,2}(?::\d\d)?(?: wieczorem| w nocy)? )?(?:(?:chce|musze|powinienem|mam) )?(?:wziac|brac|wezme|biore|zazyc)?\s*$/)
  const cut=at-(lead?.[0].length||0)
  const tail=s.slice(at).search(/\b(?:i isc spac|isc spac|ide spac|spac|a potem|pozniej|potem|nastepnie|znowu|oraz|i (?=praca|kolacja|nauka|spacer))\b|[,;]/)
  askBedtime=!!lead?.[0].match(/\d/)&&tail>=0&&/^(?:i )?(?:isc |ide )?spac/.test(s.slice(at+tail))
  body=body.slice(0,cut)+(tail<0?'':', '+body.slice(at+tail).replace(/^i /i,''))
 }
 if(sensitiveText(body.replace(/(?:i[sś][cć]|id[eę]) spa[cć]|spa[cć]/giu,'')))return
 const parts=dayClauses(body)
 const steps:Step[]=[]
 let returnMinutes:number|undefined
 for(const part of parts){
  const trip=commute(part)
  if(trip){
   if(trip.duration<1||trip.duration>240)return
   const appointment=steps.at(-1)
   const index=appointment?.kind==='Event'&&appointment.start!==undefined?steps.length-1:steps.length
   const start=index<steps.length?appointment!.start!-trip.duration:undefined
   steps.splice(index,0,{...trip,kind:'Task',start,estimate:start===undefined})
   returnMinutes=trip.duration
   continue
  }
  const text=numeric(clean(part))
  const around=text.match(/^(\d\d?(?::\d\d)?) (.+?) do (\d\d?(?::\d\d)?(?: w nocy| wieczorem)?)$/)
  const match=text.match(hours)
  const courseNumber=match&&match.index&&/^\d+ do /.test(match[0])&&/\b(?:nauka|kurs|modul)\b/.test(text.slice(0,match.index))
  const range=around?(around[1]+' do '+around[3]).match(hours):courseNumber?null:match
  let start:number|undefined,end:number|undefined
  const single=text.match(/(?:^|\s(?=(?:o|na|od|do|okolo) ))(?:(o|na|od|do|okolo) )?(\d{1,2})(?::(\d\d))?(?: (rano|wieczorem|w nocy))?(?=\s|$)/)
  let title=part
  if(range){
   const w=windowMinutes(range)
   if(!(w.end>w.start))return
   start=w.start;end=w.end
   title=around?part.slice(around[1].length+1,around[1].length+1+around[2].length):(part.slice(0,range.index)+' '+part.slice(range.index!+range[0].length)).trim()
  }else if(single&&(single.index===0||single[1])){
   const h=Number(single[2]),m=Number(single[3]||0)
   if(h>23||m>59)return
   const value=(h+(single[4]==='wieczorem'&&h<12?12:0))*60+m
   if(single[1]==='do')end=value
   else start=value
   title=single.index===0?part.replace(/^(?:(?:o|na|od|do|okolo|około) )?\S+(?: (?:rano|wieczorem|w nocy))?\s*/iu,''):part.slice(0,single.index)+part.slice(single.index!+single[0].length)
  }
  title=activityName(title)
  const key=clean(title)
  // A later end clause can describe the same appointment even if a
  // journey was mentioned in between. Preserve the start already given.
  const previous=steps.at(-1)
  if(end!==undefined&&start===undefined&&previous?.kind==='Event'&&previous.start!==undefined&&previous.end===undefined&&
   (key===clean(previous.title)||/^(?:zajecia|zajecia na uczelni)$/.test(clean(previous.title))&&/^(?:wyklad[uy]?|zajecia|lekcje|laboratoria|cwiczenia)$/.test(key))){
   previous.end=end
   previous.title=title
   previous.estimate=false
   continue
  }
  if(!title||title.length>140||/\b(?:nie|oprocz|usun|bez|anuluj|zamiast|jutro|pojutrze|dodaj|godzin\w*|minut\w*)\b/.test(key)||/\d:\d/.test(key))return
  const study=/\b(?:nauk\w*|ucz\w* sie|sesj\w* nauki)\b/.test(key)
  const travelStep=/\b(?:wyjazd|dojazd|powrot|wracam)\b/.test(key)
  const event=!travelStep&&/\b(?:spotkani\w*|wyklad\w*|zajecia|uczeln\w*|w pracy|w szkole)\b/.test(key)
  if(event&&/uczeln/.test(key)&&start!==undefined&&steps.length&&!steps.some(x=>/powrot|wracam/.test(clean(x.title)))&&/powrot|wracam/.test(s)&&!steps.some(x=>/wyjazd|dojazd|jade/.test(clean(x.title)))){
   const travel=p.travel??30
   if(travel>0)steps.push({title:'Dojazd na uczelnię',kind:'Task',duration:travel,start:start-travel,estimate:true})
  }
  const duration=start!==undefined&&end!==undefined?end-start:
   /pobudka|koniec dnia/.test(key)?10:study||event||/praca/.test(key)?60:travelStep?returnMinutes||p.travel||30:30
  steps.push({title,kind:study?'Study':event?'Event':'Task',start,end,duration,estimate:start===undefined||end===undefined})
 }
 return steps.length&&steps.length<=40?{steps,privatePart,askBedtime}:undefined
}

function arrange(story:Story,p:Plan,now:Date):Turn{
 const {steps,date}=story
 const retry=(text:string,question?:Story['question']):Turn=>({pl:true,story:{...story,question},text:date+' · '+outline(story)+'\n'+text})
 const items:Item[]=[],kept:Item[]=[]
 const conflicts=new Set<string>()
 let tentativeEnd=''
 const firstMinute=date===dateKey(now)&&!story.includePast?now.getHours()*60+now.getMinutes()+1:0
 let cursor=firstMinute
 const busy=busyIntervals(p,date,p.rest||0)
 const compare=(title:string)=>clean(title).replace(/^kolacje$/,'kolacja').replace(/^(?:pobudke|wake up|wake-up|wstawanie)$/,'pobudka')
 const existing=story.recovery?new Set(onDay(p,date).map(i=>compare(i.title))):undefined
 for(const [i,step] of steps.entries()){
  if(existing?.has(compare(step.title)))continue
  existing?.add(compare(step.title))
  let at=step.start??(!items.length&&!kept.length?Math.max(540,cursor):cursor)
  const duplicate=busy.find(b=>b.date===date&&b.item.time===clock(at)&&at<1440&&
   !b.item.private&&b.item.kind!=='Medication'&&compare(b.item.title)===compare(step.title)&&
   (step.end===undefined||at+b.item.duration===step.end))
  if(duplicate){
   kept.push(duplicate.item)
   cursor=Math.max(cursor,at+duplicate.item.duration)
   continue
  }
  if(step.title==='Koniec dnia'&&step.start!==undefined&&at<720&&cursor>at&&cursor<=at+720){
   if(story.review){
    at+=720
    tentativeEnd='Proponuję koniec dnia o '+clock(at)+' zamiast porannej godziny. Sprawdź tę godzinę przed zapisem.\n'
   }else return retry('Wcześniejsze zajęcia kończą się po '+clock(at)+'. Czy chodzi o zakończenie dnia o '+clock(at+720)+'? Odpowiedz „tak” lub podaj godzinę.',{index:i,field:'start',suggestion:at+720})
  }
  if(step.start!==undefined&&at>=0&&at<firstMinute)return {...retry('Godzina '+clock(at)+' dla „'+step.title+'” już minęła. Podaj inny dzień, popraw godzinę lub napisz „uwzględnij minione”, aby przejrzeć cały dzień.',{index:i,field:'start'}),choices:['Uwzględnij minione','Jutro']}
  if(step.start!==undefined&&at<cursor)return retry('Godzina '+clock(at)+' dla „'+step.title+'” już minęła albo koliduje z wcześniejszym punktem. Podaj nową godzinę rozpoczęcia lub inny dzień.',{index:i,field:'start'})
  let start=at
  if(step.start===undefined)for(const b of busy){
   if(start+step.duration<=b.start)break
   if(start<b.end)start=Math.max(start,b.end)
  }
  if(step.end!==undefined&&step.end<=start){
   const possible=step.end<720&&step.end+720>start
   return retry('„'+step.title+'” wypada po '+clock(start)+'. '+(possible?'Czy koniec to '+clock(step.end+720)+'? Podaj godzinę w formacie 24-godzinnym.':'O której ma się skończyć?'),{index:i,field:'end',suggestion:possible?step.end+720:undefined})
  }
  if(story.askBedtime&&step.title==='Koniec dnia'&&step.start===undefined)
   return retry('Po wszystkich czynnościach koniec dnia wypada o '+clock(start)+(start>=1440?' następnego dnia':'')+'. Czy tak może zostać? Możesz też podać inną godzinę.',{index:i,field:'start',suggestion:start})
  const duration=step.end===undefined?step.duration:step.end-start
  for(const b of busy.filter(b=>start<b.end&&start+duration>b.start)){
   const clash=clock(start)+' · '+step.title+' ↔ '+lines([b.item],true)
   if(!story.review)return {collision:true,...retry('Kolizja: '+clash+'. Niczego jeszcze nie zapisano. Możesz zmienić godzinę, podać inny dzień lub napisać „pokaż szkic”, by przejrzeć nakładające się wpisy.',{index:i,field:'start'}),story:{...story,review:true,question:{index:i,field:'start'}}}
   conflicts.add(clash)
  }
  if(start<0||start>=1560||duration>1440)
   return retry('Nie mieści się „'+step.title+'”. Podaj inny dzień lub inną godzinę rozpoczęcia.',{index:i,field:'start'})
  items.push({...blank(step.kind,shift(date,Math.floor(start/1440)),step.kind==='Study'?'University':'Personal'),title:step.title,time:clock(start),duration})
  const leadsToEvent=step.title.startsWith('Dojazd')&&steps[i+1]?.kind==='Event'
  cursor=start+duration+(leadsToEvent?0:p.rest||0)
 }
 if(!items.length)return {pl:true,text:date+' · Te pozycje są już w kalendarzu. Niczego nie dodaję.'}
 if(!conflicts.size&&overlaps(p,items,dateKey(now)))return retry('Ten układ koliduje z kalendarzem. Na który dzień go przenieść?')
 return {pl:true,story:{...story,question:undefined},change:{items},text:tentativeEnd+(kept.length?'Już w kalendarzu, bez powielania:\n'+lines(kept,true,true)+'\n':'')+(conflicts.size?'Uwaga, te godziny się nakładają. Zapis zachowa oba wpisy:\n'+[...conflicts].join('\n')+'\n':'')+'Do zatwierdzenia:\n'+lines(items,true,true)+(steps.some(x=>x.estimate)?'\nBrakujące czasy oszacowałem.':'')+(story.privatePart?'\n'+privateNotice:'')+'\nSprawdź godziny przed zapisem.'}
}

// Let the interface display a fully editable alternative, leaving a
// collision unresolved for callers without a review step.
export function reviewConflict(story:Story,p:Plan,now=new Date()){
 return arrange({...story,review:true},p,now)
}

export function dayStory(raw:string,p:Plan,now:Date,prior?:Story):Turn|undefined{
 const s=clean(raw).replace(/[.!?]+$/,'')
 const today=dateKey(now)
 // A complaint can quote an earlier conversation. Only parse the missing activities.
 const missing=s.match(/\b(?:pomin[aeo]les|omin[aeo]les|zapomniales o)\s+(.+)$/)
 if(missing&&!prior){
  const tail=raw.slice(missing.index!+missing[0].length-missing[1].length,s.length)
   .replace(/\bdod omu\b/gi,'do domu')
   .replace(/(\S)\s+(?=(?:powr[oó]t|wyjazd|dojazd|wyk[lł]ad|obiad|kolacj[aę])\b)/giu,'$1, ')
  const parsed=parse(tail,p)
  if(parsed&&!parsed.privatePart){
   const story={...parsed,date:'',recovery:true}
   return {pl:true,story,text:'Sprawdzę brakujące punkty: '+outline(story)+'. Na który dzień? Przed zapisem porównam je z kalendarzem.'}
  }
  return {pl:true,text:'Których czynności brakuje i na jaki dzień? Niczego jeszcze nie zmieniam.'}
 }
 const start=s.match(prefix)
 const label=start?s.slice(start[0].length).match(day)?.[0]:undefined
 const date=label?dayKey(label,today):prior?.date
 if(prior&&!start){
  if(prior.steps.length&&/^(?:uwzglednij minione|razem z minionymi|caly dzien)$/.test(s))return arrange({...prior,includePast:true},p,now)
  if(prior.steps.length&&/^(?:pokaz (?:mi )?(?:szkic|podglad|plan)|podglad|zostaw oba|pokaz mimo to|zapisz mimo to|tak)$/.test(s)&&prior.review&&!prior.question?.suggestion)
   return arrange(prior,p,now)
  const other=dayKey(s,today)
  if(other)return prior.steps.length?arrange({...prior,date:other,review:false,includePast:false},p,now):{pl:true,story:{...prior,date:other},text:other+' · Co chcesz wtedy zrobić?'}
  if(prior.question!==undefined){
   const {index,field,suggestion}=prior.question
   const m=s.match(/^(?:do |o |tak,? )?(\d{1,2})(?::(\d\d))?$/)
   let value=m&&+m[1]<24&&Number(m[2]||0)<60?+m[1]*60+Number(m[2]||0):s==='tak'?suggestion:undefined
   if(value!==undefined){
    if(field==='start'&&value<360&&(suggestion??prior.steps[index].start??0)>=1080)value+=1440
    return arrange({...prior,steps:prior.steps.map((x,i)=>i===index?{...x,[field]:value}:x)},p,now)
   }
  }
  if(prior.steps.length)return
 }
 if(!date)return
 const body=raw.slice((start?.[0].length||0)+(label?.length||0)).replace(/^[\s,.:;-]*(?:wi[eę]c tak|tak|mam do zrobienia)?[\s,.:;-]*/iu,'').replace(/[.!?]+$/,'')
 // Existing unscheduled work has its own priority and preference-aware planner.
 if(!body&&!prior&&/^zaplanuj (?:mi )?(?:dzis|jutro)$/.test(s)&&onDay(p,date).some(i=>!i.time&&!done(i,date)))return
 if(!body)return {pl:true,story:{date,steps:[]},text:date+' · Co chcesz zrobić tego dnia? Podaj czynności po kolei i zaznacz stałe godziny.'}
 const flat=clean(body)
 if(flat.match(marker)||/\b(?:egzamin\w*|termin|projekt|deadline|codziennie|wstaje|budze sie|przerw\w*)\b/.test(flat))return
 const narrative=/pobudka|pozniej|potem|nastepnie|znowu|powrot|ide spac|isc spac/.test(flat)
 if(!narrative&&!prior&&!/dziesiejszy|dziejszy|dzisiejszy|jutrzejszy/.test(label||'')&&!(label&&/czwartek|poniedzialek|wtorek|srod|piatek|sobot|niedziel/.test(label)))return
 if(!prior&&hours.test(flat)&&/[,;]/.test(flat)&&(!narrative&&!/^(?:od )?\d/.test(flat)||/[,;] *(?:od )?\d\d?\s*[-–]\s*\d\d?$/.test(flat)))return
 const parsed=parse(body,p)
 if(!parsed)return {pl:true,story:{date,steps:[]},text:'Nie udało mi się połączyć wszystkich czynności z godzinami na '+date+'. Które punkty mają stałą godzinę rozpoczęcia lub zakończenia? Niczego nie zapisałem.'}
 return arrange({date,...parsed},p,now)
}
