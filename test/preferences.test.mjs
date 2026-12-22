import {test} from 'node:test'
import assert from 'node:assert/strict'
import {blank,empty,planSchema,sample,shift} from '../shared/planner.ts'
import {approve,context,decode,merge,talk} from '../shared/tasky.ts'
import {observeChanges,patterns,setLearning,studyMinutes} from '../shared/memory.ts'
import {adjustments} from '../shared/feedback.ts'

const day='2026-12-21',now=new Date(day+'T08:00:00')
const ask=(p,s)=>talk(s,p,now)
test('an unclear complaint asks a question without changing preferences',()=>{
 for(const complaint of ['Nie podoba mi się to, jak planujesz','I don’t like the way you organise my day']){
  const plan=empty(),result=ask(plan,complaint)
  assert.equal(result.change,undefined)
  assert.equal(result.choices.length,3)
  for(const choice of result.choices)assert.ok(ask(plan,choice).change.memory)
  assert.deepEqual(plan.memory,[])
 }
})
test('feedback changes planning only after confirmation and replaces a conflicting preference',()=>{
 const original=sample(day)
 const draft=ask(original,'Denerwuje mnie, że proponujesz za dużo zadań na raz')
 assert.deepEqual(original.memory,[])
 assert.ok(ask(original,'Plan my day').change.items.length>1)
 const saved=approve(original,draft.change)
 assert.deepEqual(saved.memory,['Proponuj jedno zadanie naraz.'])
 assert.equal(ask(saved,'Plan my day').change.items.length,1)
 assert.equal(ask(saved,'Plan my day').change.items[0].priority,'High')
 assert.ok(context(saved,'Suggest a plan').preferences.includes(saved.memory[0]))
 const corrected=approve(saved,ask(saved,'Suggest multiple tasks').change)
 assert.equal(corrected.memory.length,1)
 assert.ok(ask(corrected,'Plan my day').change.items.length>1)
 assert.equal(ask(original,'Nie zapamiętuj tego, denerwują mnie długie odpowiedzi')?.change,undefined)
 assert.equal(ask(original,'Denerwuje mnie za dużo zadań związanych ze zdrowiem')?.change,undefined)
})
test('brief responses are actually shorter, can be corrected and do not hide a draft',()=>{
 const p=sample(day),short=approve(p,ask(p,'Denerwują mnie twoje długie odpowiedzi').change)
 assert.ok(ask(short,'Show today').text.length<ask(p,'Show today').text.length)
 assert.equal(ask(short,'Show all today').text,ask(p,'Show today').text)
 assert.equal(ask(short,'Plan my day').change.items.length,ask(p,'Plan my day').change.items.length)
 const detail=approve(short,ask(short,'Give me more detail').change)
 assert.equal(detail.memory.length,1)
 assert.equal(ask(detail,'Show today').text,ask(p,'Show today').text)
})
test('a conversation topic is saved on approval, can be forgotten and stays out of model context',()=>{
 const p=empty(),draft=ask(p,'Wróćmy później do wyboru walizki')
 assert.equal(p.openTopics,undefined)
 const saved=planSchema.parse(approve(p,draft.change))
 assert.match(ask(saved,'O czym rozmawialiśmy?').text,/wyboru walizki/)
 assert.equal(ask(saved,'Do czego wrócić?').text,'wyboru walizki')
 assert.equal(ask(saved,'Wróćmy do wyboru walizki').change,undefined)
 assert.doesNotMatch(JSON.stringify(context(saved)),/walizki/)
 assert.doesNotMatch(ask({...saved,openTopics:[]},'Co ustaliliśmy?').text,/walizki/)
 assert.equal(ask(saved,'Let’s revisit my password').change,undefined)
 assert.equal(ask(saved,'Let’s revisit my trip').change.topic,'my trip')
})
test('no account quota on approved notes and only a small relevant selection is sent to a model',()=>{
 const memory=Array.from({length:650},(_,n)=>'Note '+n)
 const p=planSchema.parse({...empty(),memory})
 assert.equal(p.memory.length,650)
 assert.equal(context(p,'Note').preferences.length,5)
})
test('model suggestions are limited to reviewed planning options, never arbitrary new memory',()=>{
 const result={text:'Would you like that?',adjustment:'brief'}
 const draft=decode(JSON.stringify(result),'This is a bit too verbose.')
 assert.equal(draft.change.memory,adjustments.brief[2])
 assert.throws(()=>decode(JSON.stringify({...result,adjustment:'some raw data'}),'Please remember'))
 assert.throws(()=>decode(JSON.stringify({...result,groups:['Test']}),'Feedback'))
 assert.throws(()=>decode(JSON.stringify(result),'My password'))
 assert.equal(decode(JSON.stringify({text:'OK',memory:'save me'})).change,undefined)
})
test('optional task observations exclude private activities and can be fully erased',()=>{
 const task={...blank('Task',day),title:'Write report'}
 const hidden={...blank('Study',day),title:'Private task',private:true}
 const sensitive={...blank('Task',day),title:'Doctor appointment'}
 const p={...empty(),items:[task,hidden,sensitive]}
 const tomorrow=shift(day,1)
 const update=(plan,items)=>observeChanges(plan,merge(plan,{items}),now)
 const moved=p.items.map(i=>({...i,date:tomorrow}))
 assert.ok(update(p,moved).items.every(i=>!i.pattern))
 const first=update(setLearning(p,true),moved)
 assert.equal(first.items[0].pattern.moved,1)
 assert.ok(first.items.slice(1).every(i=>!i.pattern))
 const second=update(first,[{...first.items[0],date:shift(day,2)}])
 assert.equal(patterns(second,day).delayed.id,task.id)
 assert.match(ask(second,'Co odkładam?').text,/Write report/)
 const off=setLearning(second,false)
 assert.ok(off.items.every(i=>!i.pattern))
 assert.equal(off.items.length,3)
 assert.equal(patterns(off,day).delayed,undefined)
})
test('completion time is distinct from actual duration, and study defaults respect explicit instructions',()=>{
 const p=setLearning({...empty(),items:[20,35,80].map(n=>({...blank('Study',day),title:'Study '+n}))},true)
 const marked=observeChanges(p,{...p,items:p.items.map(i=>({...i,checks:[day]}))},now)
 assert.equal(patterns(marked,day).leading,'morning')
 assert.equal(patterns(marked,day).typical,undefined)
 const measured=planSchema.parse(observeChanges(marked,{...marked,items:marked.items.map((i,n)=>({...i,pattern:{...i.pattern,actual:[20,35,80][n]}}))},now))
 assert.equal(studyMinutes(measured),35)
 const request='Zaplanuj naukę ROS do 2026-12-24'
 assert.equal(ask(measured,request).change.items[0].duration,35)
 const short=approve(measured,ask(measured,'Your study sessions are too long').change)
 assert.equal(ask(short,request).change.items[0].duration,25)
 assert.equal(ask(short,request+' po 60 min').change.items[0].duration,60)
 const reopened=observeChanges(measured,{...measured,items:measured.items.map(i=>({...i,checks:[]}))},now)
 assert.ok(reopened.items.every(i=>!i.pattern))
})
