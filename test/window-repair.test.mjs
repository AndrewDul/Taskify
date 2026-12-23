import test from 'node:test'
import assert from 'node:assert/strict'
import {planningTurn} from '../shared/planning-turn.ts'
import {blank,empty} from '../shared/planner.ts'
import {approve} from '../shared/tasky.ts'
const now=new Date('2030-02-04T07:00')
const task=(title,duration)=>({...blank('Task','2030-02-03'),title,duration})
const plan={...empty(),items:[task('Call',60),task('Workshop',120)]}
test('multiple daily windows can move a short job aside without duplicating the original',()=>{
 for(const prompt of ['Przeplanuj zalegle zadania jutro 9-11, pojutrze 16-17','Reschedule overdue tasks tomorrow 9-11, the day after tomorrow 16-17']){
  const reply=planningTurn(prompt,plan,now)
  assert.deepEqual(reply.change.items.map(i=>[i.date,i.time]),[['2030-02-06','16:00'],['2030-02-05','09:00']])
  assert.deepEqual(approve(plan,reply.change).items.map(i=>i.id).sort(),plan.items.map(i=>i.id).sort())
  assert.ok(plan.items.every(i=>!i.time))
 }
})
test('no partial rescheduling on invalid, negated or incomplete availability',()=>{
 for(const tail of ['jutro 9-11, pojutrze 14-14','jutro 9-11, pojutrze 25-27','jutro 9-11, pojutrze nie mogę 14-18','jutro 9-11, pojutrze 14-18 i usuń warsztat','jutro 9-11, pojutrze']){
  assert.ok(!planningTurn('Przeplanuj zaległe zadania '+tail,plan,now)?.change,tail)
 }
})
test('draft list edits keep names, compound subjects and durations',()=>{
 const a=planningTurn('Plan tomorrow maps, research and development, lunch and a walk, 9-18',empty(),now)
 assert.deepEqual(a.list.parts,['maps','research and development','lunch','a walk'])
 const edit=(raw,previous=a)=>planningTurn(raw,empty(),now,undefined,undefined,undefined,previous.list)
 const b=edit('rename the second to Étude')
 assert.deepEqual(edit('swap the first and last',b).list.parts,['a walk','Étude','lunch','maps'])
 assert.equal(edit('remove the fifth').change,undefined)
 assert.equal(edit('remove the second').change.items.length,3)
 assert.equal(edit('append to the draft tea').change.items.length,5)
 assert.equal(a.list.parts[1],'research and development')
})
