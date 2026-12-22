import test from 'node:test'
import assert from 'node:assert/strict'
import {dateKey,empty,shift} from '../shared/planner.ts'
import {writeNote} from '../shared/memory.ts'
import {approve,modelInput} from '../shared/tasky.ts'
import {relationTurn,relationContext} from '../shared/relations.ts'
const notes=['Ola pracuje przy projekcie Atlas','Projekt Atlas dotyczy robotyki','Marek interesuje się robotyką','Marek lubi szachy','Łukasz lubi szachy']
const p=notes.reduce((p,n)=>approve(p,relationTurn(n,p).change),empty())
const q='Co laczy Ole z Markiem?'
test('indirect connections cite the shortest trail and follow-ups recheck its sources',()=>{
 const turn=relationTurn(q,p)
 assert.ok(turn.text.includes(notes.slice(0,3).join('\n')))
 assert.doesNotMatch(turn.text,/szachy|Łukasz/)
 assert.equal(turn.change,undefined)
 assert.equal(relationTurn('Co łączy Olę z Markiem?',p).text,turn.text)
 assert.match(relationTurn('Skad to wiesz?',p,turn.reference).text,/Marek interesuje/)
 assert.deepEqual(relationContext(p,q),notes.slice(0,3))
 assert.doesNotMatch(modelInput(p,q,[]),/Marek interesuje|Atlas/)
 const without=approve(p,{forget:notes[1]})
 assert.doesNotMatch(relationTurn('Skąd to wiesz?',without,turn.reference).text,/Marek|Atlas/)
 assert.deepEqual(relationContext(without,q),[])
 assert.deepEqual(relationContext(empty(),q),[])
 assert.equal(p.memory.length,5)
 assert.match(relationTurn(q,{...p,memoryDates:['',shift(dateKey(),-90),'','','']}).text,/Nie widzę/)
 assert.match(relationTurn('Co laczy Ole z Lukaszem?',p).text,/Nie widzę/)
})
test('shared interests suggest a person without assuming project membership or friendship',()=>{
 const text=relationTurn('Kogo moze zainteresowac projekt Atlas?',p).text
 assert.match(text,/Marek/)
 assert.doesNotMatch(text,/Marek pracuje|szachy/)
 assert.match(relationTurn('Kto pracuje nad projektem zwiazanym z robotyka?',p).text,/Ola/)
 assert.doesNotMatch(relationTurn('Kto pracuje nad projektem Atlas?',p).text,/Marek/)
 const cycle=writeNote(p,'Marek zajmuje się projektem Atlas')
 assert.deepEqual(relationContext(cycle,q),[notes[0],'Marek zajmuje się projektem Atlas'])
 const shared=writeNote(writeNote(p,'Iga pracuje nad projektem Vega'),'Projekt Vega dotyczy robotyki')
 assert.equal(relationContext(shared,'Co łączy Olę z Igą?').length,4)
})
test('ambiguous names, separate accounts and sensitive notes never create an inferred relationship',()=>{
 const ambiguous=writeNote(p,'Ola Nowak lubi szachy')
 assert.match(relationTurn(q,ambiguous).text,/Doprecyzuj/)
 assert.deepEqual(relationContext(ambiguous,q),[])
 assert.match(relationTurn(q,empty()).text,/Nie widzę/)
 assert.equal(relationTurn('Co laczy Ole z haslem?',p),undefined)
 assert.equal(relationTurn('Ola pracuje przy projekcie Atlas?',empty())?.change,undefined)
 assert.deepEqual(relationContext({...empty(),memory:['Ola lubi leki','Marek lubi leki']},q),[])
})
