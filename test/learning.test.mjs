import {test} from 'node:test'
import assert from 'node:assert/strict'
import {empty,blank} from '../shared/planner.ts'
import {studySuggestion,setLearning} from '../shared/memory.ts'
import {approve,talk} from '../shared/tasky.ts'
const day='2027-04-13'
const ask=(p,line)=>talk(line,p,new Date(day+'T08:00'))
const study=(checked,n)=>({...blank('Study',day),title:'Session '+n,pattern:{checked},checks:[day]})
const plan={...empty(),learnPatterns:true,items:['evening','evening','morning','evening'].map(study)}

test('ask about a strong study pattern before adopting it, then respect corrections',t=>{
 t.mock.timers.enable({apis:['Date'],now:new Date(day+'T08:00')})
 assert.equal(studySuggestion(setLearning(plan,false)),undefined)
 assert.equal(studySuggestion({...plan,items:plan.items.slice(0,2)}),undefined)
 assert.equal(studySuggestion({...plan,items:[...plan.items,study('morning',5)]}),undefined)
 assert.equal(studySuggestion({...plan,items:plan.items.map((i,k)=>k===0?{...i,private:true}:i)}),undefined)
 const draft=ask(plan,'Co zauważyłeś?')
 assert.match(draft.text,/3 z 4.*wieczorem/)
 const q='Zaplanuj naukę ROS do 2027-04-15'
 assert.equal(ask(plan,q).change.items[0].time,'09:00')
 const saved=approve(plan,draft.change)
 assert.equal(studySuggestion(saved),undefined)
 assert.equal(ask(saved,q).change.items[0].time,'17:00')
 assert.equal(ask(saved,q+' rano').change.items[0].time,'09:00')
 const revised=approve(saved,ask(saved,'Wolę uczyć się rano').change)
 assert.equal(revised.memory.length,1)
 assert.equal(ask(revised,q).change.items[0].time,'09:00')
})

test('offer one short start for a repeatedly delayed task and respect a private appointment',()=>{
 const task={...blank('Task',day),title:'Prepare slides',pattern:{moved:2}}
 const hidden={...blank('Event',day),title:'Personal',time:'09:00',private:true,duration:50}
 const p={...empty(),items:[task,hidden],learnPatterns:true}
 assert.match(ask(p,'Co odkładam?').text,/Pomóż mi zacząć/)
 const start=ask(p,'Pomóż mi zacząć')
 assert.equal(start.change.items[0].time,'09:50')
 assert.equal(start.change.items[0].duration,10)
 assert.match(start.change.items[0].title,/Prepare slides/)
 assert.equal(p.items.length,2)
 assert.equal(ask(approve(p,start.change),'Pomóż mi zacząć').change,undefined)
 assert.equal(ask(approve(p,start.change),'Help me start').change,undefined)
 assert.equal(ask(setLearning(p,false),'Help me start').change,undefined)
})
