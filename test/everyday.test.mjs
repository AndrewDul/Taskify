import test from 'node:test'
import assert from 'node:assert/strict'
import {empty,blank,planSchema,dateKey,id,shift} from '../shared/planner.ts'
import {approve} from '../shared/tasky.ts'
import {writeNote} from '../shared/memory.ts'
import {factTurn} from '../shared/facts.ts'
import {lifeTurn} from '../shared/life.ts'
import {dayReview} from '../shared/day.ts'
import {relationTurn} from '../shared/relations.ts'
import {personalAnswer,polishChat,wantsDraft,exactWord} from '../server/local-model.mjs'

test('separate facts share one review but remain independently correctable',()=>{
 const p={...empty(),past:[]}
 const r=factTurn('Zapamiętaj, że Ola to moja siostra i Ola lubi astronomię, a mój nawyk to spacer',p)
 assert.equal(r.change.facts.length,3)
 assert.deepEqual(p.memory,[])
 const next=planSchema.parse(approve(p,r.change))
 assert.match(relationTurn('Co lubi moja siostra?',next).text,/astronom/)
 const clean=writeNote(next,undefined,next.memory[1])
 assert.equal(clean.memory.length,2)
 assert.equal(lifeTurn('Kto jest moja siostra?',clean).text,'Ola.')
 assert.equal(lifeTurn('What is my daily habit?',clean).text,'Your habit · spacer')
 assert.equal(factTurn('I work as a designer and I live in Bath',empty()).change.facts.length,2)
 assert.equal(factTurn('Mój nawyk to kawa i spacer',p),undefined)
 assert.equal(factTurn('My main goal is art and my daily habit is painting',empty()).pl,false)
})
test('conflicting, speculative and private declarations cannot create a compound proposal',()=>{
 for(const q of ['Mieszkam w Londynie i mieszkam w Krakowie','Ola to moja siostra, a Ola to moja mama',
 'My main goal is art and my main goal is science','My main goal is art and my daily habit is maybe reading',
 'Moj nawyk to spacer i moja pensja to 2000','Moja siostra lubi kino i moj nawyk to haslo']){
  assert.equal(factTurn(q,empty())?.change,undefined)
 }
})
test('explicit correction purges the mistaken history and needs current unambiguous context',()=>{
 const p=writeNote(writeNote({...empty(),past:[]},'Main goal · art'),'Main goal · maths')
 const r=lifeTurn('Czy pamietasz, jaki mam glowny cel?',p)
 assert.match(r.text,/maths/)
 assert.match(lifeTurn('A jak bylo wczesniej?',p,r.thread).text,/art/)
 const fix=factTurn('Nie, chodziło mi o robotykę',p,r.thread)
 assert.equal(fix.change.forget,p.memory[0])
 assert.deepEqual(approve(p,fix.change).past,[])
 assert.equal(factTurn('I meant science',empty(),r.thread),undefined)
 assert.equal(factTurn('I meant science',p,{...r.thread,index:1}),undefined)
 assert.equal(p.past.length,1)
})
test('personal answers use the selected person and never guess a missing goal',()=>{
 const p={...empty(),memory:['Relationship · Ada · sister','Relationship · Lee · brother']}
 const r=lifeTurn("What's my sister's name?",p)
 assert.equal(lifeTurn('And my brother?',p,r.thread).text,'Lee.')
 assert.match(personalAnswer(p,'Jaki mam główny cel? Podaj jego nazwę.'),/Nie mam/)
 assert.equal(personalAnswer(p,'Without memory, what is my main goal?'),undefined)
 assert.equal(personalAnswer(p,'I want to invite my family. What is my sister called?'),'Ada.')
 assert.equal(exactWord('Podaj tylko slowo Kometa.'),'Kometa')
 assert.equal(polishChat('Napisz jedno zdanie zaproszenia',[]),true)
 assert.equal(wantsDraft('Give me a name for a book festival'),false)
 assert.equal(wantsDraft('Book a meeting at noon'),true)
})
test('daily review combines energy, study, linked goals and unpaid bills without changing the plan',()=>{
 const now=new Date('2026-04-30T08:00'),day=dateKey(now)
 const task={...blank('Task',day),title:'Outline',duration:10}
 const study={...blank('Study',day),title:'Reading',duration:60}
 const goal={...blank('Goal',day),title:'Research',objective:true,links:[task.id]}
 const bill={...blank('Expense',shift(day,1)),title:'Private vendor',value:12345,bill:true}
 const p={...empty(),items:[study,task,bill,goal],checkins:[{id:id(),day,time:'08:00',scores:{energy:2}}]}
 const answer=dayReview('Co mam dziś na głowie?',p,now)
 assert.match(answer.text,/nauka · 60.*\nPowiązane cele · 1.*\nRachunki.*2026-05-01/)
 assert.doesNotMatch(answer.text,/Private vendor|12345/)
 assert.equal(answer.change,undefined)
 const draft=dayReview('Help me organise my day',p,now)
 assert.equal(draft.change.items[0].id,task.id)
 assert.match(draft.text,/15 minutes/)
 assert.equal(task.time,'')
 const paid={...p,items:[{...bill,checks:[bill.date]}]}
 assert.doesNotMatch(dayReview('Jak wyglada moj dzien?',paid,now).text,/Rachunki/)
})
