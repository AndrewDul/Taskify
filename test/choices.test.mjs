import {test} from 'node:test'
import assert from 'node:assert/strict'
import {empty,blank,planSchema,dateKey,shift} from '../shared/planner.ts'
import {setLearning,preferredTime} from '../shared/memory.ts'
import {recordChoice,choiceReport} from '../shared/choices.ts'
import {approve} from '../shared/tasky.ts'
import {personal} from '../shared/guidance.ts'
const day=dateKey(),enabled=setLearning(empty(),true)
const draft=(time,more={})=>({items:[{...blank('Study',shift(day,1)),title:'Optics',time,...more}]})
test('new decisions require fresh consent and exclude private, mixed, sensitive and repeated entries',()=>{
 for(const p of [empty(),{...empty(),learnPatterns:true}])assert.equal(recordChoice(p,draft('09:00'),false),p)
 for(const extra of [{private:true},{notes:'password'},{repeat:'Daily'},{time:''},{kind:'Medication'}])
  assert.equal(recordChoice(enabled,draft('09:00',extra),false),enabled)
 assert.equal(recordChoice(enabled,{items:[...draft('09:00').items,...draft('18:00').items]},true),enabled)
 assert.equal(approve(enabled,draft('12:00')).planChoices[0].period,'afternoon')
 assert.equal(planSchema.safeParse({...empty(),planChoices:[]}).success,false)
})
test('accepted and declined drafts influence suggestions only after review and never replace an explicit preference',()=>{
 let p=approve(approve(enabled,draft('09:00')),draft('10:30'))
 assert.equal(choiceReport(p,day,true).change,undefined)
 const conflicting=recordChoice(p,draft('09:30'),false)
 assert.equal(choiceReport(conflicting,day,true).change,undefined)
 p=planSchema.parse(recordChoice(p,draft('18:30'),false))
 assert.equal(p.items.length,2)
 assert.doesNotMatch(JSON.stringify(p.planChoices),/Optics|:30|09:|id"/)
 const turn=personal('Czego się nauczyłeś?',p)
 assert.match(turn.text,/2.*1/)
 assert.equal(preferredTime(p.memory,'study'),undefined)
 assert.equal(preferredTime(approve(p,turn.change).memory,'study'),'morning')
 assert.equal(choiceReport(approve(p,{memory:'Wolę się uczyć wieczorem.'}),day,true).change,undefined)
 assert.equal(choiceReport(p,shift(day,90),true).change,undefined)
 assert.equal(setLearning(p,false).planChoices,undefined)
})
test('choice history is bounded and only new entries count',()=>{
 let p=enabled
 const c=draft('08:30')
 for(let n=0;n<45;n++)p=recordChoice(p,c,false)
 assert.equal(p.planChoices.length,40)
 const saved=approve(p,c)
 assert.equal(recordChoice(saved,c,false),saved)
 assert.equal(recordChoice(saved,draft('09:00',{date:shift(day,91)}),true,shift(day,90)).planChoices.length,1)
})
