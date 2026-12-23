import {clean} from './memory.ts'
import {monday,shift} from './planner.ts'
import {dueDate} from './organiser.ts'

const weekdays=['monday|poniedzialek','tuesday|wtorek','wednesday|sroda|srode','thursday|czwartek','friday|piatek','saturday|sobota|sobote','sunday|niedziela|niedziele']
export const marker=/\b(?:(?:w |we |on )?(?:poniedzialek|wtorek|srod[ae]|czwartek|piatek|sobot[ae]|niedziel[ae]|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(?:the )?day after tomorrow|jutro|tomorrow|pojutrze|dzis(?:iaj)?|today|(?:the )?(?:next|following) day|(?:kolejnego|nastepnego) dnia|(?:kolejny|nastepny) dzien|za \d+ dni|in \d+ days?)\b/g
export const hours=/(?<![\d.:-])\b(?:(?:miedzy|od|from|between)\s+)?(\d{1,2})(?:[:.](\d\d))?\s*(rano|w nocy|wieczorem|am|pm)?\s*(?:a|do|to|and|[-–—])\s*(\d{1,2})(?:[:.](\d\d))?\s*(rano|w nocy|wieczorem|am|pm)?\b/
export const pause=/\b(?:przerw\w*|breaks?|odpoczyn\w*)\b/
export const exam=/\b(?:assessment\w*|assesment\w*|egzamin\w*|kolokwium|zaliczeni\w*|exams?|deadline)\b/
export const study=/\b(?:uczyc sie|powtarzac|ucze sie|nauk[aie]|study|revise|revision|learn|learning|studying)\b/
export function workDate(key:string,today:string,previous:string){
 const day=weekdays.findIndex(names=>names.split('|').includes(key.replace(/^(?:on |w |we )/,'')))
 if(day>=0){
  const date=shift(monday(previous),day)
  return date<previous?shift(date,7):date
 }
 const distance=key.match(/\d+/)
 if(distance)return shift(today,Math.min(61,Number(distance[0])))
 return dueDate(key,today)??shift(previous,1)
}
export const trim=(s:string)=>s.replace(/^[\s,.:;–!?-]+|[\s,.:;–!?-]+$/g,'').trim()

// Correct only structural words. Keep the original offsets to preserve names and free text.
const cues=['pojutrze','jutro','tomorrow','following','kolejnego','nastepnego','miedzy','between','przerwy','breaks','godzine','godziny','minutes','minut','assessment','egzamin','tygodnia','uczyc','zaplanowac','zaplanuj','schedule','poniedzialek','wtorek','czwartek','piatek','monday','tuesday','wednesday','thursday','friday','saturday','sunday']
function close(a:string,b:string){
 if(Math.abs(a.length-b.length)>1)return false
 if(a.length<b.length)return close(b,a)
 let i=0
 while(i<b.length&&a[i]===b[i])i++
 return a.slice(i+1)===b.slice(i+Number(a.length===b.length))||
  a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2)
}
export function normalise(raw:string){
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
export function windowMinutes(m:RegExpMatchArray){
 const minute=(h:number,min:number,period:string)=>{
  if(h>23||min>59||period&&h>12&&/am|pm/.test(period))return NaN
  if(/pm|wieczorem/.test(period)&&h<12)h+=12
  if(/am|w nocy/.test(period)&&h===12)h=0
  return h*60+min
 }
 const start=minute(+m[1],+(m[2]||0),m[3]),stop=minute(+m[4],+(m[5]||0),m[6])
 const end=stop<start&&stop<=360&&(start>=720||!!m[6])?stop+1440:stop
 return {start,end}
}
export function rhythm(s:string){
 const every=s.match(/\b(?:co|every|after|po)\s+(\d+|jedna|an?|one|each)?\s*(godzin\w*|h(?:ours?)?|min\w*)\b/)
 const block=(Number(every?.[1])||1)*(every?.[2].startsWith('min')?1:60)
 const rest=s.replace(every?.[0]||'','').match(/(\d+)[ -]*(?:min\w*|m)\b/)
 return {block,rest:rest?Number(rest[1]):10}
}
