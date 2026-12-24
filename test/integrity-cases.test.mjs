import test from 'node:test'
import assert from 'node:assert/strict'
import * as hard from '../scripts/integrity-cases.mjs'
import * as fresh from '../scripts/integrity-cases-fresh.mjs'
import {play} from '../scripts/run-chat-scenarios.mjs'
import {approve} from '../shared/tasky.ts'
import {observeChanges} from '../shared/memory.ts'
import {planSchema} from '../shared/planner.ts'
import {verify} from '../shared/outcome.ts'

async function run(set){
 const failed=[]
 for(const c of set.cases()){
  const s=await play(c,set.clockAt)
  if(!c.check(s)||c.good&&s.spare)failed.push(c.id+' '+JSON.stringify([s.texts.at(-1),(s.draft?.items||[]).map(i=>[i.kind,i.title,i.date,i.time]),s.calls]))
 }
 return failed
}
test('one hundred hard cases keep wrong or unproven results away from the person',async()=>{
 const areas={}
 for(const c of hard.cases())areas[c.family]=(areas[c.family]||0)+1
 assert.deepEqual([areas['false report'],areas['wrong kind'],areas['wrong value'],areas['incomplete steps'],hard.damages().length],[20,20,20,20,20])
 assert.ok(areas.control>=35)
 assert.deepEqual(await run(hard),[])
})
test('the second set, written after the fixes, passes as well',async()=>assert.deepEqual(await run(fresh),[]))
const store=(p,c)=>planSchema.parse(JSON.parse(JSON.stringify(observeChanges(p,approve(p,c)))))
test('unapproved differences of a stored plan are found, legal side effects are not reported',()=>{
 for(const [name,p,change,damage] of hard.damages()){
  const stored=store(p,change)
  assert.equal(verify(p,change,stored).state,'verified',name)
  assert.notEqual(verify(p,change,damage(stored)).state,'verified',name)
 }
 for(const [name,p,change] of hard.sideEffects()){const r=verify(p,change,store(p,change));assert.equal(r.state,'verified',name+' '+JSON.stringify([r.missing.map(m=>m.label),r.unexpected]))}
})
