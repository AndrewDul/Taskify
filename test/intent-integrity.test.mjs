import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,empty,setBudget,shift} from '../shared/planner.ts'
import {approve} from '../shared/tasky.ts'
import {observeChanges} from '../shared/memory.ts'
import {verify} from '../shared/outcome.ts'
import {brain} from '../server/brain.mjs'

// Five reported gaps between a wish, its draft, the saved plan and the reply.
const now=new Date('2031-02-03T10:00'),day='2031-02-03',T='2031-02-04',config={account:'0'.repeat(32),token:'fake-only',free:true}
export async function ask(prompt,answers,{plan=empty(),pl=true,draft}={}){
 const network=globalThis.fetch,sent=[]
 globalThis.fetch=async(url,options)=>{
  assert.match(String(url),/^https:\/\/api\.cloudflare\.com\//)
  sent.push(JSON.parse(options.body))
  return Response.json({output_text:JSON.stringify(answers[Math.min(sent.length,answers.length)-1]),usage:{total_tokens:2,input_tokens:1}})
 }
 try{return {...await brain(config,plan,{prompt,pl,draft,selected:day},now),sent}}finally{globalThis.fetch=network}
}
const item=(kind,title,rest={})=>({...blank(kind,rest.date||T),title,...rest}),seeded=(...items)=>({...empty(),items})
const kinds=r=>(r.reply.change?.items||[]).map(i=>i.kind+' '+i.title)

test('1. a reported operation without any action is never shown as done',async()=>{
 for(const [prompt,claim,pl] of [['Przypomnij mi jutro o paczce','Przypomnienie o paczce jest już ustawione.',true],['Add a concert tomorrow','Concert added.',false],['Zapisz nowy cel na naukę Pythona','Cel został zapisany.',true]]){
  for(const answer of [[claim],[claim,['talk']],[claim+(pl?' Coś jeszcze?':' Anything else?')]]){
   const {reply}=await ask(prompt,[answer],{pl})
   assert.equal(reply.change,undefined)
   assert.match(reply.text,/Niczego nie zmieniłem|Nothing was changed|Nie przygotowałem jeszcze szkicu|not drafted this change/,JSON.stringify(answer)+' '+reply.text)
   assert.ok(!reply.text.includes(claim),reply.text)
  }
 }
})
test('2. another kind of entry does not fulfil a wish',async()=>{
 const wish=['wants',['Dodaj cel nauka Pythona','Goal'],['otwórz cele','open']],wrong=['',wish,['Task','Nauka Pythona',T],['open','Goals']],right=['',wish,['Goal','Nauka Pythona',T],['open','Goals']]
 const fixed=await ask('Dodaj cel nauka Pythona i otwórz cele.',[wrong,right])
 assert.equal(fixed.sent.length,2)
 assert.deepEqual(kinds(fixed),['Goal Nauka Pythona'])
 const stuck=await ask('Dodaj cel nauka Pythona i otwórz cele.',[wrong])
 assert.equal(stuck.reply.change,undefined,'the wrong entry is not offered')
 assert.deepEqual(stuck.reply.missed,['Dodaj cel nauka Pythona'])
 assert.equal(stuck.reply.views[0].target,'Goals','the correct part stays')
})
test('3. a reminder is fulfilled only by an active alert',async()=>{
 const p=seeded(item('Task','Paczka',{time:'15:00'})),wish=['wants',['Przypomnij o paczce jutro o 17:00','remind']]
 const silent=await ask('Przypomnij o paczce jutro o 17:00.',[['',wish,['edit','Paczka',{time:'17:00'}]]],{plan:p})
 assert.equal(silent.sent.length,2)
 assert.equal(silent.reply.change,undefined)
 assert.equal(silent.reply.missed.length,1)
 for(const action of [['edit','Paczka',{time:'17:00',alert:true}],['remind','Paczka',T,'17:00']]){
  const r=await ask('Przypomnij o paczce jutro o 17:00.',[['',wish,action]],{plan:p})
  assert.equal(r.sent.length,1,JSON.stringify(action))
  assert.ok(r.reply.change.items.some(i=>i.remind&&i.time==='17:00'))
 }
})
test('4. the words of the model prove nothing about the draft',async()=>{
 const wish=['wants',['Zaplanuj mi obiad jutro o 17:00','Task'],['otwórz kalendarz','open']]
 const wrong=['Obiad o 17:00.',wish,['Task','Obiad',T,'15:00',30],['open','Calendar']]
 const r=await ask('Zaplanuj mi obiad jutro o 17:00 i otwórz kalendarz.',[wrong,['',wish,['Task','Obiad',T,'17:00',30],['open','Calendar']]])
 assert.equal(r.sent.length,2)
 assert.equal(r.reply.change.items[0].time,'17:00')
 const stuck=await ask('Zaplanuj mi obiad jutro o 17:00 i otwórz kalendarz.',[wrong])
 assert.equal(stuck.reply.change,undefined)
 assert.doesNotMatch(stuck.reply.text,/Obiad o 17:00/)
 // Two meetings with exchanged hours use the right set of numbers.
 const two=['wants',['spotkanie z Anną o 10','Event'],['spotkanie z Olą o 12','Event']],swap=['',two,['Event','Spotkanie z Anną',T,'12:00',30],['Event','Spotkanie z Olą',T,'10:00',30]]
 assert.equal((await ask('Jutro spotkanie z Anną o 10 i spotkanie z Olą o 12',[swap])).reply.change,undefined)
 assert.equal((await ask('Jutro spotkanie z Anną o 10, spotkanie z Olą o 12',[[swap[0],...swap.slice(2)]])).sent.length,2,'also without a list')
})
test('4b. a question may explain an open value, a statement and a wrong entry may not',async()=>{
 const prompt='Jutro praca od 9 do 17, basen, a spać idę o 11:30',work=['Event','Praca',T,'09:00',480],swim=['Task','Basen',T,'after',60]
 assert.equal((await ask(prompt,[['Czy sen ma być o 23:30?',work,swim]])).sent.length,1)
 assert.equal((await ask(prompt,[['Sen jest o 23:30.',work,swim]])).sent.length,2)
 const lunch=await ask('Obiad jutro o 17:00',[['Obiad o 17:00, pasuje?',['Task','Obiad',T,'15:00',30]]])
 assert.equal(lunch.reply.change,undefined)
 const unknown=await ask('Przesuń spotkanie Zorza na 15:00',[['Nie widzę takiego spotkania. O które chodzi?']])
 assert.equal(unknown.sent.length,1)
 assert.match(unknown.reply.text,/O które chodzi\?\nW planie nic się nie zmieniło\.$/)
})
test('5. nothing outside the approved draft may differ',()=>{
 const p=empty(),change={items:[item('Task','Obiad')]},ok=approve(p,change)
 assert.equal(verify(p,change,ok).state,'verified')
 for(const [name,after] of Object.entries({group:{...ok,groups:[...ok.groups,'Obca']},income:{...ok,income:99900},reserve:{...ok,reserve:56789},travel:{...ok,travel:65}})){
  const r=verify(p,change,after)
  assert.notEqual(r.state,'verified',name)
  assert.ok(r.unexpected.length>0,name)
 }
})
test('5b. a change of any single field of a plan is noticed',()=>{
 const id=item('Task','x').id,kept=item('Task','Zostaje',{date:day,time:'09:00'}),p={...setBudget(seeded(kept,item('Goal','Rower',{value:5000,saved:1000})),day,{income:1000}),memory:['Lubię jazz'],memoryDates:['2031-01-01'],learnPatterns:true,planChoices:[],past:[],openTopics:['Wakacje'],checkins:[],projects:[{kind:'Goal',title:'Remont',due:T,steps:[kept.id]}]}
 const change={items:[item('Task','Obiad')]},ok=observeChanges(p,approve(p,change),now)
 assert.equal(verify(p,change,ok).state,'verified',JSON.stringify(verify(p,change,ok).unexpected))
 const other={checkins:[{id,day,time:'10:00',scores:{mood:5}}],skipCheck:day,muteCheck:true,outreach:{id,adaptive:true,responses:[]},suggestions:'off',snoozeUntil:T,
  budgets:{...ok.budgets,'2031-03-01':{income:1,costs:0,reserve:0,estimate:0}},layout:{sections:['Today'],spaces:[]},lastTasks:[kept.id],projects:[{...ok.projects[0],due:'2031-03-01'}],
  groups:ok.groups.slice(1),income:5,costs:5,estimate:5,reserve:5,focus:{[day]:25},health:true,travel:5,rest:5,past:[{note:'Dawniej',from:'',until:day}],memoryDates:['2030-01-01'],memory:['Lubię rock'],openTopics:[],planChoices:[{day,kind:'Task',period:'morning',accepted:false}],learnPatterns:false}
 for(const [key,value] of Object.entries(other)){
  const after={...ok,[key]:value,...key==='learnPatterns'?{planChoices:undefined}:{}}
  assert.notEqual(verify(p,change,after).state,'verified',key)
 }
 for(const [key,value] of Object.entries({title:'Inny',date:T,time:'10:00',duration:31,group:'Work',priority:'High',repeat:'Daily',end:T,checks:[day],remind:true,ring:true,private:true,value:5,saved:5,notes:'x',after:ok.items[1].id,pattern:{moved:3},journey:{out:[20],back:[]},skipped:[day]})){
  const after={...ok,items:ok.items.map(i=>i.id===kept.id?{...i,[key]:value}:i)}
  assert.notEqual(verify(p,change,after).state,'verified','kept entry '+key)
 }
})
test('3b. the alert is checked for every kind of entry',async()=>{
 const p=seeded(item('Habit','Joga',{date:day,time:'07:00',repeat:'Daily'}),item('Study','Fizyka',{time:'16:00'}),item('Event','Apel',{time:'09:00'}),item('Expense','Prąd',{date:T,value:5000,bill:true,repeat:'Monthly',time:'09:00'}),item('Goal','Rower',{value:9000,saved:0,time:'09:00'}),item('Task','Budzący',{time:'06:00',remind:true}))
 const silent={'Przypomnij o jodze':['edit','Joga',{time:'08:00'}],'Przypomnij o fizyce':['move','Fizyka',null,'17:00'],'Przypomnij o apelu':['edit','Apel',{minutes:50}],'Przypomnij o rachunku Prąd':['edit','Prąd',{time:'10:00'}],'Przypomnij o celu Rower':['edit','Rower',{priority:'High'}],'Przypominaj co tydzień o basenie w piątek o 8':['Event','Basen','2031-02-07','08:00',60,null,null,'Weekly']}
 for(const [wish,action] of Object.entries(silent)){
  const r=await ask(wish,[['',['wants',[wish,'remind']],action]],{plan:p})
  assert.equal(r.reply.change,undefined,wish)
  assert.equal(r.reply.missed.length,1,wish)
 }
 const ringing=[['Przypomnij o jodze',['edit','Joga',{alert:true}]],['Przypomnij o fizyce',['remind','Fizyka']],['Przypomnij o rachunku Prąd',['edit','Prąd',{alert:true}]],['Przypomnij o celu Rower',['edit','Rower',{alert:true}]],['Obudź mnie jutro o 6',['Alarm','Pobudka',T,'06:00']],['Przypomnij o tabletkach jutro o 8',['Medication',null,T,'08:00']],['Przypominaj co tydzień o basenie w piątek o 8',['Event','Basen','2031-02-07','08:00',60,null,null,'Weekly',null,true]],['Przypomnij o wpisie Budzący o 7',['move','Budzący',null,'07:00']]]
 for(const [wish,action] of ringing){
  const r=await ask(wish,[['',['wants',[wish,'remind']],action]],{plan:p})
  assert.equal(r.sent.length,1,wish+' '+r.reply.text)
  assert.ok(r.reply.change.items.every(i=>i.remind&&i.time),wish)
 }
})
