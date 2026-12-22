import test from 'node:test'
import assert from 'node:assert/strict'
import {dateKey,empty,planSchema,shift} from '../shared/planner.ts'
import {activeMemory,writeNote,replacedNotes,preferredTime} from '../shared/memory.ts'
import {knowledge} from '../shared/knowledge.ts'
import {memoryEntries,recallAnswer,lookup} from '../shared/recall.ts'
import {approve,modelInput} from '../shared/tasky.ts'

const today=dateKey(),old=shift(today,-90)
test('a changed fact replaces only its own subject across languages after approval',()=>{
 const p=writeNote(writeNote(empty(),'Mój ulubiony deser to sernik'),'Wolę pracować rano')
 const change=knowledge('Actually, my favourite dessert is cheesecake',p).change
 assert.deepEqual(replacedNotes(p,change.memory),[p.memory[0]])
 assert.equal(knowledge('Jaki jest mój ulubiony deser?',p).text,p.memory[0])
 const saved=planSchema.parse(approve(p,change))
 assert.deepEqual(saved.memory,['Wolę pracować rano','my favourite dessert is cheesecake'])
 assert.equal(knowledge('Jaki jest mój ulubiony deser?',saved).note,change.memory)
 assert.match(knowledge('Skąd to wiesz?',saved,change.memory).text,new RegExp(today))
 assert.equal(knowledge('Skąd to wiesz?',empty(),change.memory).note,undefined)
 assert.equal(knowledge('Wolę się uczyć rano tylko dzisiaj',p).change,undefined)
 assert.equal(knowledge('Wolę pracować wieczorem, nie zapisuj',p).change,undefined)
})
test('ageing suppresses stale planning facts until confirmed and never reuses a forgotten date',()=>{
 const note='Wolę się uczyć wieczorem'
 const p=writeNote({...empty(),memory:['ROS']},note,undefined,old)
 assert.deepEqual(p.memoryDates,['',old])
 assert.equal(preferredTime(activeMemory(p,shift(today,-1)),'study'),'evening')
 assert.deepEqual(activeMemory(p),['ROS'])
 assert.deepEqual(memoryEntries(p),['ROS'])
 assert.doesNotMatch(modelInput(p,'plan',[],[note]),/wieczorem/)
 assert.doesNotMatch(recallAnswer(p,lookup('Search memory for study'),[note]),/wieczorem/)
 const reply=knowledge('Kiedy wolę się uczyć?',p)
 assert.match(reply.text,/nadal aktualne/)
 const renewed=approve(p,reply.change)
 assert.deepEqual(renewed.memoryDates,['',today])
 assert.equal(preferredTime(activeMemory(renewed),'study'),'evening')
 const deleted=approve(renewed,{forget:note})
 assert.deepEqual(deleted.memoryDates,[''])
 assert.ok(!planSchema.safeParse({...deleted,memoryDates:[today,old]}).success)
 assert.deepEqual(activeMemory(deleted),['ROS'])
})
test('a retraction must match one current fact and an uncertain preference is never saved',()=>{
 const p=writeNote(empty(),'Mieszkam w Bath')
 assert.equal(knowledge('Już nie mieszkam w Leeds',p).change,undefined)
 assert.deepEqual(approve(p,knowledge('Już nie mieszkam w Bath',p).change).memory,[])
 assert.equal(knowledge('Nie, teraz mieszkam w York',p).change.memory,'mieszkam w York')
 for(const text of ['Wolę dziś pracować rano','Wolę uczyć się rano albo wieczorem','I prefer to work late this week','My favourite dessert is pie?'])
  assert.equal(knowledge(text,p).change,undefined)
})
test('legacy conflicts require clarification and past project deadlines are not current facts',()=>{
 const p={...empty(),memory:['Mieszkam w Leeds','I live in Bath','Decisions · Compass\nThe deadline for project Compass is '+old]}
 assert.deepEqual(activeMemory(p),[])
 assert.match(knowledge('Gdzie mieszkam?',p).text,/Która/)
 assert.equal(knowledge('Gdzie mieszkam?',p).change,undefined)
 assert.doesNotMatch(modelInput(p,'Plan project Compass',[]),/deadline/)
 assert.deepEqual(activeMemory(approve(p,knowledge('Teraz mieszkam w York',p).change)),['mieszkam w York'])
})
