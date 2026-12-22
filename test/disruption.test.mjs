import test from 'node:test'
import assert from 'node:assert/strict'
import {empty,blank,shift,planSchema} from '../shared/planner.ts'
import {approve} from '../shared/tasky.ts'
import {disruption} from '../shared/disruption.ts'
import {overlaps} from '../shared/schedule.ts'
const today='2027-01-11',day=shift(today,1),now=new Date(today+'T13:00')
const entry=(time,extra={})=>({...blank('Study',day),time,title:'Optics',...extra})
const request='Wypadło mi spotkanie jutro od 14:00 do 15:00'
const run=(items,text=request)=>disruption(text,{...empty(),items},now)
test('an interruption moves only collisions and preserves identifiers, deadlines and reminders',()=>{
 const task=entry('14:00',{priority:'High'}),due=entry('14:30',{title:'Due',remind:true})
 const fixed=entry('15:00',{kind:'Event'}),other=entry('09:00')
 const p={...empty(),items:[fixed,other,task,due],projects:[{kind:'Goal',title:'Atlas',due:day,steps:[due.id]}]}
 const proposal=disruption(request,p,now).change
 assert.equal(overlaps(p,proposal.items,today),false)
 assert.deepEqual(proposal.items.slice(1),[{...due,time:'15:35'},{...task,time:'16:10'}])
 const saved=planSchema.parse(approve(p,proposal))
 assert.equal(saved.items.length,5)
 assert.deepEqual(saved.projects,p.projects)
 assert.equal(p.items[2].time,'14:00')
 assert.equal(saved.items.find(i=>i.id===fixed.id).time,'15:00')
 assert.equal(run([task],"I'm unavailable tomorrow from 14 to 15").change.items[1].time,'15:05')
})
test('no partial proposal bypasses private, repeating, previous-night or ongoing entries',()=>{
 for(const extra of [{private:true},{repeat:'Daily'},{kind:'Event'},{notes:'password'},{kind:'Medication'}]){
  const result=run([entry('14:00',extra)])
  assert.equal(result.change,undefined)
  assert.doesNotMatch(result.text,/Optics|password/)
 }
 assert.equal(run([entry('23:00',{date:today,duration:180})],'Nie mam czasu jutro od 00:30 do 01:00').change,undefined)
 assert.equal(run([entry('12:30',{date:today,duration:60})],'Nie mam czasu od 13:05 do 13:30').change,undefined)
 assert.equal(run([entry('14:00',{checks:[day]})]).change.items.length,1)
 const crowded=[entry('08:00',{kind:'Event',duration:360}),entry('14:00'),entry('14:30'),entry('15:40',{kind:'Event',duration:320})]
 assert.equal(run(crowded).change,undefined)
 for(const q of ['Nie mam czasu od 11 do 12','Nie mam czasu jutro od 14 do 13','Nie mam czasu jutro od 24 do 25','Nie mam czasu w piątek od 14 do 15'])assert.equal(run([],q).change,undefined)
})
test('an extended meeting uses its existing entry and needs one unambiguous active appointment',()=>{
 const meeting=entry('12:45',{date:today,kind:'Event'}),task=entry('13:15',{date:today})
 const q='Spotkanie się przedłużyło o 30 minut'
 const result=run([meeting,task],q)
 assert.deepEqual(result.change.items,[{...meeting,duration:60},{...task,time:'13:50'}])
 for(const items of [[],[meeting,meeting],[{...meeting,private:true}],[{...meeting,repeat:'Daily'}]])assert.equal(run(items,q).change,undefined)
})
