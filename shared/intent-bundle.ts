import {clean,eligible,sensitiveText,withoutMemory} from './memory.ts'
import {budgetAt,dateKey,done,freeSlots,gbp,minutes,report,shift,windowFor,type Plan} from './planner.ts'
import {marker,workDate} from './calendar-words.ts'
import {planningTurn} from './planning-turn.ts'
import {overlaps} from './schedule.ts'
import {talk,type Reply} from './tasky.ts'
import {guide,type Action} from './control.ts'

type Bundle={view?:Action,reply:Reply&{pl:boolean}}
const calendar=/^(?:otworz|pokaz|otowrz|open|show) (?:mi |my |the )?(?:kalendarz|calendar|planner)$/
const money=/^(?:(?:sprawdz|pokaz|check|show)(?: mi| jeszcze| me| my)*[, ]+)?(?:czy (?:wystarczy|starczy)|czy mnie stac|stac mnie|ile (?:mi )?(?:zostalo|mam)|can i afford|do i have enough|how much (?:do i have|is left)|budzet|budget)\b/
const split=/\s*(?:[,;.]\s*(?:(?:i|oraz|and|then)\s+)?|\s+(?:i|and|oraz|a potem|then)\s+)(?=(?:otw[oó]rz|otowrz|poka[zż]|open|show|sprawd[zź]|check|czy|ile|can i|how much|do i|przenie[sś]|przesu[nń]|przeplanuj|reschedule|move|dodaj|zaplanuj|plan|add|schedule|usu[nń]|delete|zapami[eę]taj|remember)(?=\s|$))/iu

// Keep the stored identity, duration and links. A missing or ambiguous reference
// cannot be turned into a new task by the general command parser.
function moveOne(raw:string,p:Plan,now:Date,pl:boolean):Reply|undefined{
 const s=clean(raw)
 const match=s.match(/^(?:przenies|przesun|move|reschedule) (.+?) (?:na|to) (.+?)(?:[, ]+(?:bo|because|since) .*)?$/)
 if(!match||/zalegl|overdue|group|grup/.test(match[1]))return
 const t=(a:string,b:string)=>pl?a:b
 const today=dateKey(now),target=match[2].match(marker)?.[0]
 if(!target||target!==match[2])return {text:t('Na który dzień przenieść zadanie?','Which day should I move it to?')}
 const tomorrow=shift(today,1),date=workDate(target,today,today)
 const hint=match[1].replace(/^(?:my |tomorrow.s |jutrzejsz\w* |zadanie |task )+/,'')
 const study=/^(?:nauk\w*|study(?: session)?)$/.test(hint)
 const choices=p.items.filter(i=>eligible(i)&&!done(i,i.date)&&
  (!/jutrzejsz|tomorrow/.test(match[1])||i.date===tomorrow)&&
  (clean(i.title)===hint||study&&i.kind==='Study'))
 if(choices.length!==1)return {text:t('Które zadanie mam przenieść? Podaj jego dokładny tytuł.','Which task should move? Please give its exact title.')}
 const task=choices[0],rest=p.items.filter(i=>i.id!==task.id),gap=Math.max(p.rest||0,10)
 const window=windowFor(rest,task,date,gap)
 const late=(p.projects||[]).some(project=>project.steps.includes(task.id)&&project.due<date)||rest.some(i=>i.kind==='Goal'&&i.links?.includes(task.id)&&i.date<date)
 const from=Math.max(window?.start||0,date===today?now.getHours()*60+now.getMinutes()+1:0)
 const slots=(start:number)=>window&&freeSlots({...p,items:rest},date,Math.max(from,start),window.end,task.duration,1,gap)[0]
 const time=slots(task.time?minutes(task.time):540)||slots(540)
 const item={...task,date,time:time||''}
 if(late||!time||overlaps(p,[item],today))return {text:t('Nie udało mi się znaleźć wolnego terminu z zachowaniem zależności.','I couldn’t fit this within the deadlines and dependencies.')}
 return {text:t('Przenieść „','Move “')+task.title+'” '+task.date+' → '+date+' '+time+'?',change:{items:[item]}}
}

export function bundle(raw:string,p:Plan,now=new Date()):Bundle|undefined{
 if(withoutMemory(raw)||raw.length>1800)return
 const parts=raw.trim().replace(/[.?!]+$/,'').replace(/(sprawd[zź](?: jeszcze)?),\s+czy/iu,'$1 czy').split(split).filter(Boolean)
 const pl=/\b(?:otworz|pokaz|przenies|sprawdz|czy|dodaj|jutro|zaplanuj)\b/.test(clean(raw))
 const t=(a:string,b:string)=>pl?a:b
 const viewPart=parts.find(v=>calendar.test(clean(v)))
 const budget=parts.find(v=>money.test(clean(v)))
 if(parts.length<2||!viewPart&&!budget)return
 const work=parts.filter(v=>v!==viewPart&&v!==budget)
 const view=viewPart?guide('open calendar',p)?.action:undefined
 if(work.length>1||work.some(v=>sensitiveText(v))||parts.some(v=>/\b(?:usun|delete|forget|zapomnij|nie przenos|do not|dont|cancel)\b/.test(clean(v))))
  return {reply:{pl,text:t('Widzę kilka zmian. Którą najpierw omówimy?','I see several changes. Which should we review first?')}}
 const notes:string[]=[]
 if(view)notes.push(t('Otwieram kalendarz.','Opening Calendar.'))
 if(budget){
  const today=dateKey(now),r=report(p,today)
  const price=budget.match(/£\s*(\d+(?:[.,]\d{1,2})?)(?![\d.,])/)
  const amount=price?Math.round(Number(price[1].replace(',','.'))*100):0
  notes.push(!budgetAt(p,today).income?t('Uzupełnij dochód w Finansach, żebym mógł sprawdzić budżet.','Set an income in Finance so I can check your budget.'):
   t('Według zapisanych danych po odjęciu rezerwy zostaje ','After your recorded costs and reserve you have ')+gbp(r.free)+
   (amount?t(', po zakupie ',', after the purchase ')+gbp(r.free-amount)+'.':/wystarczy|stac|starczy|afford|enough/.test(clean(budget))?t('. Jaki koszt przyjąć?','. How much would it cost?'):'.'))
 }
 const job=work[0]
 const result=job?(moveOne(job,p,now,pl)??planningTurn(job,p,now)??(/^(?:dodaj|add|schedule|zaplanuj) /i.test(job)?talk(job,p,now):undefined)):undefined
 if(job&&(!result||result.change&&!result.change.items))return {view,reply:{pl,text:[...notes,t('Doprecyzuj proszę zmianę w planie.','Please clarify the calendar change.')].join('\n')}}
 return {view,reply:{...result,pl,text:[...notes,result?.text].filter(Boolean).join('\n')}}
}
