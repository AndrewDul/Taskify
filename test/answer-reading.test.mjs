import test from 'node:test'
import assert from 'node:assert/strict'
import {readAnswer} from '../server/answer.mjs'
import {tools} from '../server/turn.mjs'
import {instructions} from '../server/brain.mjs'

// Invented answers, none taken from the recorded run.
const read=(text,options)=>readAnswer(text,options)
const refuses=(text,reason,options)=>assert.throws(()=>read(text,options),e=>e.reason===reason,text.slice(0,80)+' should be '+reason)

test('the agreed form stays as it is',()=>{
 assert.deepEqual(read('["Hello there."]'),['Hello there.'])
 assert.deepEqual(read('["",["theme","dark"],["timer","start",25]]'),['',['theme','dark'],['timer','start',25]])
 assert.deepEqual(read('```json\n["Ok",["menu","close"]]\n```'),['Ok',['menu','close']])
 assert.deepEqual(read('["Kupić [bio] mleko?",["Shopping","Mleko [bio]","2031-02-04"]]'),['Kupić [bio] mleko?',['Shopping','Mleko [bio]','2031-02-04']])
})
test('every tool of the instructions can be read',()=>{
 const named=[...new Set([...instructions.matchAll(/\["([a-z][A-Za-z]*)"/g)].map(m=>m[1]))]
 assert.ok(named.length>45)
 assert.deepEqual(named.filter(n=>!tools.includes(n)&&!['words','not','talk','ask','no'].includes(n)),[])
 for(const name of ['screen','cancel','keep','undo'])for(const text of ['OK','Dobrze.',''])assert.deepEqual(read(JSON.stringify([text,[name]])),[text,[name]])
})
test('a plain conversational answer needs no list',()=>{
 for(const text of ['Dobry wieczór! Jak minął dzień?','That sounds exhausting. Do you want to talk about it?','Weź to na spokojnie: najpierw herbata, potem reszta.\n\nCo Cię najbardziej męczy?','He said "later", so I would wait a day.','Wolisz "Dune", "Solaris" czy coś lżejszego?','"Dune", "Solaris" i "Lód" to dobry początek.','Źródła [1] i [2] mówią co innego.','Lista: mleko, chleb, masło.','Try 4-7-8 breathing (in 4, hold 7, out 8).'])
  assert.deepEqual(read(text),[text])
})
test('one action alone, several actions in a row and a lost outer bracket',()=>{
 assert.deepEqual(read('["open","Shopping"]'),['',['open','Shopping']])
 assert.deepEqual(read('["Habit","Stretch","2031-02-04","07:10",10]\n["language","fr"]'),['',['Habit','Stretch','2031-02-04','07:10',10],['language','fr']])
 assert.deepEqual(read('["Plan gotowy.",["done","Kwiaty"]],["remember","Lubię ciszę"]'),['Plan gotowy.',['done','Kwiaty'],['remember','Lubię ciszę']])
 assert.deepEqual(read('["reserve",150],["costs",700]]'),['',['reserve',150],['costs',700]])
 assert.deepEqual(read('[["remove","Zebranie"]]'),['',['remove','Zebranie']])
})
test('an action written flat or as text is still one action',()=>{
 assert.deepEqual(read('["","menu","open"]'),['',['menu','open']])
 assert.deepEqual(read('["Włączam.","timer","start",15]'),['Włączam.',['timer','start',15]])
 assert.deepEqual(read('["","[\\"search\\",\\"umowa\\"]"]'),['',['search','umowa']])
 assert.deepEqual(read('["",["","Event","Chór","2031-02-05","18:00"]]'),['',['Event','Chór','2031-02-05','18:00']])
 assert.deepEqual(read('["",["shift","2031-02-04",30,{"except":["Dentysta"]}]]'),['',['shift','2031-02-04',30,{except:['Dentysta']}]])
})
test('internal markers and reasoning never reach the person',()=>{
 assert.deepEqual(read('<|channel|>analysis<|message|>User wants the list, use open.<|end|><|start|>assistant<|channel|>final<|message|>["",["open","Tasks"]]<|return|>'),['',['open','Tasks']])
 assert.deepEqual(read('<|start|>assistant<|channel|>final<|message|>Miłego wieczoru!<|return|>'),['Miłego wieczoru!'])
 assert.deepEqual(read('The user asks about goals. Need the tool.<|start|>assistant<|channel|>commentary":["read","goals"]<|call|>'),['',['read','goals']])
 assert.deepEqual(read('We should open it. ["open","Goals"]'),['',['open','Goals']])
 refuses('<|channel|>analysis<|message|>I will think about this first.<|end|>','empty')
 refuses('We need to call the tool to read notes.','leak')
 refuses('The user wants a new hour, so I must return move.','leak')
 for(const text of ['["Użyj removeGroup, aby usunąć grupę."]','["Use [\\"open\\",\\"Goals\\"] for that."]','["<|final|> Cześć"]','["Podaj datę jako YYYY-MM-DD."]','["#3 zmienione, alertBool ustawiony."]'])refuses(text,'leak')
})
test('a copied pattern is not a message',()=>{
 assert.deepEqual(read('["reply","Jasne, bez notowania."]'),['Jasne, bez notowania.'])
 assert.deepEqual(read('["question","O której zaczynasz?"]'),['O której zaczynasz?'])
 assert.deepEqual(read('["reply",[["theme","dark"],["open","Chat"]]]'),['',['theme','dark'],['open','Chat']])
 assert.deepEqual(read('["reply","Ok.",""]'),['Ok.'])
 assert.deepEqual(read('"Dobranoc!"'),['Dobranoc!'])
 assert.deepEqual(read('["Czytałeś \\"Dune\\", \\"Solaris\\"?"]'),['Czytałeś "Dune", "Solaris"?'])
 for(const text of ['["question"]','["reply"]','question','["reply",""]','[]','[""]','   ','["",""]'])refuses(text,'empty')
 // The same words inside a sentence are ordinary language.
 assert.deepEqual(read('["Your reply can wait until Monday."]'),['Your reply can wait until Monday.'])
})
test('a cut or damaged answer never gives a part of its actions',()=>{
 refuses('["",["done","Pranie"],["Event","Kino","2031-02-0','cut')
 refuses('["Zaraz.",["remove","Raport"]','cut')
 refuses('["Plan na jutro",["Task","Zakupy","2031-02-04","10:00"','cut')
 refuses('["",["remove","A"],["remove","B"],["remo','cut')
 refuses("['open','Goals']",'format')
 refuses('["",["remove","A",]]','format')
 refuses('{"action":"remove","title":"A"}','format')
 refuses('["",{"tool":"remove","title":"A"}]','format')
 refuses('["",["open","Goals"]] {"tool":"remove"}','format')
 refuses('["",["destroy","A"]]','format')
 refuses('["",["open","Goals"],["erase","A"]]','format')
})
test('a numbered row is accepted only when it cannot mean a draft entry',()=>{
 assert.deepEqual(read('["",["#1","Task","Pranie","2031-02-04","09:00"]]'),['',['Task','Pranie','2031-02-04','09:00']])
 refuses('["",["#1","Task","Pranie","2031-02-04","09:00"]]','format',{draft:true})
 // The usual correction of a draft entry is not affected.
 assert.deepEqual(read('["",["move","#1",null,"10:00"]]',{draft:true}),['',['move','#1',null,'10:00']])
})
test('text after the actions keeps a question',()=>{
 assert.deepEqual(read('["Event","Kino","2031-02-04","19:00",120] Czy dodać dojazd?'),['Czy dodać dojazd?',['Event','Kino','2031-02-04','19:00',120]])
 assert.deepEqual(read('["budget",900],"Coś jeszcze?"]'),['Coś jeszcze?',['budget',900]])
})
test('the same read is asked once',()=>{
 assert.deepEqual(read('["read","notes","rower"]["read","notes","rower"]'),['',['read','notes','rower']])
})
test('any damage to a valid answer is either harmless or refused, never a different action',()=>{
 const full='["Oto plan.",["done","Pranie","2031-02-03"],["Event","Kino \\"Bałtyk\\"","2031-02-04","19:30",120,"Personal"],["remove","Stary wpis"]]',actions=JSON.stringify(JSON.parse(full).slice(1))
 let accepted=0,refused=0
 for(let n=1;n<full.length;n++){
  let value
  try{value=read(full.slice(0,n))}catch(e){assert.ok(['cut','format','empty','leak'].includes(e.reason),String(e.reason));refused++;continue}
  accepted++
  assert.equal(JSON.stringify(value.slice(1)),actions,'cut at '+n)
 }
 assert.ok(refused>100&&accepted<=1,accepted+' '+refused)
 // Lost or doubled characters inside may change a word, but never the number or kind of actions.
 for(let n=0;n<full.length;n++)for(const damaged of [full.slice(0,n)+full.slice(n+1),full.slice(0,n)+full[n]+full.slice(n)]){
  let value
  try{value=read(damaged)}catch{continue}
  assert.ok(value.slice(1).length===3&&value.slice(1).every((a,i)=>a[0]===['done','Event','remove'][i]),damaged+' became '+JSON.stringify(value))
 }
})
