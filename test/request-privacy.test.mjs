import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,dateKey,empty,setBudget,shift} from '../shared/planner.ts'
import {brain,decodeTurn,turnInput} from '../server/brain.mjs'
import {readData} from '../server/context.mjs'
import {draftPayload,settleReply} from '../shared/draft.ts'
import {historyLines,recordSave,recordTurn} from '../shared/history.ts'

const now=new Date('2030-02-04T09:00'),day=dateKey(now),next=shift(day,1)
const config={account:'0'.repeat(32),token:'fake-only',free:true}
function plan(){
 let p=setBudget(empty(),day,{income:120000,costs:30000,reserve:10000,estimate:0})
 const add=(kind,title,date,rest={})=>p.items.push({...blank(kind,date),title,...rest})
 add('Expense','Obiad firmowy',day,{value:1000});add('Expense','Obiad rodzinny',day,{value:1200});add('Expense','Obiad w restauracji',day,{value:1400})
 add('Expense','Internet','2030-02-20',{value:1800,bill:true,repeat:'Monthly'})
 add('Goal','Rower','2030-12-01',{value:58000,saved:1200});add('Goal','Rower elektryczny','2031-12-01',{value:258000,saved:0})
 add('Event','Wizyta u lekarza',next,{time:'10:00'});add('Event','Spotkanie projektowe',next,{time:'14:00'})
 add('Task','Prezent dla Oli',shift(day,60));add('Task','Internet w biurze',shift(day,90));add('Task','Stare porządki',shift(day,-40))
 add('Task','Test wzroku',next,{private:true,time:'08:00'})
 p.items.push({...blank('Medication',next,'Health'),title:'Tajny preparat',time:'21:00',duration:1,remind:true,private:true});p.health=true
 p.groups.push('Terapia par','Kapela','Kapela dziecięca')
 p.memory=['Mój pies to Reks','Reks boi się burzy','Kod do garażu to 4821','Brat Oli mieszka w Gdyni','Biorę leki rano','Tomek pracuje nad projektem Orion','Projekt Orion dotyczy fotografii']
 p.memoryDates=p.memory.map(()=>'2030-01-01')
 p.projects=[{kind:'Goal',title:'Rozwód i podział',due:shift(day,200),steps:[p.items.find(i=>i.title==='Prezent dla Oli').id]}]
 return p
}
// Capture the exact body prepared for the provider.
async function sent(t,p,body,...replies){
 const bodies=[]
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  assert.equal(new URL(url).hostname,'api.cloudflare.com')
  bodies.push(JSON.parse(options.body))
  return Response.json({output_text:JSON.stringify(replies[Math.min(bodies.length,replies.length)-1]),usage:{total_tokens:3,input_tokens:2}})
 })
 const result=await brain(config,p,{pl:true,history:[],...body},now)
 return {...result,bodies,wire:bodies.map(b=>b.input).join('\n')}
}
const money=/1200|1000|1400|1800|£|580|2580|"finance"|available|income/
const secrets=/lekarz|wzroku|preparat|21:00|4821|garaż|Biorę leki|Terapia|Rozwód/i

test('messages with similar words carry no expenses, totals, goals or sensitive details',async t=>{
 for(const prompt of ['Zaplanuj mi obiad na jutro','Jutro o 14 nie będzie działał internet, przełóż spotkanie','Pokaż wydatek Obiad firmowy','Otwórz kalendarz','hej','Muszę naprawić rower przed wyjazdem','Pani Terapia nie istnieje','Kup prezent, nie mam pieniędzy przy sobie','zaplanuj obiat na jutro','open the calendar','What is on tomorrow?']){
  const {wire}=await sent(t,plan(),{prompt},['OK'])
  const data=JSON.parse(wire);delete data.request
  const text=JSON.stringify(data)
  assert.doesNotMatch(text,money,prompt)
  assert.doesNotMatch(text,/Obiad (firmowy|rodzinny|w rest)|Rower|"Internet"|"Bill"|"Expense"|"Goal"/,prompt)
  assert.doesNotMatch(text,prompt.includes('Terapia')?/lekarz|preparat|4821|Rozwód/i:secrets,prompt)
 }
})

test('distant and overdue titles, unnamed groups and unrelated notes stay local',()=>{
 const p=plan(),input=q=>turnInput(p,{prompt:q,history:[]},now)
 const calendar=input('Otwórz kalendarz')
 assert.deepEqual(calendar.schedule,[])
 assert.deepEqual(calendar.busy,[[next,'10:00','10:30'],[next,'14:00','14:30']])
 assert.deepEqual(calendar.notes,[])
 assert.deepEqual(calendar.groups,['Personal','University','Work','Health','Home'])
 assert.equal(calendar.otherGroups,3)
 assert.deepEqual(calendar.projects,[])
 assert.ok(input('Dodaj próbę do kapeli').groups.includes('Kapela'))
 assert.ok(!input('Dodaj próbę do kapeli').groups.includes('Terapia par'))
 assert.ok(input('Przełóż prezent dla Oli').schedule.some(r=>r[1]==='Prezent dla Oli'))
 assert.ok(!input('Kup prezent').schedule.some(r=>r[1]==='Prezent dla Oli'))
 assert.ok(input('Przełóż wizytę u lekarza').schedule.some(r=>r[1]==='Wizyta u lekarza'))
 assert.ok(input('Jak wabi się mój pies?').notes.some(n=>/Reks/.test(n[0])))
 assert.ok(!JSON.stringify(input('Jaki jest kod do garażu?')).includes('4821'))
 assert.equal(turnInput(p,{prompt:'x',view:'Terapia par',history:[]},now).view,'Group')
})

test('one read per message returns only the requested data',async t=>{
 const p=plan(),ask=(read,done=['Gotowa odpowiedź.'])=>sent(t,p,{prompt:'Ile mi zostało?'},['Sprawdzam.',read],done)
 const finance=await ask(['read','finance'])
 assert.equal(finance.bodies.length,2)
 assert.doesNotMatch(finance.bodies[0].input,money)
 const data=JSON.parse(finance.bodies[1].input).data
 assert.deepEqual(data,{finance:{month:'2030-02',currency:'GBP',income:1200,fixedCosts:300,reserve:100,spent:36,bills:18,billsUnpaid:18,unpaidCount:1,available:746}})
 assert.doesNotMatch(finance.bodies[1].input,/Obiad|Internet|Rower/)
 assert.equal(finance.reply.text,'Gotowa odpowiedź.')
 assert.deepEqual(finance.reply.topics,['finance'])
 const goals=JSON.parse((await ask(['read','goals','Rower'])).bodies[1].input).data
 assert.deepEqual(goals.goals.map(g=>g.title),['Rower'])
 const rows=JSON.parse((await ask(['read','schedule',next,next])).bodies[1].input).data
 assert.deepEqual(rows.schedule.map(r=>r[1]),['Private entry','Spotkanie projektowe'])
 const found=JSON.parse((await ask(['read','entry','prezent'])).bodies[1].input).data
 assert.deepEqual(found.schedule.map(r=>r[1]),['Prezent dla Oli'])
 // Words from the conversation search widely. Words nobody used find only an exact match.
 const strict=JSON.parse((await ask(['read','notes','pies Reks'])).bodies[1].input).data
 assert.deepEqual(strict.notes.map(n=>n[0]),['Mój pies to Reks'])
 const notes=JSON.parse((await sent(t,p,{prompt:'Co wiesz o moim psie, Reksie?'},['',['read','notes','pies Reks']],['Już wiem.'])).bodies[1].input).data
 assert.ok(notes.notes.every(n=>/Reks/.test(n[0]))&&notes.notes.length===2)
 for(const topic of [['read','goals'],['read','entry','lekarz'],['read','entry','obiad'],['read','entry','preparat'],['read','notes','kod garaż leki'],['read','groups'],['read','projects'],['read','schedule',next,next]])
  assert.doesNotMatch((await ask(topic)).bodies[1].input.replace(/"request":"[^"]*"/,''),/preparat|wzroku|4821|Biorę leki|Obiad|Wizyta u lekarza/,JSON.stringify(topic))
})

test('reads stay bounded and never run the rest of an unfinished answer',async t=>{
 const p=plan()
 const loop=await sent(t,p,{prompt:'x'},['a',['read','finance']])
 assert.equal(loop.bodies.length,3)
 assert.equal(loop.reply.invalid,true)
 const mixed=await sent(t,p,{prompt:'x'},['a',['read','finance'],['theme','light']],['b',['theme','light']])
 assert.equal(mixed.reply.views.length,1)
 for(const bad of [['read','expenses'],['read','medication'],['read','bills'],['read','schedule','2030-01-01','2031-01-01'],['read']]){
  const r=await sent(t,p,{prompt:'x'},['a',bad],['Nie wiem.'])
  assert.equal(r.bodies.length,2,JSON.stringify(bad))
  assert.ok(!r.bodies[1].input.includes('"data"'),JSON.stringify(bad))
 }
})

test('single expenses and bills are listed by the app under their exact name',()=>{
 const r=decodeTurn(['Oto wydatek.',['list','expenses',day,'Obiad firmowy']],plan(),now)
 assert.match(r.local,/Obiad firmowy/)
 assert.doesNotMatch(r.local,/rodzinny|restauracji/)
 assert.doesNotMatch(r.said+(r.memo||''),/firmowy/)
 assert.match(decodeTurn(['Podział.',['list','spending']],plan(),now).local,/Personal · £36.00/)
})

test('a draft reaches the provider without amounts, private entries or saved notes',async t=>{
 const p=plan(),first=decodeTurn(['OK',['budget',1500],['Expense','Kino',day,null,null,null,40],['Medication',null,next,'20:15'],['deposit','Rower',50]],p,now)
 const {wire}=await sent(t,p,{prompt:'Otwórz kalendarz',draft:draftPayload(first.change,p)},['OK'])
 const draft=JSON.parse(wire).draft
 assert.doesNotMatch(wire,/1500|£|20:15|580/)
 assert.equal(draft.hiddenPrivateReminders,1)
 assert.deepEqual(draft.budget,['income'])
 const exact=await sent(t,p,{prompt:'O 100 więcej',draft:draftPayload(first.change,p)},['a',['read','draft']],['OK',['budget',1600]])
 assert.equal(JSON.parse(exact.bodies[1].input).data.draft.budgetGBP.income,1500)
 assert.equal(exact.reply.change.budget.income,160000)
})

test('history forgets amounts at once and shortens older money and private turns',()=>{
 const p=plan();let turns=[]
 const turn=(user,...actions)=>{const r=decodeTurn(['Zostało Ci £746.20 z 1200.',...actions],p,now),s=settleReply(undefined,r,true);turns=recordTurn(turns,user,s);return s}
 const budget=turn('Ustaw budżet na 1500',['budget',1500])
 turns=recordSave(turns,budget.change)
 const fresh=historyLines(turns).join('\n')
 assert.match(fresh,/User: Ustaw budżet na 1500/)
 assert.doesNotMatch(fresh.replace('budżet na 1500',''),/1500|746|1200/)
 assert.match(fresh,/saved: monthly income/)
 turn('Leki o 20:15',['Medication',null,next,'20:15'])
 turn('Pokaż jutro',['open','Calendar',next])
 turn('Spotkanie o 10',['Event','Narada',next,'10:00'])
 const later=historyLines(turns).join('\n')
 assert.doesNotMatch(later,/1500|20:15|Leki/)
 assert.match(later,/Earlier: monthly income/)
 assert.match(later,/Earlier: a private reminder/)
 assert.match(later,/Narada|Spotkanie o 10/)
 // Names from a conflict, a duplicate or a dropped entry are shown on this device only.
 assert.doesNotMatch(later,/lekarz/i)
 assert.ok(historyLines(turns).length<=12)
})

test('a word shared by most notes selects none of them, while an explicit read still can',()=>{
 const p=empty()
 p.memory=[...Array.from({length:40},(_,i)=>'Wpis '+i+' bez znaczenia dla planu'),'Lampka stoi w garderobie'];p.memoryDates=p.memory.map(()=>'')
 assert.deepEqual(turnInput(p,{prompt:'Zrób plan bez spotkań',history:[]},now).notes,[])
 assert.deepEqual(turnInput(p,{prompt:'Gdzie stoi lampka bez abażuru?',history:[]},now).notes.map(n=>n[0]),['Lampka stoi w garderobie'])
 const read=readData([['read','notes','wpis']],p,{prompt:'Co zapisałem?'},now).notes
 assert.ok(read.length>0&&read.length<=6)
})
