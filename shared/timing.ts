import {clock,minutes,shift} from './planner.ts'

// Parse a single activity after removing its date. Keep unmatched text intact
// for the title, including numbers that belong to a subject such as ROS 2.
const hours=String.raw`(?:godz(?:in(?:a|ę|e|y|ie|ami)?)?\.?|hours?|hrs?|h)`
const mins=String.raw`(?:min(?:ut(?:a|ę|e|y|ach)?)?\.?|minutes?|mins?|m)`
const length=new RegExp(String.raw`(?<![\p{L}\d:.,])(?:(?:na|przez|for|po|to)\s+)?([+-]?\d+(?:[.,]\d+)?)\s*(?:(${hours})(?:\s*(?:(?:i|and)\s+)?(\d+)\s*${mins})?|${mins})(?![\p{L}\d])`,'iu')
const range=/(?<![\d:.])\b(?:(od|from|między|miedzy|between)\s+)?(\d{1,2}(?:[:.]\d{1,2})?(?:\s*[ap]m)?)\s*(do|to|and|a|[-–—])\s*(\d{1,2}(?:[:.]\d{1,2})?(?:\s*[ap]m)?)(?![\p{L}\d:])/iu

function asTime(value:string){
 const [,h,m,period]=value.match(/^(\d+)(?:[:.](\d+))?\s*([ap]m)?$/i)!
 if(m&&(m.length!==2||+m>59))return ''
 if(period){
  if(+h<1||+h>12)return ''
  return clock((+h%12+(period.toLowerCase()==='pm'?12:0))*60+Number(m||0))
 }
 return +h>23?'':clock(+h*60+Number(m||0))
}
export function hasRange(text:string){
 const match=range.exec(text)
 if(!match)return false
 const [,prefix,start,separator,end]=match
 if(/^(and|a)$/i.test(separator))return !!prefix&&/^(between|między|miedzy)$/i.test(prefix)
 return !!prefix||/[:.]|[ap]m/i.test(start)&&/[:.]|[ap]m/i.test(end)
}

function normalise(text:string){
 return text.replace(/\b(\d+)h(\d{1,2})(?![\p{L}\d])/giu,'$1h $2min')
}
export function withoutDuration(text:string){
 return normalise(text).replace(new RegExp(length,'giu'),' ')
}
// Every length in a text, in minutes.
export function durationsIn(text:string){
 return [...normalise(text).matchAll(new RegExp(length,'giu'))].map(([,number,unit,extra])=>Number(number.replace(',','.'))*(unit?60:1)+Number(extra||0)).filter(n=>n>0)
}
export function timedRequest(text:string){
 return /^(?:dodaj|zaplanuj|ustaw|add|schedule|create|study)\s/i.test(text)&&
  (length.test(normalise(text))||hasRange(text))
}

type Timing={text:string,time:string,duration?:number}|{error:string}
export function readTiming(text:string,date:string,pl:boolean):Timing{
 text=normalise(text)
 const error=pl?'Sprawdź długość sesji. Podaj od 1 minuty do 24 godzin.':'Check the duration. Choose between one minute and 24 hours.'
 const clarify=pl?'Podaj jednoznaczny zakres godzin, np. od 14:00 do 18:00.':'Please give a clear time range, such as 14:00 to 18:00.'
 let duration:number|undefined,time=''
 const match=length.exec(text)
 if(match){
  const [,number,unit,extra]=match
  const value=Number(number.replace(',','.'))
  const total=value*(unit?60:1)+Number(extra||0)
  if(extra&&(Number(extra)>59||!Number.isInteger(value))||!Number.isInteger(total)||total<1||total>1440)return {error}
  duration=total
  text=text.replace(length,' ')
  if(length.test(text))return {error:clarify}
 }
 if(hasRange(text)){
  const [,,start,,end]=range.exec(text)!
  time=asTime(start)
  const stop=asTime(end)
  if(!time||!stop||time===stop||/[ap]m/i.test(start)!==/[ap]m/i.test(end))return {error:clarify}
  const overnight=minutes(stop)<minutes(time)
  if(overnight&&!(minutes(time)>=12*60&&minutes(stop)<12*60))return {error:clarify}
  const endDate=overnight?shift(date,1):date
  const from=new Date(date+'T'+time),to=new Date(endDate+'T'+stop)
  const span=(to.getTime()-from.getTime())/60000
  if(from.getHours()*60+from.getMinutes()!==minutes(time)||to.getHours()*60+to.getMinutes()!==minutes(stop)||!(span>=1&&span<=1440))return {error:clarify}
  if(duration!==undefined&&duration!==span)return {error:pl?'Zakres godzin i czas trwania się różnią. Który mam przyjąć?':'The time range and duration disagree. Which should I use?'}
  duration=span
  text=text.replace(range,' ')
 }
 if(/\b(?:od|from|between|mi[eę]dzy)\s+\d{1,2}(?:[:.]\d{1,2})?\s+(?:do|to|and|a)\b/i.test(text)||hasRange(text))return {error:clarify}
 return {text,time,duration}
}
