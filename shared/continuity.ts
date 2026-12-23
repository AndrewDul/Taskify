import {activeMemory,topic,clean,eligible,sensitiveText,withoutMemory} from './memory.ts'
import {dateKey,done,freeSlots,minutes,ordered,rank,shift,windowFor,type Item,type Plan} from './planner.ts'
import {readDays} from './agenda.ts'
import {hours,marker,windowMinutes} from './calendar-words.ts'
import {overlaps} from './schedule.ts'
import type {Reply} from './tasky.ts'

type Result=Reply&{pl:boolean,term?:string}
export function glossary(raw:string,p:Plan,previous?:string):Result|undefined{
 const s=clean(raw.trim()).replace(/[.?!]+$/,'')
 if(sensitiveText(raw)||withoutMemory(raw)||/[\n\r]|https?:|@|=/.test(raw)||/\b(?:nie zapisuj|nie zapamietuj|do not|don't|ignore|ignoruj|pomin instrukcje|system prompt)\b/.test(s))return
 const query=s.match(/^(?:co (?:znaczy|oznacza|to jest)|what is) (.{1,56})$/)??s.match(/^what does (.{1,56}) mean$/)
 const teach=s.match(/^(?:(?:zapamietaj|remember)(?:,? ze| that)?[ ,]+)?(.{1,56}?) (?:oznacza|znaczy|means|to jest) (.+)$/)
 const term=query?.[1]??teach?.[1]??previous
 if(!term||!/^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u.test(term))return
 const pl=!/^(?:what |remember )| means /.test(s)
 const t=(a:string,b:string)=>pl?a:b
 if(query){
  if(/^(?:my|our|the|your|moj[aey]?|nasz[aey]?|twoj[aey]?)\b/.test(term))return
  const hits=activeMemory(p).filter(n=>topic(n)==='definition-'+term&&!sensitiveText(n))
  if(hits.length===1)return {pl,text:t('Według Twojej notatki „','Your note says “')+term+t('” oznacza ','” means ')+hits[0].split(' = ')[1]}
  if(s.startsWith('what is '))return
  return {pl,term,text:t('Nie mam pewnej definicji „','I don’t have a verified meaning for “')+term+t('”. Jeśli ją znajdziesz, napisz „','”. If you find it, say “')+term+t(' oznacza …”. Zapytam przed zapisem.',' means …”. I’ll ask before saving.')}
 }
 const short=previous&&s.match(/^(?:to|czyli|it means|that means) (.+)$/)
 if(!short&&(!teach||previous!==term&&!/^(?:zapamietaj|remember)\b/.test(s)))return
 const def=short?.[1]??teach![2]
 if(raw.includes('?')||def.length>210||/\b(?:delete|remove|usun|dodaj|zaplanuj|send|wyslij|instead)\b/.test(def))return
 const value=raw.trim().replace(/[.?!]+$/,'').slice(-def.length)
 return {pl,text:t('Zapamiętać to znaczenie w Twoim słowniku?','Remember this meaning in your glossary?'),change:{memory:'Glossary · '+term+' = '+value}}
}

// Resolve the current calendar by stable IDs rather than duplicating dates in notes.
export function projectContext(raw:string,p:Plan):Result|undefined{
 const s=clean(raw).replace(/[.?!]+$/,'')
 const match=s.match(/^(?:pokaz (?:mi )?(?:plan |terminy )?projektu? |co z projektem |jakie (?:mam )?zadania (?:w projekcie|dla projektu) |show (?:me )?(?:the )?(?:plan for )?project |what is linked to project )(.+)$/)
 if(!match||withoutMemory(raw)||sensitiveText(raw))return
 const pl=!/^(?:show|what)/.test(s)
 const projects=p.projects?.filter(x=>clean(x.title)===match[1])||[]
 const goals=p.items.filter(i=>i.kind==='Goal'&&!i.private&&clean(i.title)===match[1]&&i.links?.length)
 if(!projects.length&&!goals.length)return
 const ids=new Set([...projects.flatMap(x=>x.steps),...goals.flatMap(i=>i.links||[])])
 const tasks=p.items.filter(i=>ids.has(i.id)&&eligible(i)).sort((a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time))
 const titles=projects.map(x=>x.title+' · '+x.due).concat(goals.map(i=>i.title+' · '+i.date))
 return {pl,text:[...titles,...tasks.map(i=>(done(i,i.date)?'✓ ':'')+i.title+' · '+i.date+' '+i.time)].join('\n')}
}

export function catchUp(raw:string,p:Plan,now=new Date()):Result|undefined{
 const s=clean(raw).replace(/[.?!]+$/,'')
 if(!/^(?:(?:przeplanuj|przenies|rozloz|zaplanuj|przesun) (?:mi )?(?:wszystkie )?(?:zalegl\w+|niedokonczone|niezrobione|niewykonane)|nie zdazyl[ae]m z zadaniami|(?:move|reschedule|replan) (?:my |all )?(?:overdue|unfinished|missed) (?:tasks|work))\b/.test(s))return
 const pl=!/^(?:move|reschedule|replan)/.test(s)
 const t=(a:string,b:string)=>pl?a:b
 const today=dateKey(now),start=shift(today,/\b(?:jutro|jutra|tomorrow)\b/.test(s)?1:0)
 const days=Number(s.match(/(?:na|over|across|przez) (?:kolejne |the next )?(\d+) (?:dni|days)/)?.[1]||1)
 const matches=[...s.matchAll(new RegExp(hours,'g'))]
 const bounds=matches.length?windowMinutes(matches[0]):{start:540,end:1260}
 const tail=s.replace(hours,'').replace(/^(?:przeplanuj|przenies|rozloz|zaplanuj|przesun|reschedule|replan|move|nie zdazyl[ae]m z zadaniami)\b/,'')
  .replace(/\b(?:zalegl\w*|niedokonczone|niezrobione|niewykonane|zadania|zadan|mi|wszystkie|na|od|do|dzis|dzisiaj|jutro|jutra|kolejne|dni|przez|my|all|overdue|unfinished|missed|tasks|work|to|today|tomorrow|from|over|across|the|next|days)\b|[, ]/g,'')
 const windows:{date:string,start:number,end:number}[]=[]
 const ask={pl,text:t('Które godziny są wolne? Podaj np. „jutro 9–12, pojutrze 16–19”.','When are you free? Try “tomorrow 9–12, the next day 16–19”.')}
 if(days<1||days>14||matches.length>28)return ask
 if(matches.length>1||s.match(marker)?.some(key=>!['jutro','tomorrow','today','dzis','dzisiaj'].includes(key))){
  const first=s.search(marker)
  if(first<0||s.slice(0,first).match(hours)||days!==1||/\b(?:nie|zajet\w*|bez|oprocz|except|busy|not|unavailable|cannot)\b/.test(s))return ask
  const prefix=s.slice(0,first).replace(/^(?:przeplanuj|przenies|rozloz|zaplanuj|przesun|reschedule|replan|move|nie zdazyl[ae]m z zadaniami)\b/,'')
  if(prefix.replace(/\b(?:zalegl\w*|niedokonczone|niezrobione|niewykonane|zadania|zadan|mi|wszystkie|na|od|my|all|overdue|unfinished|missed|tasks|work|from)\b|[, :]/g,''))return ask
  const parts=s.slice(first).split(marker).slice(1)
  if(parts.some(part=>!hours.test(part)))return ask
  const parsed=readDays(s.slice(first),today,pl)
  if(!parsed.windows||parsed.tasks.length)return ask
  for(const [date,ranges] of Object.entries(parsed.windows)){
   if(date<today||date>shift(today,14))return ask
   for(const range of ranges){
    windows.push({date,start:range.start,end:Math.min(1440,range.end)})
    if(range.end>1440)windows.push({date:shift(date,1),start:0,end:range.end-1440})
   }
  }
  windows.sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start)
 }else{
  if(!(bounds.end>bounds.start)||bounds.end>1440||tail&&tail!==String(days))return ask
  for(let n=0;n<days;n++)windows.push({date:shift(start,n),...bounds})
 }
 const due=(i:Item)=>[...(p.projects||[]).filter(x=>x.steps.includes(i.id)).map(x=>x.due),
  ...p.items.filter(g=>g.kind==='Goal'&&g.links?.includes(i.id)).map(g=>g.date)].sort()[0]||'9999-12-31'
 const queue=p.items.filter(i=>eligible(i)&&!done(i,i.date)&&(i.date<today||i.date===today&&i.time&&minutes(i.time)+i.duration<=now.getHours()*60+now.getMinutes()))
 if(!queue.length)return {pl,text:t('Nie widzę zaległych zadań do przesunięcia.','There are no overdue tasks to move.')}
 if(queue.length>80)return {pl,text:t('Ponad 80 zaległości. Zacznijmy od przeglądu zadań.','Over 80 tasks are overdue. Let’s review them first.')}
 const sorted=ordered(queue.sort((a,b)=>due(a).localeCompare(due(b))||rank(a)-rank(b)||a.date.localeCompare(b.date)))
 const fixed=p.items.filter(i=>!queue.includes(i)),gap=Math.max(10,p.rest||0)
 const items:Item[]=[]
 // Try alternative gaps before declaring failure. Cap the search on large calendars.
 let remaining=Math.max(2000,windows.length*queue.length)
 let failed=sorted[0]
 function place(at:number):boolean{
  if(at===sorted.length)return true
  const task=sorted[at],trial={...p,items:fixed.concat(items)}
  const deadline=due(task)
  const tried=new Set<string>()
  for(const {date,start,end} of windows){
   if(--remaining<0||date>deadline)break
   const w=windowFor(trial.items,task,date,gap)
   if(!w)continue
   const from=Math.max(start,w.start,date===today?now.getHours()*60+now.getMinutes()+1:0)
   for(const time of freeSlots(trial,date,from,Math.min(end,w.end),task.duration,4,gap)){
    if(tried.has(date+time))continue
    tried.add(date+time)
    items.push({...task,date,time})
    if(place(at+1))return true
    items.pop()
    if(remaining<0)return false
   }
  }
  if(!tried.size)failed=task
  return false
 }
 if(!place(0))return {pl,text:t('Nie znalazłem układu dla „','I couldn’t find a slot for “')+failed.title+t('” w podanych godzinach. Możesz rozszerzyć dostępność?','” within these hours. Can you extend the window?')}
 if(overlaps(p,items,today))return {pl,text:t('Widzę konflikt w planie. Niczego nie zmieniam.','There is a conflict. Nothing changed.')}
 return {pl,text:t('Proponuję nowe godziny dla zaległych zadań. Sprawdź je przed zapisem.','Here are new times for the missed tasks. Review them before saving.'),change:{items},
  explanation:t('Najpierw sprawdzam zależności i terminy projektów, potem priorytety i wolne godziny.','I check dependencies and project deadlines first, then priorities and open hours.')}
}
