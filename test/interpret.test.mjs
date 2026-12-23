import assert from 'node:assert/strict'
import test from 'node:test'
import {canInterpret,interpretPlan} from '../shared/interpret.ts'
import {blank,empty} from '../shared/planner.ts'
import {bundle} from '../shared/intent-bundle.ts'
import {planningTurn} from '../shared/planning-turn.ts'
import {extractPlan,fragments} from '../server/interpret.mjs'

const now=new Date('2030-02-04T06:00')
const prompt='I need to fit drawing for 40 minutes and writing for 25 minutes tomorrow. I am free from 10 to 13.'
const first={kind:'task',title:'drawing',duration:'40 minutes',day:'tomorrow',range:''}
const second={...first,title:'writing',duration:'25 minutes'}
const free={...first,title:'',duration:'',range:'10-13',kind:'availability'}
const entries=[first,second,free]
test('the provider only extracts grounded values, then the calendar allocates actual slots',async()=>{
 const result=await extractPlan(prompt,async()=>({text:JSON.stringify({entries}),tokens:10}))
 const p={...empty(),items:[{...blank('Event','2030-02-05'),title:'Fixed',time:'10:00',private:true,duration:30}]}
 const turn=interpretPlan(prompt,result.reply,p,now)
 assert.deepEqual(turn.change.items.map(i=>[i.title,i.time,i.duration]),[['drawing','10:40',40],['writing','11:30',25]])
 assert.equal(p.items.length,1)
 assert.doesNotMatch(JSON.stringify(turn),/Fixed/)
 const revised=planningTurn('tomorrow 14-18',p,now,undefined,undefined,turn.agenda)
 assert.equal(revised.change.items[0].time,'14:00')
})
test('unverified times, omissions, unsafe operations and invented tasks never become proposals',()=>{
 for(const patch of [{title:'bike'},{day:'today'},{duration:'80 minutes'},{kind:'deadline'},{kind:'remove'},{kind:'unclear'},{save:true}])
  assert.throws(()=>interpretPlan(prompt,{entries:[{...first,...patch},second,free]},empty(),now))
 for(const rows of [[first,free],[first,second],[first,second,{...free,range:'10-14'}],[first,first,second,free]])
  assert.throws(()=>interpretPlan(prompt,{entries:rows},empty(),now))
 for(const suffix of [' I am busy from 11 to 12',' my password',' without memory',' do not schedule',' and remove plans'])
  assert.equal(canInterpret(prompt+suffix),false)
})
test('long inputs are not silently truncated or partly applied after provider failure',async()=>{
 const long=(prompt+' ').repeat(33)
 assert.equal(fragments(long).join(''),long)
 let calls=0
 await assert.rejects(extractPlan(long,async()=>({text:++calls===1?JSON.stringify({entries}):'{}',tokens:1})))
 assert.equal(calls,2)
 await assert.rejects(extractPlan(long,()=>assert.fail('unexpected paid call'),true))
})
test('a calendar request, a move and a budget question share one review without guessing a fuel price',()=>{
 const study={...blank('Study','2030-02-05'),title:'Spanish',time:'15:00'}
 const p={...empty(),income:80000,reserve:25000,items:[study]}
 const line='Przenieś jutrzejszą naukę na piątek, bo jadę w góry, otwórz mi kalendarz i sprawdź jeszcze, czy wystarczy mi pieniędzy na paliwo.'
 const result=bundle(line,p,now)
 assert.equal(result.view.target,'Calendar')
 assert.match(result.reply.text,/550.*koszt/s)
 assert.equal(result.reply.change.items[0].id,study.id)
 assert.equal(result.reply.change.items[0].date,'2030-02-08')
 assert.equal(p.items[0].date,'2030-02-05')
 assert.ok(!bundle(line,{...p,items:[study,{...study,title:'Maths'}]},now).reply.change)
})
test('an exam choice and a later start change only the named day',()=>{
 const a=planningTurn('Pomóż zaplanować projekt Balon. Jutro kosz, pojutrze liny, kolejnego dnia palnik. Do końca tygodnia muszę uczyć się fizyki bo mam egzamin 19 lutego a nie 23 lutego. Codziennie od 9 do 19.',empty(),now)
 assert.ok(a.pending)
 const b=planningTurn('23, a w piątek dopiero od 16',empty(),now,undefined,a.pending)
 assert.ok(b.change.items.some(i=>i.date==='2030-02-08'&&i.time==='16:00'))
 assert.ok(b.change.items.some(i=>i.date==='2030-02-05'&&i.time==='09:00'))
 assert.equal(b.change.items.at(-1).date,'2030-02-23')
})
