import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,budgetAt,empty,planSchema,shift} from '../shared/planner.ts'
import {approve} from '../shared/tasky.ts'
import {observeChanges} from '../shared/memory.ts'
import {describe,verify} from '../shared/outcome.ts'
import {brain} from '../server/brain.mjs'
import {fromArguments,fromRow,operations} from '../server/intents.mjs'
import {tools} from '../server/turn.mjs'
import * as scope from '../scripts/scope-cases.mjs'
import {play} from '../scripts/run-chat-scenarios.mjs'

// An action may do what was asked for and nothing more.
const now=new Date('2031-02-03T10:00'),day='2031-02-03',T='2031-02-04',config={account:'0'.repeat(32),token:'fake-only',free:true}
async function ask(prompt,answers,{plan=empty(),pl=true}={}){
 const network=globalThis.fetch,sent=[]
 globalThis.fetch=async(url,options)=>{
  assert.match(String(url),/^https:\/\/api\.cloudflare\.com\//)
  sent.push(JSON.parse(options.body))
  return Response.json({output_text:JSON.stringify(answers[Math.min(sent.length,answers.length)-1]),usage:{total_tokens:2,input_tokens:1}})
 }
 try{const {reply}=await brain(config,plan,{prompt,pl,selected:day},now);return {reply,sent,change:reply.change,text:reply.text||'',saved:reply.change?planSchema.parse(JSON.parse(JSON.stringify(observeChanges(plan,approve(plan,reply.change))))):plan}}finally{globalThis.fetch=network}
}
const item=(kind,title,rest={})=>({...blank(kind,rest.date||T),title,...rest}),titles=p=>p.items.map(i=>i.title).sort().join()
const three=()=>({...empty(),items:['Pranie','Raport','Obiad'].map(t=>item('Task',t))}),wants=(...x)=>['wants',...x]

test('1. removing one entry never removes a day, another entry, a group or a note',async()=>{
 const p={...three(),memory:['Pranie robię w sobotę'],memoryDates:['']},prompt='Usuń Pranie i otwórz kalendarz.',list=wants(['Usuń Pranie','remove'],['otwórz kalendarz','open']),view=['open','Calendar']
 const wide=await ask(prompt,[['',list,['removeDay',T],view]],{plan:p})
 assert.equal(titles(wide.saved),'Obiad,Pranie,Raport')
 for(const other of [['remove','Raport'],['removeDay',T],['removeGroup','Work'],['forget','Pranie robię w sobotę']]){
  const r=await ask(prompt,[['',list,['remove','Pranie'],other,view]],{plan:p})
  assert.equal(titles(r.saved),'Obiad,Raport',JSON.stringify(other))
  assert.deepEqual([r.saved.memory,r.saved.groups],[p.memory,p.groups],JSON.stringify(other))
 }
 // The model may not widen the wish itself either.
 const renamed=await ask(prompt,[['',wants(['Usuń Pranie','removeDay'],['otwórz kalendarz','open']),['removeDay',T],view]],{plan:p})
 assert.equal(titles(renamed.saved),'Obiad,Pranie,Raport')
 const all=await ask('Usuń wszystko jutro i otwórz kalendarz',[['',wants(['Usuń wszystko jutro','removeDay'],['otwórz kalendarz','open']),['removeDay',T],view]],{plan:p})
 assert.equal(titles(all.saved),'')
 const two=await ask('Usuń Pranie i Raport',[['',['remove','Pranie'],['remove','Raport']]],{plan:p})
 assert.equal(titles(two.saved),'Obiad')
})
test('2. an operation without a wish does not reach the draft',async()=>{
 const prompt='Dodaj obiad jutro o 17:00 i otwórz kalendarz.',list=wants(['Dodaj obiad jutro o 17:00','Task'],['otwórz kalendarz','open']),meal=['Task','Obiad',T,'17:00',30],p=()=>({...empty(),items:[item('Task','Pranie'),item('Goal','Rower',{value:9000,saved:1000})],memory:['Lubię jazz'],memoryDates:['']})
 for(const extra of [['budget',500],['reserve',850],['costs',10],['estimate',10],['deposit','Rower',20],['Expense','Obiad',day,null,null,null,40],['Goal','Oszczędzać',T,null,null,null,100],['done','Pranie'],['move','Pranie',shift(T,3)],['edit','Pranie',{priority:'High'}],['remember','Je obiad o piątej'],['replace','Lubię jazz','Lubię obiad'],['forget','Lubię jazz'],['group','Kuchnia'],['rename','Work','Kuchnia'],['setting','travel',30],['setting','patterns',true],['section','Finance','hide'],['project','Kuchnia',T,'Goal'],['Task','Kupić samochód',T]])
  for(const answer of [['',list,meal,extra,['open','Calendar']],['',meal,extra,['open','Calendar']]]){
   const r=await ask(prompt,[answer],{plan:p()}),proof=verify(p(),{items:[r.change?.items?.find(i=>i.title==='Obiad')].filter(Boolean)},{...r.saved,items:r.saved.items})
   assert.deepEqual(r.change?.items?.map(i=>[i.title,i.time]),[['Obiad','17:00']],JSON.stringify(answer))
   assert.deepEqual(Object.keys(r.change).filter(k=>k!=='items'),[],JSON.stringify(answer))
   assert.ok(proof)
  }
 const money=await ask('Ustaw budżet na 1200 i otwórz finanse.',[['',wants(['Ustaw budżet na 1200','budget'],['otwórz finanse','open']),['budget',1200],['reserve',850],['open','Finance']]])
 assert.deepEqual(money.change.budget,{income:120000})
 // One wish may need several entries.
 const plan=await ask('Zaplanuj mi jutro spokojny dzień i otwórz kalendarz',[['',wants(['Zaplanuj mi jutro spokojny dzień','Task','many'],['otwórz kalendarz','open']),['Task','Spacer',T,'09:00',40],['Task','Czytanie',T,'11:00',60],['Event','Kawa z książką',T,'15:00',45],['open','Calendar']]])
 assert.equal(plan.change.items.length,3)
 assert.equal(plan.sent.length,1)
})
test('3. a retry repairs one fault and weakens nothing',async()=>{
 const prompt='Dodaj cel nauka Pythona i otwórz cele.',list=wants(['Dodaj cel nauka Pythona','Goal'],['otwórz cele','open']),wrong=['Task','Nauka Pythona',T],view=['open','Goals']
 const dropped=await ask(prompt,[['',list,wrong,view],['',wrong,view]])
 assert.equal(dropped.change,undefined)
 const p={...empty(),items:[item('Task','Paczka',{time:'15:00'})]},edit=['edit','Paczka',{time:'17:00'}]
 assert.equal((await ask('Przypomnij o paczce jutro o 17:00',[['',wants(['Przypomnij o paczce jutro o 17:00','remind']),edit],['',edit]],{plan:p})).change,undefined)
 // The second answer reads the same words differently. The person decides.
 const other=await ask(prompt,[['',list,wrong,view],['',wants(['Dodaj cel nauka Pythona','Task'],['otwórz cele','open']),wrong,view]])
 assert.equal(other.change,undefined)
 assert.match(other.text,/cel.*zadanie.*\?/)
 // A part that was right keeps its values, the faulty part is repaired.
 const both='Obiad jutro i cel nauka Pythona',pair=wants(['Obiad jutro','Task'],['cel nauka Pythona','Goal'])
 const fixed=await ask(both,[['',pair,['Task','Obiad',T,'13:00',30],wrong],['',pair,['Task','Obiad',shift(T,2),'19:00',90],['Goal','Nauka Pythona',T]]])
 assert.deepEqual(fixed.change.items.map(i=>[i.kind,i.title,i.date,i.time]),[['Task','Obiad',T,'13:00'],['Goal','Nauka Pythona',T,'']])
 // After an explanation of the person the new reading is accepted at once.
 const later=await ask('Zadanie, nie cel: nauka Pythona jutro',[['',wrong]])
 assert.equal(later.change.items[0].kind,'Task')
 assert.equal(later.sent.length,1)
})
test('a single removal needs a trace of its target or a named wish',async()=>{
 const p={...three(),memory:['Mam psa Bruna','Lubię jazz'],memoryDates:['','']}
 const plainly=await ask('Zapomnij o psie',[['',['forget','Mam psa Bruna']]],{plan:p})
 assert.equal(plainly.change,undefined)
 assert.equal(plainly.sent.length,2)
 // The model names the wish on the retry. Tasky then asks the person to look at the target.
 const named=await ask('Zapomnij o psie',[['',['forget','Mam psa Bruna']],['',wants(['Zapomnij o psie','forget']),['forget','Mam psa Bruna']]],{plan:p})
 assert.equal(named.change.forget,'Mam psa Bruna')
 assert.match(named.text,/Sprawdź, czy o to chodzi: „Mam psa Bruna”/)
 assert.equal((await ask('Miłego dnia!',[['',['forget','Lubię jazz']]],{plan:p})).change,undefined)
 assert.equal((await ask('Usuń zadanie z praniem',[['',['remove','Pranie']]],{plan:p})).change.remove,p.items[0].id)
})
test('4. a single silent entry says so before it is approved',async()=>{
 const r=await ask('Przypomnij mi jutro o paczce o 17:00.',[['',['Task','Paczka',T,'17:00']]])
 assert.match(r.text,/Bez przypomnienia\./)
 assert.doesNotMatch((await ask('Przypomnij mi jutro o paczce o 17:00.',[['',['remind','Paczka',T,'17:00']]])).text,/Bez przypomnienia/)
})
test('5. a question of the person proves no operation, saved data does',async()=>{
 for(const answer of [['Przypomnienie o paczce jest już ustawione.',['talk']],['Przypomnienie o paczce jest już ustawione.']]){
  const r=await ask('Czy możesz przypomnieć mi jutro o paczce?',[answer])
  assert.doesNotMatch(r.text,/jest już ustawione/)
 }
 const p={...empty(),items:[item('Event','Próba chóru',{time:'18:00'})]}
 const real=await ask('Kiedy jest próba chóru?',[['Próba chóru jest zaplanowana na jutro o 18:00.',['talk']]],{plan:p})
 assert.equal(real.sent.length,1)
 assert.match(real.text,/^Próba chóru jest zaplanowana na jutro o 18:00\./)
 // An entry exists, but the claim about it is not true. The facts stand beside it.
 const half=await ask('Czy możesz przypomnieć mi o próbie chóru?',[['Przypomnienie o próbie chóru jest już ustawione.',['talk']]],{plan:p})
 assert.match(half.text,/bez przypomnienia/)
 assert.equal((await ask('Co sądzisz o kotach?',[['Koty są świetne, tylko rządzą domem.',['talk']]])).text,'Koty są świetne, tylko rządzą domem.')
})
test('6. a view, theme or language has to be the one in the wish',async()=>{
 const prompt='Otwórz kalendarz i włącz jasny motyw.'
 for(const list of [wants(['Otwórz kalendarz','open'],['włącz jasny motyw','theme']),wants(['Otwórz kalendarz','open','Calendar'],['włącz jasny motyw','theme','light'])]){
  const r=await ask(prompt,[['',list,['open','Finance'],['theme','dark']]])
  assert.deepEqual(r.reply.views,[],JSON.stringify(list))
  const good=await ask(prompt,[['',list,['open','Calendar'],['theme','light']]])
  assert.equal(good.sent.length,1)
  assert.equal(good.reply.views.length,2)
 }
 assert.deepEqual((await ask('Ustaw niemiecki',[['',wants(['Ustaw niemiecki','language']),['language','fr']]])).reply.views,[])
 assert.equal((await ask('Ustaw niemiecki',[['',wants(['Ustaw niemiecki','language']),['language','de']]])).reply.views[0].target,'de')
})
test('7. the confirmation names every result',async()=>{
 const p={...empty(),items:[item('Task','Pranie'),item('Task','Raport'),item('Goal','Rower',{value:90000,saved:20000})],memory:['Lubię jazz'],memoryDates:[''],health:true}
 const change={budget:{income:50000,reserve:10000},budgetDate:day,groups:['Chór'],memory:'Gram na flecie',travel:25,remove:p.items[1].id,project:{kind:'Goal',title:'Remont',due:T,steps:[]},grantHealth:true,
  items:[item('Task','Obiad',{time:'17:00'}),{...p.items[0],checks:[T]},{...p.items[2],saved:25000,deposits:[{date:day,amount:5000}]},item('Medication','Sekretny lek',{time:'08:00',remind:true,private:true,duration:1})]}
 const saved=planSchema.parse(JSON.parse(JSON.stringify(observeChanges(p,approve(p,change))))),proof=verify(p,change,saved)
 assert.equal(proof.state,'verified')
 const text=describe(proof,{pl:true,delivery:'open'})
 for(const part of [/Dochód.*500/,/Rezerwa.*100/,/Chór/,/Gram na flecie/,/25 min/,/Raport: usunięte/,/Remont/,/Obiad.*17:00/,/Pranie: wykonane/,/Rower.*250/,/Prywatne przypomnienie/])assert.match(text,part)
 assert.doesNotMatch(text,/Sekretny/)
 const mixed=await ask('Ustaw dochód na 500 funtów i dodaj obiad jutro o 17:00.',[['',wants(['Ustaw dochód na 500 funtów','budget'],['dodaj obiad jutro o 17:00','Task']),['budget',500],['Task','Obiad',T,'17:00',30]]])
 assert.equal(budgetAt(mixed.saved,day).income,50000)
 assert.match(describe(verify(empty(),mixed.change,mixed.saved),{pl:true}),/Dochód.*500[\s\S]*Obiad|Obiad[\s\S]*Dochód.*500/)
})
test('both answer formats lead to the same intent',()=>{
 for(const [row,tool] of [
  [['Otwórz kalendarz','open','Calendar'],{words:'Otwórz kalendarz',op:'open',target:'Calendar'}],
  [['pilny raport','task','priority'],{words:'pilny raport',op:'Task',fields:['priority']}],
  [['spokojna sobota','Task','many'],{words:'spokojna sobota',op:'Task',many:true}],
  [['nie usuwaj raportu','not','remove'],{words:'nie usuwaj raportu',op:'remove',never:true}]
 ])assert.deepEqual(fromRow(row),fromArguments(tool))
 // Every action of the planner has a place in the contract, and none reaches further than its wish.
 const outside=['read','wants','cancel','keep']
 assert.deepEqual(tools.filter(t=>!operations[t]&&!outside.includes(t)),[])
 const wide=['shift','replan','removeDay','removeGroup'],erase=['remove','removeDay','removeGroup','forget']
 for(const [op,{can}] of Object.entries(operations)){
  assert.ok(can.includes(op)||op==='Bill'||can.length>0,op)
  if(!wide.includes(op))assert.ok(!can.some(x=>wide.includes(x)),op)
  if(!erase.includes(op))assert.ok(!can.some(x=>erase.includes(x)),op)
 }
})
test('varied cases of scope, views, retries and talk',async()=>{
 const failed=[]
 for(const c of scope.cases()){
  const s=await play(c,scope.clockAt)
  if(!c.check(s)||c.good&&s.spare)failed.push(c.id+' '+JSON.stringify(s.texts.at(-1)))
 }
 assert.deepEqual(failed,[])
})
