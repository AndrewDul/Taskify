import {clock,minutes} from '../shared/planner.ts'
import {clean,foreignCurrency} from '../shared/memory.ts'
import {datesIn} from '../shared/organiser.ts'
import {days} from '../shared/tasky.ts'
import {durationsIn,withoutDuration} from '../shared/timing.ts'

// Explicit values in the person's own words. This only reads notation such as an
// hour, a date, a length or an amount. It never decides what the person wants.
const units=/^\s*(?:min|godz|h\b|hours?|hrs?|dni|dnia|day|tyg|week|mies|month|raz|times|km|kg|%)/
const refused=/(?:^|\s)(?:nie|not|zamiast|instead of|niz|than|rather than)\s+(?:(?:o|na|at|w|on)\s+)?$/
const until=/(?:^|[\s\d])(?:do|to|till|until|-|–|—)\s*$/
const limit=/(?:^|\s)(?:przed|before|by|po|after|najpozniej|najwczesniej)\s*$/
export function valuesIn(raw,today){
 const text=clean(raw),dates=datesIn(text,today).map(d=>({...d,refused:refused.test(text.slice(0,d.at)),limit:until.test(text.slice(0,d.at))||limit.test(text.slice(0,d.at))}))
 let rest=text
 for(const d of dates)rest=rest.slice(0,d.at)+' '.repeat(d.text.length)+rest.slice(d.at+d.text.length)
 const lengths=durationsIn(rest),plain=withoutDuration(rest),times=[]
 const read=/(?<![\d.,:])(?:(?<=(?:^|[^\p{L}])(?:o|at|godz\.?|godzinie|od|from|do|to|till|until|between|miedzy)\s*)(\d{1,2})(?:[:.](\d{2}))?|(\d{1,2}):(\d{2}))(?!\d|[:.,]\d)\s*(am|pm)?/gu
 for(const m of plain.matchAll(read)){
  const h=Number(m[1]??m[3]),minute=Number(m[2]??m[4]??0),before=plain.slice(0,m.index),after=plain.slice(m.index+m[0].length)
  if(h>23||minute>59||m[5]&&(h<1||h>12)||m[3]===undefined&&units.test(after)||/^\s*(?:£|gbp|funt|pound|quid)/.test(after)||/£\s*$/.test(before))continue
  // "do 5 osób" is no hour. A bare number after these words needs a partner.
  if(m[3]===undefined&&!m[2]&&!m[5]&&/(?:^|[^\p{L}])(?:do|to|till|until|od|from|between|miedzy)\s*$/u.test(before)&&!/(?:od|from|between|miedzy)\s+\d{1,2}(?:[:.]\d{2})?\s*(?:do|to|and|a|-|–)\s*\d{1,2}/.test(plain))continue
  times.push({time:clock((m[5]?h%12+(m[5]==='pm'?12:0):h)*60+minute),exact:!!m[5]||h>12||h===0,refused:refused.test(before.replace(/(?:o|at|godz\.?|godzinie)\s*$/,'')),end:until.test(before),limit:limit.test(before.replace(/(?:o|at)\s*$/,''))})
 }
 // "from 9 to 17" and "9-17" give the second hour without a word for it.
 for(const m of plain.matchAll(/(?<![\d.:])(\d{1,2})(?::(\d{2}))?\s*[-–]\s*(\d{1,2})(?::(\d{2}))?(?![\d.:-])/g))for(const [h,min,end] of [[m[1],m[2],false],[m[3],m[4],true]])
  if(Number(h)<24&&(m[2]||m[4])&&!times.some(t=>t.time===clock(Number(h)*60+Number(min||0))))times.push({time:clock(Number(h)*60+Number(min||0)),exact:Number(h)>12,refused:false,end,limit:false})
 const weekdays=days.flatMap((k,n)=>[...text.matchAll(new RegExp('\\b(?:'+k+')\\w*','g'))].map(m=>({day:n,text:m[0],refused:refused.test(text.slice(0,m.index)),limit:until.test(text.slice(0,m.index))||limit.test(text.slice(0,m.index))})))
 let money=plain.replace(/\d{1,2}:\d{2}/g,' ').replace(/(\d)[  ](?=\d{3}(?!\d))/g,'$1').replace(/(\d),(?=\d{3}(?!\d))/g,'$1')
 const amounts=[...money.matchAll(/(\d+(?:[.,]\d{1,2})?)\s*(?:(k|tys)(?!\p{L}))?/gu)].map(m=>({value:Math.round(Number(m[1].replace(',','.'))*(m[2]?1000:1)*100),refused:refused.test(money.slice(0,m.index).replace(/£\s*$/,''))}))
 // "an hour before the class at 9" is about another hour than the one it names.
 const relative=/\b(?:przed|before|po|after|earlier|later|wczesniej|pozniej)\b/.test(plain)
 return {relative,times,dates,weekdays,lengths,amounts,foreign:foreignCurrency(raw)}
}
const half=720
export const sameClock=(t,time)=>!!time&&(t.time===time||!t.exact&&(minutes(t.time)+half)%1440===minutes(time))
