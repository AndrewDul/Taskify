import test from 'node:test'
import assert from 'node:assert/strict'
import {empty,planSchema} from '../shared/planner.ts'
import {approve,modelInput} from '../shared/tasky.ts'
import {timelineTurn} from '../shared/timeline.ts'
import {writeNote,activeMemory,preferredTime} from '../shared/memory.ts'
const today='2026-03-19'
const ask=(s,p=empty())=>timelineTurn(s,p,today)
test('older interests require opt-in, disappear on erasure and never become prompt data',()=>{
 const first=ask('Moje główne zainteresowanie to fotografia').change.memory
 const next=ask('Teraz najbardziej interesuje mnie robotyka').change.memory
 const start=writeNote(empty(),first,undefined,'2026-03-01')
 assert.equal(writeNote(start,next).past,undefined)
 const p=planSchema.parse(writeNote(approve(start,ask('Wlacz historie pamieci').change),next,undefined,today))
 assert.deepEqual(p.past,[{note:first,from:'2026-03-01',until:today}])
 assert.match(ask('Jak zmienialy sie moje zainteresowania?',p).text,/03-01 → 2026-03-19.*fotografia\n.*robotyka/)
 assert.doesNotMatch(ask('What is my main interest?',p).text,/fotografia/)
 assert.doesNotMatch(JSON.stringify(JSON.parse(modelInput(p,'fotografia',[],[first])).data),/fotografia/)
 assert.deepEqual(writeNote(p,undefined,next).past,[])
 assert.deepEqual(writeNote(p,'My main interest is art',next).past,[])
 assert.equal(approve(p,ask('Wyłącz historię pamięci').change).past,undefined)
 assert.equal(p.past.length,1)
})
test('recorded time and event time are distinct and past events are not standing instructions',()=>{
 const note=ask('Zapamiętaj, że wczoraj zdałem egzamin ROS rano.').change.memory
 const p=writeNote(empty(),note,undefined,today)
 assert.equal(ask('Co sie wydarzylo wczoraj?',p).text,'2026-03-18 · zdałem egzamin ROS rano (zapisano 2026-03-19)')
 assert.match(ask('What happened this week?',p).text,/egzamin/)
 assert.doesNotMatch(ask('Co sie wydarzylo w zeszlym tygodniu?',p).text,/egzamin/)
 assert.match(ask('Show my timeline for ROS',p).text,/egzamin/)
 assert.equal(preferredTime(p.memory),undefined)
 assert.deepEqual(activeMemory(p),[])
 assert.doesNotMatch(modelInput(p,'ROS',[],[note]),/egzamin/)
 for(const s of ['Remember that on 2026-02-30 I won','Event 2027-04-01 test','Wczoraj poszedłem do kina','Zapamiętaj, że wczoraj hasło było inne','Może interesuję się sportem?'])assert.ok(!ask(s)?.change)
})
test('past decisions stay within a project and a plan snapshot',()=>{
 const p=writeNote(writeNote({...empty(),past:[]},'Decisions · Atlas\nUse blue',undefined,'2026-02-01'),'Decisions · Atlas\nUse red',undefined,today)
 assert.match(ask('Historia projektu Atlas',p).text,/Use blue[\s\S]+Use red/)
 assert.doesNotMatch(ask('History of project Atlas Two',p).text,/Use/)
 assert.doesNotMatch(ask('Historia projektu Atlas',empty()).text,/Use/)
})
