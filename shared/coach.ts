import {blank,dateKey,done,freeSlots,gbp,minutes,monday,onDay,report,shift,type Plan,type Item} from './planner.ts'
import {clean,namedTopics,sensitiveText} from './memory.ts'
import {pounds,transfer} from './finance.ts'
import {overlaps} from './schedule.ts'
import type {Reply} from './tasky.ts'

export type Review={pl:boolean,ids?:string[]}
type Response=Reply&{pl:boolean,next?:Review}
export const reviewable=(i:Item,now=new Date())=>['Study','Task'].includes(i.kind)&&!i.private&&i.repeat==='Once'&&!done(i,i.date)&&
 (i.date>dateKey(now)||i.date===dateKey(now)&&(!i.time||minutes(i.time)>now.getHours()*60+now.getMinutes()))
const subject=(i:Item)=>i.title.split(' · ')[0].replace(/^(?:nauka|study|learn|learning|nauk[ęi])\s+/i,'').trim()
export function askReview(items:Item[],pl:boolean):Response{
 const names=[...new Set(items.map(i=>i.title))].slice(0,3).join(', ')
 return {pl,next:{pl,ids:items.map(i=>i.id)},text:names+' ('+items.length+'). '+(pl?
  'Co się sprawdza, a co Ci przeszkadza? Jak się z tym czujesz? Mogę zmienić długość sesji lub porę dnia. Opis zostanie w tej rozmowie.':
  'What works, what gets in the way and how do you feel about it? I can adjust the length or time of day. Your comments stay in this chat.')}
}
export function review(q:string,p:Plan,state?:Review,now=new Date()):Response|undefined{
 const s=clean(q).trim().replace(/[?!.]+$/,'')
 if(!state&&!/(?:\bplan\b.*(?:nie dziala|nie sprawdza|nie pasuje|doesn.t work|isn.t working|nie wychodzi)|feedback (?:on|do)|(?:zmienmy|poprawmy) plan|nie daje rady z planem)/.test(s))return
 const pl=state?.pl??!/feedback on|work(?:ing)?\b/.test(s)
 const t=(a:string,b:string)=>pl?a:b
 const all=p.items.filter(i=>reviewable(i,now))
 if(!all.length)return {pl,text:t('Nie widzę przyszłych jednorazowych zadań ani sesji do poprawy.','I found no upcoming one-off tasks or study sessions to adjust.')}
 if(!state?.ids){
  const name=s.replace(/^(?:sluchaj[, ]+)?(?:moj |my |the )?(?:feedback (?:on|do) |poprawmy |zmienmy )?(?:plan(?:u)? )?/,'')
   .replace(/\b(?:nie dziala|nie sprawdza|nie pasuje|doesn.t work|isn.t working|nie wychodzi).*$/,'').replace(/^(?:nauk[ai]|study|pracy|work|plan)\b\s*/,'').trim()
  const project=p.projects?.find(x=>clean(x.title)===name)
  const items=all.filter(i=>project?project.steps.includes(i.id):name?
   namedTopics(i.title+' '+i.group,[name]).has(name):!!state&&(/nauk|study/.test(s)?i.kind==='Study':/pracy|work/.test(s)&&i.kind==='Task'))
  const options=[...new Set(all.map(i=>subject(i)))].filter(Boolean).slice(0,5)
  if(!items.length||items.length>15||!project&&new Set(items.map(i=>clean(i.group+' '+subject(i)))).size>1)
   return {pl,next:{pl},text:t('Spróbujmy to poprawić. Który plan masz na myśli? Podaj nazwę zadania, projektu lub grupy.','Let’s work on this. Which plan? Name the task, project or group.'),choices:options}
  return askReview(items,pl)
 }
 const items=all.filter(i=>state.ids!.includes(i.id))
 if(items.length!==state.ids.length)return {pl,text:t('Plan uległ zmianie. Wybierz go ponownie.','The plan changed. Please select it again.')}
 const again=(text:string):Response=>({pl,next:state,text})
 if(/nie zmieniaj|bez zmian|leave it|keep it|wszystko (?:ok|dziala)|podoba mi sie$/.test(s))
  return {pl,text:t('Dzięki za opinię. Zostawiam plan bez zmian.','Thanks for letting me know. I’ll leave the plan as it is.')}
 const explicit=s.match(/\b(\d+)\s*min/)
 const shorter=/za dlug|zbyt dlug|krot|zmeczon|meczac|too long|shorter|tired|overwhelm/.test(s)
 const longer=/dluz|za krot|longer|too short/.test(s)
 const evening=/wieczor|evening|za wczes|too early/.test(s),morning=/rano|morning|za pozno|too late/.test(s)
 if((!explicit&&!shorter&&!longer&&!evening&&!morning)||evening&&morning||/\bnie (?:chce|skracaj|wydluzaj)|don.t|o \d|at \d/.test(s))
  return again(t('Co byłoby łatwiejsze? Podaj długość w minutach lub wybierz poranek albo wieczór.','What would help? Give a length in minutes or choose morning or evening.'))
 const duration=explicit?+explicit[1]:longer?Math.max(...items.map(i=>i.duration))+10:shorter?Math.min(25,Math.floor(Math.min(...items.map(i=>i.duration))/2)):undefined
 if(duration!==undefined&&(duration<5||duration>180))return again(t('Ile minut będzie wygodne? Wybierz od 5 do 180.','Choose a length between 5 and 180 minutes.'))
 const rest={...p,items:p.items.filter(i=>!state.ids!.includes(i.id))}
 const changes:Item[]=[]
 const blocked=t('Brakuje miejsca w tym dniu. Spróbuj innej pory lub krótszej sesji.','That does not fit. Try another time of day or a shorter session.')
 for(const i of items){
  const next={...i,duration:duration??i.duration}
  if(morning||evening){
   const start=Math.max(evening?1020:480,i.date===dateKey(now)?now.getHours()*60+now.getMinutes()+1:0)
   next.time=freeSlots(rest,i.date,start,evening?1320:720,next.duration,1,0)[0]
   if(!next.time)return again(blocked)
  }
  if((next.time!==i.time||next.duration>i.duration)&&overlaps(rest,[next],dateKey(now)))return again(blocked)
  rest.items.push(next);changes.push(next)
 }
 const key=subject(items[0])
 const keep=duration&&items.every(i=>i.kind==='Study'&&subject(i)===key)&&key&&!sensitiveText(key)&&!/tylko (?:teraz|dzis|raz)|nie zapamietuj|just (?:once|today)|do not remember/.test(s)
 const memory=keep?t('Sesje','Sessions')+' · '+key+' · '+duration+' min':undefined
 return {pl,text:t('Dziękuję, że o tym mówisz. Sprawdź proponowane zmiany. ','Thanks for sharing. Review these changes. ')+
  (memory?t('Po akceptacji zapamiętam też długość sesji dla tego tematu.','Approval also saves the session length for this subject.'):''),
  change:{items:changes,memory}}
}

export function progress(p:Plan,today:string,pl:boolean){
 const count=(start:string)=>{
  let checked=0,total=0
  for(let d=start;d<=today;d=shift(d,1))for(const i of onDay(p,d)){
   if(i.private||i.kind==='Medication')continue
   total++;if(done(i,d))checked++
  }
  return checked+' / '+total
 }
 const goals=p.items.filter(i=>i.kind==='Goal'&&!i.objective&&!i.private)
 const sum=(k:'saved'|'value')=>gbp(goals.reduce((n,i)=>n+i[k],0))
 return [(pl?'Dziś':'Today')+' · '+count(today),(pl?'Od poniedziałku':'Since Monday')+' · '+count(monday(today)),
  (pl?'Cele oszczędnościowe':'Savings goals')+' · '+sum('saved')+' / '+sum('value'),
  (pl?'Wpłaty netto w miesiącu':'Net deposits this month')+' · '+gbp(report(p,today).transferred)].join('\n')
}
export function progressCommand(q:string,p:Plan):Response|undefined{
 const s=clean(q).trim().replace(/[?!.]+$/,'')
 if(/^(jak mi idzie|jak (?:stoje z|ida mi) oszczed|pokaz (?:moje )?postepy|how am i doing|show (?:my )?progress)/.test(s)){
  const pl=!/^(show|how)/.test(s)
  return {pl,text:progress(p,dateKey(),pl)}
 }
 const create=q.trim().match(/^(?:(?:dodaj|utw[oó]rz|stw[oó]rz|zapisz|ustaw) (?:mi )?(?:nowy )?cel|(?:add|create|save|set) (?:a )?(?:new )?goal)(?:\s*:\s*|\s+)(.+?)(?: (?:w grupie|in group) (.+?))?(?: (?:do|by) (\d{4}-\d{2}-\d{2}))?$/iu)
 if(create){
  const pl=/^(dodaj|utworz|stworz|zapisz|ustaw)/.test(s)
  const group=p.groups.find(g=>clean(g)===clean(create[2]||'Personal'))
  const date=create[3]||dateKey(),title=create[1].trim()
  if(p.items.some(i=>i.kind==='Goal'&&!i.private&&i.group===group&&clean(i.title)===clean(title)))
   return {pl,text:pl?'Masz już taki cel w tej grupie.':'That goal is already in this group.'}
  if(!group||title.length>160||!title||date<dateKey()||dateKey(new Date(date+'T12:00'))!==date||/£|gbp|pln|zł|oszcz|saving|\d+:\d+|\b(?:usun|delete|dodaj|jutro|tomorrow|zaplanuj)\b|przypom|remind/i.test(title))
   return {pl,text:pl?'Podaj zwykły cel, istniejącą grupę i opcjonalną datę RRRR-MM-DD. Kwotę dodasz w Goals.':'Give an objective, an existing group and an optional YYYY-MM-DD date. Use Goals for savings amounts.'}
  const summary=pl?'Dodać cel „'+title+'” do grupy „'+group+'”? W szkicu ustawiłem dzisiejszą datę. Możesz ją zmienić.':'Add “'+title+'” to “'+group+'”? I used today’s date. You can change it in the draft.'
  return {pl,text:!create[3]?summary:pl?'Sprawdź cel, grupę i termin. W szkicu możesz dodać przypomnienie.':'Check the goal, group and date. You can add a reminder in the draft.',
   change:{items:[{...blank('Goal',date,group),title,objective:true}]}}
 }
 const link=s.match(/^(?:powiaz zadanie|polacz zadanie|link task) (.+?) (?:z celem|to goal) (.+)$/)
 if(link){
  const pl=!s.startsWith('link ')
  const candidates=(title:string)=>p.items.filter(i=>!i.private&&clean(i.title)===title)
  const tasks=candidates(link[1]).filter(i=>['Task','Study','Event','Habit'].includes(i.kind))
  const goals=candidates(link[2]).filter(i=>i.kind==='Goal')
  if(tasks.length!==1||goals.length!==1)return {pl,text:pl?'Podaj dokładne, unikalne nazwy zadania i celu.':'Give the exact, unique task and goal titles.'}
  const goal=goals[0],task=tasks[0]
  if(goal.links?.includes(task.id))return {pl,text:pl?'Zadanie jest już powiązane.':'Already linked.'}
  return {pl,text:(pl?'Powiązać zadanie ':'Link task ')+task.title+' · '+task.group+' → '+goal.title+'?',
   change:{items:[{...goal,links:[...goal.links||[],task.id]}]}}
 }
 const match=s.match(/^(wplac|wyplac|deposit|withdraw) (.+?) (?:na|z|to|from|into) (?:celu? |goal )?(.+)$/)
 if(!match)return
 const pl=/^w/.test(s)
 const goals=p.items.filter(i=>i.kind==='Goal'&&!i.objective&&!i.private&&clean(i.title)===match[3])
 const value=(/^(wyplac|withdraw)/.test(s)?-1:1)*pounds(match[2])
 if(goals.length!==1||!value)return {pl,text:pl?'Podaj kwotę w GBP i jednoznaczną nazwę celu.':'Give an amount in GBP and a unique savings goal name.'}
 try{
  const next=transfer(goals[0],value)
  return {pl,text:(pl?'Zapis w planie, bez przelewu bankowego. ':'Planner record only. No bank transfer. ')+gbp(goals[0].saved)+' → '+gbp(next.saved),change:{items:[next]}}
 }catch{return {pl,text:pl?'Sprawdź kwotę i saldo celu.':'Check the amount and goal balance.'}}
}
