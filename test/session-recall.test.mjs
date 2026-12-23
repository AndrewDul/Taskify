import test from 'node:test'
import assert from 'node:assert/strict'
import {createPlanningSession} from '../shared/planning-session.ts'
import {empty} from '../shared/planner.ts'
import {matches,lookup,recallAnswer,recalledNote,memoryEntries} from '../shared/recall.ts'

test('draft context accepts only a current plan, locks on save and clears after cancellation',()=>{
 const session=createPlanningSession(),p=empty()
 const turn={text:'Which day?',list:{parts:['Sketch','Polish']}}
 session.begin()
 assert.equal(session.phase,'interpreting')
 session.receive(turn,p)
 assert.equal(session.phase,'clarify')
 assert.equal(session.stale({...p}),true)
 session.save()
 assert.equal(session.phase,'clarify')
 session.receive({...turn,change:{items:[]}},p)
 session.save()
 session.receive(turn,p)
 assert.equal(session.phase,'saving')
 session.retry()
 assert.equal(session.phase,'review')
 session.reset()
 assert.equal(session.current,undefined)
 assert.equal(session.phase,'idle')
})

test('hybrid search corrects transpositions across the old page limit and cannot edit a guessed name',()=>{
 const note='Wyprawa Meridian do Gdańska'
 const p={...empty(),memory:[note,...Array.from({length:520},(_,i)=>'Course '+i)]}
 assert.ok(memoryEntries(p).includes(note))
 assert.deepEqual(matches(p,'Merdiian').more,[note])
 assert.deepEqual(matches(p,'Merdiian Gdanska').more,[note])
 assert.equal(recalledNote(p,'Merdiian',[]),undefined)
 assert.deepEqual(matches(p,'Gdanska').exact,[note])
 assert.deepEqual(matches(p,'Merdiian 5').more,[])
 p.memory.shift()
 assert.deepEqual(matches(p,'Merdiian',[note]).more,[])
 assert.deepEqual(matches(empty(),'Merdiian',[note]).more,[])
 assert.equal(lookup('Search memory for Meridian without memory'),undefined)
})
test('memory search separates dated history from current facts',()=>{
 const p={...empty(),memory:['Event · 2029-01-02 · Winter workshop','Event · 2029-10-02 · Winter workshop','Event · 2029-11-01 · Workshop password']}
 const answer=recallAnswer(p,lookup('Search memory for workshop'))
 assert.match(answer,/2029-10-02.*\n.*2029-01-02/)
 assert.doesNotMatch(answer,/password/)
 assert.equal(recalledNote(p,'workshop',[]),undefined)
})
