import test from 'node:test'
import assert from 'node:assert/strict'
import {dateKey,empty,planSchema} from '../shared/planner.ts'
import {writeNote} from '../shared/memory.ts'
import {lifeTurn,lifeContext} from '../shared/life.ts'
import {timelineTurn} from '../shared/timeline.ts'
import {correctedWording,localInput} from '../server/local-model.mjs'
import {relationContext,relationTurn} from '../shared/relations.ts'
import {guestContext} from '../shared/guest-context.ts'
test('literal follow-up preserves unrelated text and whole words',()=>{
 assert.equal(correctedWording('Zamień Łódź na Gdańsk',['Tasky: Łódź i Łódźka']),'Gdańsk i Łódźka')
 assert.equal(correctedWording('Replace Star with Moon',['Tasky: Stardust']),undefined)
 assert.equal(correctedWording('Replace Star with Moon',['User: Star']),undefined)
})
test('a family reference resolves interests across languages but asks about ambiguity',()=>{
 const p={...empty(),memory:['Relacja · Ola · siostra','Ola lubi astronomię','Marek lubi muzykę']}
 assert.match(relationTurn('Co lubi moja siostra?',p).text,/astronom/)
 assert.match(relationTurn('What does my sister like?',p).text,/astronom/)
 assert.deepEqual(relationContext(p,'Pomysl na prezent dla mojej siostry'),['Ola lubi astronomię'])
 const q={...p,memory:p.memory.concat('Relacja · Ewa · siostra')}
 assert.match(relationTurn('Co lubi moja siostra?',q).text,/Ola, Ewa/)
 assert.deepEqual(relationContext(q,'My sister wants an idea'),[])
})
const today='2026-05-13'
const ask=(p,s,thread)=>lifeTurn(s,p,thread,today)
const save=(p,s,day=today)=>planSchema.parse(writeNote(p,ask(p,s).change.memory,undefined,day))
test('approved goals have a traceable history in both languages',()=>{
 const original=save({...empty(),past:[]},'Moim głównym celem jest egzamin ROS','2026-05-01')
 const p=save(original,'Now my main goal is to finish my degree')
 const current=ask(p,'Jaki jest moj glowny cel?')
 assert.match(current.text,/finish my degree/)
 const earlier=ask(p,'A wcześniej?',current.thread)
 assert.match(earlier.text,/egzamin ROS/)
 assert.match(ask(p,'Skad to wiesz?',earlier.thread).text,/2026-05-01.*egzamin ROS/)
 assert.match(ask(p,'How have my goals changed?').text,/ROS[\s\S]+degree/)
 assert.equal(ask(p,'A wcześniej?'),undefined)
 assert.doesNotMatch(ask(writeNote(p,undefined,p.memory[0]),'And before that?',current.thread).text,/ROS/)
 assert.equal(save(save(empty(),'My main goal is art'),'My main goal is music').past,undefined)
})
test('personal roles and habits are selected explicitly, with no guessing or account crossover',()=>{
 const p=save(save(empty(),'Ola to moja siostra',dateKey()),'My daily habit is reading',dateKey())
 assert.match(ask(p,'Kim jest dla mnie Ola?').text,/siostra/)
 const answer=ask(p,'Kto jest moją siostrą?')
 assert.equal(answer.text,'Ola.')
 assert.match(ask(p,'Skad to wiesz?',answer.thread).text,/Ola.*siostra/)
 assert.equal(ask(p,"What's my sister's name?").text,'Ola.')
 assert.match(ask(save(p,'Ewa to moja siostra',dateKey()),'Who is my sister?').text,/Ola, Ewa/)
 assert.match(ask(empty(),'Who is my sister?').text,/no saved/)
 assert.match(ask(p,'What is my daily habit?').text,/reading/)
 assert.deepEqual(lifeContext(p,'Jak ma na imie moja siostra?'),[p.memory[0]])
 assert.deepEqual(lifeContext(save(p,'Ewa to moja siostra',dateKey()),'moja siostra'),[])
 assert.deepEqual(lifeContext(empty(),'moja siostra'),[])
 assert.deepEqual(guestContext(p,'Jak sie ma Ola?').memory,[p.memory[0]])
 assert.deepEqual(localInput(p,'Without memory, what is my habit?',['User: unrelated']).recent,[])
 for(const line of ['Moj glowny cel to haslo','Maybe my main goal is art','Czy Ola to moja siostra?','My new habit is not swimming','My main goal is art and add yoga'])assert.ok(!ask(p,line)?.change)
})
test('dated experience recall follows the event, with no stale answer after deletion',()=>{
 const note=timelineTurn('Wczoraj zdałem egzamin ROS',empty(),today).change.memory
 const p=writeNote(empty(),note,undefined,today)
 const found=ask(p,'Kiedy ostatnio mialem egzamin ROS?')
 assert.match(found.text,/Wczoraj.*ROS/)
 assert.doesNotMatch(ask(empty(),'Skąd to wiesz?',found.thread).text,/ROS/)
 assert.doesNotMatch(ask(p,'When did I last mention RO?').text,/ROS/)
})
