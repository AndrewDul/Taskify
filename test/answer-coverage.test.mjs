import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,dateKey,empty,shift} from '../shared/planner.ts'
import {brain} from '../server/brain.mjs'

const now=new Date('2031-02-03T14:20'),day=dateKey(now),next=shift(day,1),config={account:'0'.repeat(32),token:'fake-only',free:true}
async function ask(prompt,answers,{plan=empty(),pl=true,history=[],draft}={}){
 const network=globalThis.fetch,sent=[]
 globalThis.fetch=async(url,options)=>{
  assert.match(String(url),/^https:\/\/api\.cloudflare\.com\//)
  sent.push(JSON.parse(options.body))
  const value=answers[Math.min(sent.length,answers.length)-1]
  return Response.json({output_text:typeof value==='string'?value:JSON.stringify(value),usage:{total_tokens:2,input_tokens:1}})
 }
 try{return {...await brain(config,plan,{prompt,pl,history,draft,selected:day},now),sent}}finally{globalThis.fetch=network}
}
const errands='Pranie zrobione. Umów fryzjera, zadzwoń jutro o 12 do Oli, kup klej i opowiedz mi dowcip.'
const plan=()=>({...empty(),items:[{...blank('Task',day),title:'Pranie'}]})
const wants=['wants',['Pranie zrobione','done'],['Umów fryzjera','ask'],['zadzwoń jutro o 12 do Oli','Task'],['kup klej','Shopping'],['opowiedz mi dowcip','talk']]
const actions=[['done','Pranie'],['Task','Telefon do Oli',next,'12:00',10],['Shopping','Klej',day]]

test('five requests with an action, a question or an answer each are complete',async()=>{
 const {reply,sent}=await ask(errands,[['Na kiedy fryzjer? A dowcip: wchodzi kot do baru.',wants,...actions]],{plan:plan()})
 assert.equal(sent.length,1)
 assert.equal(reply.change.items.length,3)
 assert.deepEqual(reply.missed||[],[])
 assert.doesNotMatch(JSON.stringify(reply),/"wants"/)
})
test('a forgotten request without a date, hour or amount gets one more try and is then named',async()=>{
 const {reply,sent}=await ask(errands,[['Na kiedy fryzjer? Dowcip: wchodzi kot do baru.',wants,...actions.slice(0,2)]],{plan:plan()})
 assert.equal(sent.length,2)
 assert.match(sent[1].instructions,/kup klej/)
 assert.equal(reply.change.items.length,2,'the clear part stays available')
 assert.deepEqual(reply.missed,['kup klej'])
 assert.match(reply.text,/„kup klej”/)
 const fixed=await ask(errands,[['Na kiedy fryzjer?',wants,...actions.slice(0,2)],['Na kiedy fryzjer?',wants,...actions]],{plan:plan()})
 assert.deepEqual(fixed.reply.missed||[],[])
 assert.equal(fixed.reply.change.items.length,3)
})
test('a question or a refusal must really be there',async()=>{
 const one=['wants',['Umów fryzjera','ask'],['zamów pizzę','no']]
 assert.deepEqual((await ask('Umów fryzjera i zamów pizzę.',[['Pizzy nie zamówię, nie mam takiej możliwości. Kiedy fryzjer?',one]])).reply.missed||[],[])
 assert.deepEqual((await ask('Umów fryzjera i zamów pizzę.',[['Pizzy nie zamówię, nie mam takiej możliwości.',one]])).reply.missed,['Umów fryzjera'])
})
test('an unusual tool name is neither trusted nor a reason to stop',async()=>{
 const p=['Kup klej i pokaż kalendarz',['',['wants',['Kup klej','shopping'],['pokaż kalendarz','Calendar']],['Shopping','Klej',day],['open','Calendar']]]
 const both=await ask(p[0],[p[1]])
 assert.equal(both.sent.length,1)
 assert.equal(both.reply.change.items.length,1)
 const one=await ask(p[0],[[...p[1].slice(0,2),p[1][3]]])
 assert.deepEqual(one.reply.missed,['Kup klej','pokaż kalendarz'])
})
test('two equal requests need two actions, one edit may serve two',async()=>{
 const p={...empty(),items:[{...blank('Event',next),title:'Próba',time:'10:00'}]}
 const two=await ask('Kup chleb i kup masło',[['',['wants',['Kup chleb','Shopping'],['kup masło','Shopping']],['Shopping','Chleb',day]]])
 assert.equal(two.reply.missed.length,1)
 const edit=await ask('Przesuń próbę na 12 i niech trwa godzinę',[['',['wants',['Przesuń próbę na 12','edit'],['niech trwa godzinę','edit']],['edit','Próba',{time:'12:00',minutes:60}]]],{plan:p})
 assert.deepEqual(edit.reply.missed||[],[])
})
test('a request that the person never made is ignored',async()=>{
 const {reply,sent}=await ask('Kup chleb',[['',['wants',['Kup chleb','Shopping'],['zarezerwuj hotel w górach','Event']],['Shopping','Chleb',day]]])
 assert.equal(sent.length,1)
 assert.deepEqual(reply.missed||[],[])
})
test('a value that disappeared from the draft is noticed without any list',async()=>{
 const goal=['Oto cel.',['Goal','Aparat',null,null,null,null,900]],full=['Oto cel.',['Goal','Aparat','2031-08-20',null,null,null,900]]
 const fixed=await ask('Chcę odłożyć 900 funtów na aparat do 2031-08-20',[goal,full])
 assert.equal(fixed.sent.length,2)
 assert.match(fixed.sent[1].instructions,/2031-08-20/)
 assert.equal(fixed.reply.change.items[0].date,'2031-08-20')
 const still=await ask('Chcę odłożyć 900 funtów na aparat do 2031-08-20',[goal])
 assert.match(still.reply.text,/2031-08-20/)
 // Derived values are not a loss: an end hour, minutes from hours, a day of the month, a 12-hour clock.
 for(const [text,action] of [['Jutro od 9 do 17 praca',['Event','Praca',next,'09:00',480]],['Jutro 2 godziny gry od 18',['Task','Gra',next,'18:00',120]],['Spanie 4 lutego o 11:30 wieczorem',['Task','Sen','2031-02-04','23:30']],['Za 3 dni basen',['Task','Basen',shift(day,3)]],['Dodaj 2 zadania: farba i pędzel',['Task','Farba'],['Task','Pędzel']],['Jutro o 7 rano 5 km biegu',['Task','Bieg 5 km',next,'07:00']]]){
  const r=await ask(text,[['Oto szkic.',...Array.isArray(action[0])?action:[action],...[]].filter(Boolean)])
  assert.equal(r.sent.length,1,text)
 }
})
test('a report about a change that was never prepared is not taken at face value',async()=>{
 const claim=['Joga czeka jutro o 18:00 przez godzinę.']
 const fixed=await ask('Jutro o 18 joga, godzinę',[claim,['Oto szkic.',['Task','Joga',next,'18:00',60]]])
 assert.equal(fixed.sent.length,2)
 assert.equal(fixed.reply.change.items.length,1)
 const twice=await ask('Jutro o 18 joga, godzinę',[claim])
 assert.equal(twice.reply.change,undefined)
 assert.match(twice.reply.text,/Nie przygotowałem jeszcze szkicu/)
 // Questions, and answers to a question, are ordinary conversation.
 assert.equal((await ask('Jutro o 18 joga',[['Czy joga o 18:00 ma trwać godzinę?']])).sent.length,1)
 assert.equal((await ask('Czy o 18 jest już ciemno?',[['Zimą o 18 jest już ciemno.']])).sent.length,1)
})
test('a reminder is its own action and rings',async()=>{
 const {reply}=await ask('Przypomnij mi jutro o 17 o paczce',[['Oto przypomnienie.',['remind','Paczka',next,'17:00']]])
 assert.deepEqual(reply.change.items.map(i=>[i.kind,i.title,i.date,i.time,i.remind]),[['Task','Paczka',next,'17:00',true]])
 // An existing entry gets the alert instead of a copy.
 const p={...empty(),items:[{...blank('Event',next),title:'Dentysta',time:'15:00'}]}
 const old=(await ask('Przypomnij o dentyście',[['',['remind','Dentysta']]],{plan:p})).reply
 assert.deepEqual(old.change.items.map(i=>[i.id,i.time,i.remind]),[[p.items[0].id,'15:00',true]])
 const without=await ask('Przypomnij mi o paczce',[['',['remind','Paczka',next]],['O której?']])
 assert.equal(without.reply.text,'O której?')
 assert.equal(without.reply.change,undefined)
})
test('a slip in the current date is shown, a different day is asked about',async()=>{
 const p={...empty(),items:[{...blank('Task',next),title:'Raport',time:'10:00'}]}
 const slip=(await ask('Raport ma trwać godzinę',[['',['edit','Raport',{minutes:60},day]]],{plan:p})).reply
 assert.equal(slip.change.items[0].duration,60)
 assert.match(slip.text,new RegExp('Raport.*'+next))
 // The person named a day on which there is no such entry.
 const named=await ask('Dzisiejszy raport ma trwać godzinę',[['',['edit','Raport',{minutes:60},day]]],{plan:p})
 assert.equal(named.reply.change,undefined)
 const removed=await ask('Usuń raport',[['',['remove','Raport',day]]],{plan:p})
 assert.equal(removed.reply.change,undefined)
 assert.match(removed.reply.text,new RegExp(next))
})
test('an unfinished or unreadable answer costs one retry and changes nothing',async()=>{
 const {reply,sent}=await ask('Usuń pranie i dodaj kino jutro o 19',['["",["remove","Pranie"],["Event","Kino"'],{plan:plan()})
 assert.equal(sent.length,2)
 assert.equal(reply.invalid,true)
 assert.equal(reply.change,undefined)
})
test('no instruction contains a pattern that reads like a finished answer',async()=>{
 const {sent}=await ask('Cześć',['[]'])
 for(const {instructions} of sent)assert.doesNotMatch(instructions,/\["reply"|\["question"\]|"reply",\.\.\./)
})
