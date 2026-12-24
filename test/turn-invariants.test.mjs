import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,dateKey,empty,planSchema,setBudget,shift} from '../shared/planner.ts'
import {approve} from '../shared/tasky.ts'
import {planIssue} from '../shared/schedule.ts'
import {draftPayload,settleReply} from '../shared/draft.ts'
import {historyLines,recordTurn} from '../shared/history.ts'
import {readDraft,turnInput} from '../server/context.mjs'
import {decodeTurn,TurnError} from '../server/turn.mjs'

const now=new Date('2031-05-14T10:00'),day=dateKey(now)
function random(seed){return ()=>{seed=seed*1664525+1013904223>>>0;return seed/4294967296}}
const titles=['Raport','Raport roczny','Spacer','Spacer z psem','Joga','Obiad','Obiad firmowy','Zebranie']
function start(r){
 let p=setBudget(empty(),day,{income:200000,costs:50000,reserve:0,estimate:0})
 p.groups.push('Zespół');p.memory=['Lubię herbatę','Trening mam w środy'];p.memoryDates=['2031-01-01','2031-01-02']
 for(let i=0;i<14;i++){
  const kind=['Task','Study','Event','Habit','Expense','Goal'][i%6]
  p.items.push({...blank(kind,shift(day,Math.floor(r()*6))),title:titles[Math.floor(r()*titles.length)]+(r()<.4?' '+i:''),time:kind==='Expense'||kind==='Goal'?'':String(8+Math.floor(r()*12)).padStart(2,'0')+':00',value:kind==='Expense'||kind==='Goal'?1000+i:0,saved:kind==='Goal'?200:0,notes:'keep '+i})
 }
 p.items.push({...blank('Event',shift(day,1)),title:'Ukryta wizyta',time:'09:30',private:true},{...blank('Medication',shift(day,1),'Health'),title:'Ukryty preparat',time:'22:22',duration:1,remind:true,private:true});p.health=true
 return p
}
// Return the action together with every saved entry it is allowed to touch.
function action(r,p){
 const pick=list=>list[Math.floor(r()*list.length)],item=pick(p.items.filter(i=>!i.private)),date=shift(day,1+Math.floor(r()*5)),time=String(11+Math.floor(r()*9)).padStart(2,'0')+':15'
 // A title may belong to several entries. The tool takes the one that fits, never another title.
 const only=new Set(p.items.filter(i=>!i.private&&i.title===item.title).map(i=>i.id))
 return pick([
  ()=>[['Task','Nowe '+Math.floor(r()*99),date,time,20],new Set()],()=>[['Expense','Zakup',day,null,null,null,Math.floor(r()*50)+.5],new Set()],
  ()=>[['move',item.title,date,time,item.date],only],()=>[['edit',item.title,{minutes:35},item.date],only],()=>[['remove',item.title,item.date],only],()=>[['done',item.title,item.date],only],
  ()=>[['deposit',item.title,5],only],()=>[['budget',1500],new Set()],()=>[['remember','Fakt '+Math.floor(r()*99)],new Set()],()=>[['forget','Lubię herbatę'],new Set()],()=>[['theme','dark'],new Set()],()=>[['open','Calendar',date],new Set()],
  ()=>[['shift',date,45],new Set(p.items.filter(i=>i.date===date).map(i=>i.id))],()=>[['move',item.title,'2031-02-30'],only],()=>[['remove','Ukryta wizyta'],new Set()],()=>[['wrong'],new Set()]
 ])()
}
test('random sequences change only what they name, or nothing at all',()=>{
 let accepted=0,refused=0
 for(let seed=1;seed<=600;seed++){
  const r=random(seed),p=start(r),frozen=JSON.stringify(p),list=Array.from({length:1+Math.floor(r()*4)},()=>action(r,p))
  const actions=list.map(x=>x[0]),allowed=new Set(list.flatMap(x=>[...x[1]]))
  let reply
  try{reply=decodeTurn(['Oto propozycja.',...actions],p,now,day,true)}
  catch(error){assert.ok(error instanceof TurnError,seed+' '+error.stack);refused++;assert.equal(JSON.stringify(p),frozen);continue}
  accepted++
  const label=seed+' '+JSON.stringify(actions)
  assert.ok(!actions.some(a=>a[0]==='wrong'||a[1]==='Ukryta wizyta'||a[2]==='2031-02-30'),label)
  assert.equal(JSON.stringify(p),frozen,'The saved plan is never changed by a reply '+label)
  // What travels next holds no private entry and no title that only a warning has shown.
  const settled=settleReply(undefined,reply,true),lines=historyLines(recordTurn([],'polecenie',settled)).join('\n')
  assert.doesNotMatch(lines,/Ukryt|22:22|keep \d/,label)
  assert.doesNotMatch(settled.shown,/Ukryt|22:22/,label)
  if(!settled.change)continue
  const wire=JSON.stringify(turnInput(p,{prompt:'dalej',draft:draftPayload(settled.change,p),history:[]},now))
  assert.doesNotMatch(wire,/Ukryt|22:22|keep \d|£|1500/,label)
  assert.equal(readDraft(draftPayload(settled.change,p)).items.length,settled.change.items?.length||0)
  const next=planSchema.parse(JSON.parse(JSON.stringify(approve(p,settled.change))))
  assert.equal(planIssue(p,next,now),'',label)
  for(const old of p.items)if(!allowed.has(old.id))assert.deepEqual(next.items.find(i=>i.id===old.id),JSON.parse(JSON.stringify(old)),label)
  const count=op=>actions.filter(a=>a[0]===op).length
  const removed=new Set(p.items.filter(i=>!next.items.some(n=>n.id===i.id)).map(i=>i.id))
  assert.ok(removed.size<=count('remove'),label)
  const added=next.items.filter(i=>!p.items.some(n=>n.id===i.id)).length
  assert.ok(added<=count('Task')+count('Expense')&&added>=count('Expense'),label)
  if(!count('budget'))assert.deepEqual(next.budgets,p.budgets,label)
  if(!count('remember')&&!count('forget'))assert.deepEqual(next.memory,p.memory,label)
 }
 assert.ok(accepted>150&&refused>100,accepted+' accepted, '+refused+' refused')
})

test('a second random message never loses a part of the draft in silence',()=>{
 let checked=0
 for(let seed=1;seed<=3000;seed++){
  const r=random(seed*7),p=start(r),secret={...blank('Medication',shift(day,2),'Health'),title:'Ukryty lek',time:'21:21',duration:1,remind:true,private:true}
  const step=()=>Array.from({length:1+Math.floor(r()*3)},()=>action(r,p)[0])
  let first,second,actions
  try{first=decodeTurn(['Szkic.',...step()],p,now,day,true)}catch{continue}
  if(!first.change?.items?.length)continue
  const previous={...first.change,items:[...first.change.items,secret],grantHealth:true}
  actions=r()<.4?[['keep'],...step()]:step()
  try{second=decodeTurn(['Poprawka.',...actions],p,now,day,true,readDraft(draftPayload(previous,p)))}catch(error){assert.ok(error instanceof TurnError,seed+' '+error.stack);continue}
  if(!second.change)continue
  checked++
  const settled=settleReply(previous,second,true),change=settled.change,label=seed+' '+JSON.stringify([first.change.items.map(i=>i.title),actions])
  assert.ok(change.items.some(i=>i.id===secret.id),label)
  assert.equal(new Set(change.items.map(i=>i.id)).size,change.items.length,label)
  assert.ok(planSchema.safeParse(approve(p,change)).success,label)
  for(const old of previous.items.filter(i=>!i.private)){
   if(change.items.some(i=>i.id===old.id))continue
   assert.ok(settled.shown.includes(old.title)||actions.some(a=>a[0]==='remove'&&old.title.includes(a[1])),label+' lost '+old.title)
  }
  if(previous.budget&&!actions.some(a=>a[0]==='budget'))assert.deepEqual(change.budget,previous.budget,label)
  if(previous.memory&&!change.forget)assert.ok([change.memory,...change.facts||[]].includes(previous.memory),label)
 }
 assert.ok(checked>300,'checked '+checked)
})
