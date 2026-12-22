import test from 'node:test'
import assert from 'node:assert/strict'
import {modelInput,approve} from '../shared/tasky.ts'
import {followMemory,recalledNote,localNotes,lookup,memoryEntries,semanticMatches,recallAnswer} from '../shared/recall.ts'
import {empty} from '../shared/planner.ts'
import {semanticIndex} from '../server/semantic.mjs'

const note='W soboty jeżdżę na rowerze po lesie'
const dessert='Mój ulubiony deser to sernik'
const p={...empty(),memory:[note,dessert,'Moje hasło bardzo prywatne','Decisions · ROS 2\nDeadline tomorrow','Sessions · ROS · 25 min']}
test('recall highlights possible paraphrases but rejects deleted results, private fields and weak guesses',()=>{
 assert.deepEqual(memoryEntries(p),[note,dessert])
 assert.deepEqual(semanticMatches('sweet treat',[note,dessert],[0.23,0.64]),[dessert])
 assert.deepEqual(semanticMatches('parking',[note,dessert],[0.12,0.22]),[])
 assert.deepEqual(semanticMatches('my account password',[note],[.95]),[])
 assert.deepEqual(semanticMatches('ROS 2',['ROS'],[.88]),[])
 const q=lookup('Pamiętasz może, co lubię zjeść po obiedzie?')
 assert.match(recallAnswer(p,q,[dessert]),/może pasować/)
 assert.doesNotMatch(recallAnswer(empty(),q,[dessert]),/sernik/)
 assert.equal(recallAnswer(p,lookup('Search memory for cycling')),note)
 assert.equal(lookup('Co pamiętasz o projekcie ROS?'),undefined)
})
test('a follow-up can only replace the one current, visible note, after approval',()=>{
 const old=recalledNote(p,'sweet treat',[dessert])
 assert.equal(old,dessert)
 assert.equal(recalledNote(p,'hobbies',[note,dessert]),undefined)
 assert.equal(followMemory('Zapomnij to',empty(),old).change,undefined)
 assert.equal(followMemory('Już nie, teraz wolę leki',p,old).change,undefined)
 const update=followMemory('Już nie, teraz wolę szarlotkę',p,old)
 assert.equal(update.change.forget,dessert)
 assert.equal(update.change.memory,'deser · teraz wolę szarlotkę')
 assert.ok(p.memory.includes(dessert))
 const next=approve(p,update.change)
 assert.ok(!next.memory.includes(dessert))
 assert.equal(followMemory('Zmień to na coś innego',next,old).change,undefined)
 assert.deepEqual(localNotes(p,[note,'made up',p.memory[2],p.memory[3]]),[note])
 const model=JSON.parse(modelInput(p,'weekend exercise',[],localNotes(p,[note])))
 assert.ok(model.data.preferences.includes(note))
 assert.ok(!JSON.parse(modelInput(p,'weekend exercise',[])).data.preferences.includes(note))
})
const index=semanticIndex('.taskify')
test('local sentence encoder distinguishes accounts, corrections, unrelated questions and deletion',{skip:!index.available()},async t=>{
 t.after(()=>index.stop())
 const find=(id,rev,plan,query)=>index.find({id,rev},plan,query)
 assert.deepEqual(await find(1,1,p,'weekend cycling in the woods'),[note])
 assert.deepEqual(await find(1,1,p,'my favourite sweet treat'),[dessert])
 assert.deepEqual(await find(1,1,p,'where did I park my car'),[])
 assert.deepEqual(await find(2,1,{...p,memory:[note]},'my favourite sweet treat'),[])
 assert.deepEqual(await find(1,2,{...p,memory:[dessert]},'weekend cycling in the woods'),[])
 index.clear()
 assert.deepEqual(await find(1,3,empty(),'my favourite sweet treat'),[])
})
