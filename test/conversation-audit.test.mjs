import assert from 'node:assert/strict'
import test from 'node:test'
import {empty,planSchema,dateKey,shift} from '../shared/planner.ts'
import {repairInput} from '../shared/languages.ts'
import {conversationalInput,dialogue} from '../shared/dialogue.ts'
import {requestTurn} from '../shared/requests.ts'
import {approve,talk,modelInput} from '../shared/tasky.ts'
import {knowledge} from '../shared/knowledge.ts'
import {writeNote,activeMemory} from '../shared/memory.ts'
import {memoryEntries} from '../shared/recall.ts'
import {focusPlan} from '../shared/day.ts'

// The fixture is synthetic. Check each interpretation against its expected fields,
// including what the user should *not* be asked to approve.
const now=new Date('2028-02-28T08:00')
const p=empty()
function parse(line){
 const q=repairInput(conversationalInput(line))
 return requestTurn(q,p,now)??dialogue(q,p,undefined,now)??talk(q,p,now)
}
const cases=[]
const scenario=(name,check)=>cases.push({name,check})
const tomorrow='2028-02-29'
for(const start of ['Dodaj','Hej Tasky, dodja','Słuchaj, czy możesz mi dodać','Proszę, zaplnauj','Doaj','Zaplanuj']){
 for(const [when,at,duration] of [
  ['o 14:00 na 4 godziny','14:00',240],['od 14 do 18','14:00',240],['od 14:00 do 18:00','14:00',240],
  ['o 9 na godzinę','09:00',60],['o 9 na dwie godziny','09:00',120],['na 4 godziny i 30 minut','',270],
  ['o 11 na kwadrans','11:00',15],['o 12 przez pół godziny','12:00',30],['o 10 na półtorej godziny','10:00',90],
  ['od 23:30 do 01:00','23:30',90]
 ]){
  const q=start+' naukę ROS 2 jutro '+when
  scenario(q,()=>{
   const {items}=parse(q).change
   assert.equal(items.length,1)
   const [i]=items
   assert.deepEqual([i.title,i.date,i.time,i.duration,i.kind],['Nauka ROS 2',tomorrow,at,duration,'Study'])
  })
 }
}
for(const start of ['Add','Can you add','Please schedule','Scheduel','Hey, could you please add','Adad']){
 for(const [when,at,duration] of [
  ['at 4pm for an hour','16:00',60],['between 10:00 and 11:30','10:00',90],['at 11 for half an hour','11:00',30],
  ['from 2pm to 6pm','14:00',240],['for 4 hours and 30 minutes','',270],['at 9am for two hours','09:00',120]
 ]){
  const q=start+' study ROS 2 tomorrow '+when
  scenario(q,()=>{
   const i=parse(q).change.items[0]
   assert.deepEqual([i.title,i.date,i.time,i.duration],['study ROS 2',tomorrow,at,duration])
  })
 }
}
for(const head of ['Jutro muszę zrobić raport','Mam trochę chaosu, jutro muszę zrobić raport','Hej, dodaj raport jutro','Czy możesz mi dodać raport jutro']){
 for(const join of [', potem ', ', a potem ', ' i jeszcze ', ' a następnie ', ' do tego ']){
  const q=head+' o 9'+join+'spacer o 12'+join+'przypomnij mi o spotkaniu o 16'
  scenario(q,()=>{
   const draft=parse(q).change
   assert.deepEqual(draft.items.map(i=>[i.date,i.time,i.remind]),[[tomorrow,'09:00',false],[tomorrow,'12:00',false],[tomorrow,'16:00',true]])
   const corrected=requestTurn('Pierwsze na 10:30, drugie na 13:00',p,now,draft).change
   const saved=planSchema.parse(approve(p,corrected))
   assert.deepEqual(saved.items.map(i=>i.time),['10:30','13:00','16:00'])
   assert.equal(p.items.length,0)
  })
 }
}
for(const start of ['Dodaj raport jutro','Zaplanuj naukę jutro','Jutro muszę zrobić raport','Słuchaj, doaj zadanie spacer jutro']){
 for(const bad of ['o 24:10','o 15:77','o 8:9','od 9 do 9','od 10 do 8','na 0 minut','na 25 godzin','od 10 do 12 na 3 godziny','o 13 albo 14','o 14, a potem spacer o 27:00']){
  const q=start+' '+bad
  scenario(q,()=>assert.equal(parse(q)?.change,undefined))
 }
}
const facts=[
 ['Mój ulubiony deser to sernik','My favourite dessert is pie','Jaki jest mój ulubiony deser?'],
 ['Mój ulubiony kolor to zielony','My favorite colour is red','What is my favourite color?'],
 ['Mieszkam w Bath','I live in Bristol','Gdzie mieszkam?'],
 ['Pracuję jako grafik','I work as a writer','What do I do for a living?'],
 ['Wolę pracować rano','I prefer to work in the evening','Kiedy wolę pracować?'],
 ['Wolę się uczyć rano','I prefer to study in the evening','Kiedy wolę się uczyć?'],
 ['Moja ulubiona książka to Solaris','My favourite book is Emma','What is my favourite book?'],
 ['Mój ulubiony napój to kawa','My favourite drink is tea','Jaki jest mój ulubiony napój?']
]
for(const [first,next,question] of facts){
 for(const age of [0,1,89,90,365]){
  scenario(question+' after '+age+' days',()=>{
   const before=writeNote(p,first,undefined,shift(dateKey(),-age))
   const result=knowledge(question,before)
   assert.equal(result.note,first)
   assert.equal(!!result.change,age>=90)
   assert.equal(activeMemory(before).includes(first),age<90)
   const after=approve(before,knowledge(next,before).change)
   assert.deepEqual(after.memory,[next])
   assert.equal(knowledge(question,after).note,next)
   assert.equal(knowledge(question,p).note,undefined)
   const gone=approve(after,{forget:next})
   assert.deepEqual(memoryEntries(gone),[])
   assert.ok(!modelInput(gone,'plan',[],[first,next]).includes(next))
  })
 }
}
for(const energy of [1,4,7,10]){
 for(const total of [1,10,14,25,30,45,60,90,120,150]){
  const q='Zaplanuj '+total+' minut nauki ROS z przerwami po 8 minut'
  scenario(q+' energy '+energy,()=>{
   const {items}=focusPlan(q,p,now,{energy}).change
   assert.equal(items.reduce((n,i)=>n+i.duration,0),total)
   assert.equal(items.length,Math.ceil(total/(energy<4?10:energy<7?25:45)))
   assert.equal(planSchema.parse(approve(p,{items})).items.length,items.length)
  })
 }
}
test('offline conversation audit across '+cases.length+' synthetic scenarios',()=>{
 const failures=[]
 for(const {name,check} of cases){
  try{check()}catch(e){failures.push(name+' — '+e.message)}
 }
 assert.equal(failures.length,0,failures.slice(0,8).join('\n'))
})
