import {dateKey,id,shift,type Plan} from './planner.ts'
import {clean} from './memory.ts'
import type {Reply} from './tasky.ts'

const period=(hour:number)=>hour<12?'morning':hour<17?'afternoon':'evening'
type Prefs=NonNullable<Plan['outreach']>
export function policy(p:Plan,today:string){
 const pref=p.outreach
 const recent=pref?.adaptive?pref.responses.filter(r=>r.day<=today&&r.day>=shift(today,-28)):[]
 const tail=recent.slice(-3).reverse()
 const refusals=tail.findIndex(r=>r.accepted)
 const count=refusals<0?tail.length:refusals
 const days=pref?.every??(count>=3?7:count===2?3:1)
 const groups=['morning','afternoon','evening'] as const
 const votes=groups.map(part=>recent.filter(r=>period(r.hour)===part).reduce((sum,r)=>sum+(r.accepted?1:-1),0))
 const top=Math.max(...votes)
 const preferred=pref?.period??(top>=2&&votes.indexOf(top)===votes.lastIndexOf(top)?groups[votes.indexOf(top)]:undefined)
 const next=pref?.last?shift(pref.last,days):''
 return {days,preferred,next:next>(p.snoozeUntil||'')?next:p.snoozeUntil||''}
}
export function offerAllowed(p:Plan,now:Date){
 const day=dateKey(now),hour=now.getHours()
 if(p.suggestions!=='on'||hour<8||hour>=21)return false
 const {preferred,next}=policy(p,day)
 return day>=next&&(!preferred||period(hour)===preferred)
}
// Store at most one coarse response per day. Never keep a refusal message or task title.
export function feedbackFor(p:Plan,when:Date,accepted:boolean):Prefs|undefined{
 if(!p.outreach||!offerAllowed(p,when))return
 const day=dateKey(when),hour=when.getHours()
 const responses=p.outreach.adaptive?[...p.outreach.responses.filter(r=>r.day>=shift(day,-28)&&r.day<day),{day,hour,accepted}].slice(-12):[]
 return {...p.outreach,last:day,responses}
}
export function outreachTurn(raw:string,p:Plan,now=new Date()):(Reply&{pl:boolean})|undefined{
 const s=clean(raw.trim()).replace(/[.!?]+$/,'')
 const pl=!/suggestions/.test(s),t=(a:string,b:string)=>pl?a:b
 const inspect=/^(?:jak czesto (?:bedziesz pytac|proponujesz pomoc)|dlaczego pytasz rzadziej|show suggestion settings|how often do you offer suggestions)$/.test(s)
 if(inspect){
  if(p.suggestions!=='on')return {pl,text:t('Automatyczne pytania są wyłączone.','Automatic suggestions are off.')}
  const {preferred,days,next}=policy(p,dateKey(now))
  const hours=preferred==='morning'?'08–12':preferred==='afternoon'?'12–17':preferred==='evening'?'17–21':'08–21'
  const adaptive=p.outreach?.adaptive
  return {pl,text:t('Minimalna liczba dni między propozycjami','Minimum days between offers')+' · '+days+' · '+hours+
   (adaptive?t('. Uwzględniam ostatnie zgody i odmowy.','. I use recent acceptances and refusals.'):'')+
   (next>dateKey(now)?t(' Najwcześniej ',' Earliest date ')+next:'')}
 }
 const mode=s.match(/^(wlacz|wylacz|enable|disable|turn on|turn off) (?:adaptacyjne sugestie|adaptive suggestions)$/)
 const time=s.match(/^(?:proponuj (?:mi )?pomoc|sugestie|offer suggestions) (?:tylko |only )?(rano|po poludniu|wieczorem|in the morning|in the afternoon|in the evening)$/)
 const frequency=s.match(/^(?:proponuj (?:mi )?pomoc co|sugestie co|offer suggestions every) (\d+) (?:dni|days)$/)
 const reset=/^(?:zresetuj ustawienia sugestii|reset suggestion settings)$/.test(s)
 if(!mode&&!time&&!frequency&&!reset)return
 if(reset)return {pl,text:t('Usunąć historię reakcji i wrócić do domyślnej częstotliwości?','Erase feedback and restore the default frequency?'),change:{outreach:null}}
 const pref:Prefs=p.outreach?{...p.outreach}:{id:id(),adaptive:false,responses:[]}
 if(mode){
  pref.adaptive=/^(wlacz|enable|turn on)$/.test(mode[1])
  if(!pref.adaptive)return {pl,text:t('Usunąć reakcje i wyłączyć uczenie częstotliwości?','Erase feedback and stop adapting?'),change:{outreach:{...pref,responses:[],last:undefined}}}
 }else if(time){
  pref.period=/rano|morning/.test(time[1])?'morning':/wieczorem|evening/.test(time[1])?'evening':'afternoon'
 }else if(frequency){
  pref.every=Number(frequency[1])
  if(pref.every<1||pref.every>30)return {pl,text:t('Wybierz od 1 do 30 dni.','Choose between 1 and 30 days.')}
 }
 return {pl,text:mode?t('Dostosowywać porę i częstotliwość pomocy? Zachowam do 12 reakcji z datą i godziną, bez treści rozmowy.','Adjust when I offer help? I’ll keep up to 12 responses with date and hour, without chat text.'):
  t('Włączyć tę regułę i zapamiętywać datę ostatniej reakcji?','Apply this rule and keep the date of the last response?'),
  change:{outreach:pref,nudges:{mode:'on',until:p.snoozeUntil}}}
}
