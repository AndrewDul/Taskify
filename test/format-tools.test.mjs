import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,empty} from '../shared/planner.ts'
import {brain} from '../server/brain.mjs'

// The experimental format against scripted answers of the second endpoint.
const now=new Date('2031-02-03T10:00'),day='2031-02-03',T='2031-02-04',config={account:'0'.repeat(32),token:'fake-only',free:true}
const item=(kind,title,rest={})=>({...blank(kind,rest.date||T),title,...rest})
let n=0
const call=(name,args,id='c'+ ++n)=>({id,type:'function',function:{name,arguments:typeof args==='string'?args:JSON.stringify(args)}})
const wish=(...intents)=>(reply,draft)=>call('note_wishes',{intents:intents.map(([words,op,rest])=>({words,op,...rest})),...reply===undefined?{}:{reply},...draft?{draft}:{}})
const answer=(calls,content=null,finish=calls.length?'tool_calls':'stop')=>({choices:[{message:{role:'assistant',content,...calls.length?{tool_calls:calls}:{}},finish_reason:finish}],usage:{prompt_tokens:10,completion_tokens:5,total_tokens:15}})
async function ask(prompt,answers,{plan=empty(),draft,status}={}){
 const network=globalThis.fetch,sent=[]
 globalThis.fetch=async(url,options)=>{
  assert.match(String(url),/\/ai\/v1\/chat\/completions$/)
  sent.push(JSON.parse(options.body))
  const value=answers[Math.min(sent.length,answers.length)-1]
  if(value instanceof Error)throw value
  if(typeof value==='number')return Response.json({},{status:value})
  return Response.json(value)
 }
 try{const r=await brain(config,plan,{prompt,pl:true,selected:day,draft},now,[],{format:'tools'});return {...r,sent,change:r.reply.change,text:r.reply.text||''}}finally{globalThis.fetch=network}
}
const meal=()=>call('create_entry',{kind:'Task',title:'Obiad',date:T,time:'17:00',minutes:30})

test('all calls at once and one call at a time lead to the same draft',async()=>{
 const wishes=wish(['Dodaj obiad jutro o 17:00','Task'],['otwórz kalendarz','open',{target:'Calendar'}]),view=()=>call('open_view',{view:'Calendar'})
 const once=await ask('Dodaj obiad jutro o 17:00 i otwórz kalendarz',[answer([wishes(''),meal(),view()])])
 assert.equal(once.sent.length,1)
 const steps=await ask('Dodaj obiad jutro o 17:00 i otwórz kalendarz',[answer([wishes('')]),answer([meal()]),answer([view()])])
 assert.equal(steps.sent.length,3,'no request after the last wish is served')
 for(const r of [once,steps]){assert.deepEqual(r.change.items.map(i=>[i.title,i.time]),[['Obiad','17:00']]);assert.equal(r.reply.views.length,1)}
 // The model sees an honest answer to each call.
 assert.match(steps.sent[1].messages.at(-1).content,/Nothing is saved/)
 assert.equal(steps.sent[1].messages.at(-1).tool_call_id,steps.sent[1].messages.at(-2).tool_calls[0].id)
 assert.equal(steps.sent[0].tools.length,15)
})
test('conversation stays natural and costs one request',async()=>{
 const talk=await ask('Miałem ciężki dzień.',[answer([wish(['Miałem ciężki dzień.','talk'])('Odpocznij chwilę. Chcesz o tym pogadać?')])])
 assert.equal(talk.text,'Odpocznij chwilę. Chcesz o tym pogadać?');assert.equal(talk.sent.length,1);assert.equal(talk.change,undefined)
 const question=await ask('Przypomnij mi jutro o paczce',[answer([wish(['Przypomnij mi jutro o paczce','ask'])('O której?')])])
 assert.equal(question.text,'O której?')
 const words=await ask('Hej!',[answer([],'Hej! Co słychać?')])
 assert.match(words.text,/^Hej! Co słychać\?/);assert.equal(words.sent.length,1)
})
test('the shared rules hold for native calls as well',async()=>{
 const p={...empty(),items:[item('Task','Pranie',{time:'09:00'}),item('Task','Raport',{time:'14:00'})]}
 const both=await ask('Usuń Pranie jutro i otwórz kalendarz',[answer([wish(['Usuń Pranie jutro','remove'],['otwórz kalendarz','open'])(''),call('remove_entry',{title:'Pranie'}),call('remove_entry',{title:'Raport'}),call('open_view',{view:'Calendar'})])],{plan:p})
 assert.equal(both.change.remove,p.items[0].id);assert.equal(both.change.removals,undefined)
 assert.equal((await ask('Usuń Pranie',[answer([wish(['Usuń Pranie','remove'])(''),call('remove_day',{date:T})])],{plan:p})).change,undefined)
 const money=await ask('Ustaw dochód na 500',[answer([wish(['Ustaw dochód na 500','budget'])(''),call('change_money',{field:'income',amount_gbp:500}),call('change_money',{field:'reserve',amount_gbp:500})])])
 assert.deepEqual(money.change.budget,{income:50000})
 const goal=await ask('Dodaj cel nauka Pythona',[answer([wish(['Dodaj cel nauka Pythona','Goal'])(''),call('create_entry',{kind:'Task',title:'Nauka Pythona',date:T})])])
 assert.equal(goal.change,undefined)
 assert.doesNotMatch((await ask('Dodaj koncert',[answer([wish(['Dodaj koncert','talk'])('Koncert dodany.')])])).text,/dodany/)
})
test('a change without a named wish is asked about once more',async()=>{
 const bare=await ask('Przypomnij mi jutro o 17:00 o paczce',[answer([call('create_entry',{kind:'Task',title:'Paczka',date:T,time:'17:00'})]),answer([])
  ,answer([wish(['Przypomnij mi jutro o 17:00 o paczce','remind'])(''),call('create_entry',{kind:'Reminder',title:'Paczka',date:T,time:'17:00'})])])
 assert.deepEqual(bare.change.items.map(i=>[i.title,i.remind]),[['Paczka',true]])
})
test('faulty calls are corrected or refused, never guessed',async()=>{
 const w=()=>wish(['Dodaj obiad jutro o 17:00','Task'])('')
 for(const bad of [call('create_entry',{kind:'Task',title:'Obiad',date:T,time:'5pm'}),call('create_entry','{"kind":"Task","title":"Obi'),call('create_entry',{title:'Obiad',date:T}),call('create_entry',{kind:'Task',title:'Obiad',date:T,time:'17:00',everything:true}),call('add_task',{title:'Obiad'}),call('analysis',{})]){
  const fixed=await ask('Dodaj obiad jutro o 17:00',[answer([w(),bad]),answer([meal()])])
  assert.equal(fixed.change?.items[0].time,'17:00',bad.function.name+' '+bad.function.arguments)
  assert.match(fixed.sent[1].messages.at(-1).content,/Not accepted/)
  const stuck=await ask('Dodaj obiad jutro o 17:00',[answer([w(),bad]),answer([bad])])
  assert.equal(stuck.change,undefined);assert.ok(stuck.sent.length<=8,String(stuck.sent.length))
  assert.doesNotMatch(stuck.text,/create_entry|Invalid|arguments|add_task/)
 }
})
test('repeated and cut answers do not add anything',async()=>{
 const w=wish(['Kawa 4 i kawa 4','Expense',{many:true}])(''),coffee=id=>call('create_entry',{kind:'Expense',title:'Kawa',date:day,amount_gbp:4},id)
 const twice=await ask('Kawa 4',[answer([wish(['Kawa 4','Expense',{many:true}])(''),coffee('a')]),answer([coffee('b')]),answer([coffee('a')])])
 assert.equal(twice.change.items.length,1,'the same call in a later answer is a repetition')
 assert.ok(w)
 const p={...empty(),items:[item('Task','Pranie'),item('Task','Raport')]}
 const cut=await ask('Usuń Pranie i Raport',[answer([wish(['Usuń Pranie i Raport','remove'])(''),call('remove_entry',{title:'Pranie'})],null,'length')],{plan:p})
 assert.equal(cut.change,undefined);assert.equal(cut.reply.invalid,true);assert.equal(cut.sent.length,2)
})
test('text that looks like a call runs only with a declared wish and valid arguments',async()=>{
 const text=JSON.stringify({name:'create_entry',arguments:{kind:'Task',title:'Obiad',date:T,time:'17:00'}})
 const alone=await ask('Dodaj obiad jutro o 17:00',[answer([],text)])
 assert.equal(alone.change,undefined);assert.doesNotMatch(alone.text,/create_entry|\{/)
 const declared=await ask('Dodaj obiad jutro o 17:00',[answer([wish(['Dodaj obiad jutro o 17:00','Task'])('')]),answer([],text)])
 assert.equal(declared.change.items[0].title,'Obiad')
 for(const other of [JSON.stringify({name:'remove_day',arguments:{date:T}}),JSON.stringify({name:'create_entry',arguments:{kind:'Task'}}),'Zrobię to: '+text,'<|channel|>commentary to=functions.create_entry '+text])
  assert.equal((await ask('Dodaj obiad jutro o 17:00',[answer([wish(['Dodaj obiad jutro o 17:00','Task'])('')]),answer([],other)])).change,undefined,other)
})
test('saved data is read once and the answer uses it',async()=>{
 const p={...empty(),items:[item('Goal','Rower',{value:80000,saved:10000})]}
 const r=await ask('Ile brakuje do roweru?',[answer([call('read_data',{topic:'goals',words:'Rower'})]),answer([wish(['Ile brakuje do roweru?','talk'])('Brakuje £700.')])],{plan:p})
 assert.equal(r.text,'Brakuje £700.');assert.equal(JSON.parse(r.sent[1].messages[1].content).data.goals[0].leftGBP,700)
})
test('an error of the provider changes nothing and is passed on',async()=>{
 await assert.rejects(ask('Dodaj obiad',[429]),/HTTP 429/)
 await assert.rejects(ask('Dodaj obiad jutro o 17:00',[answer([wish(['Dodaj obiad jutro o 17:00','Task'],['i kolację','Task'])(''),meal()]),500]),/HTTP 500/)
 await assert.rejects(ask('Dodaj obiad',[Error('offline')]),/offline/)
 await assert.rejects(ask('Dodaj obiad',[{choices:[]}]),/Incomplete/)
})
