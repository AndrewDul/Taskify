import test from 'node:test'
import assert from 'node:assert/strict'
import {nextAlerts,dateKey,shift,empty,blank,planSchema} from '../shared/planner.ts'
import {review,progressCommand,progress} from '../shared/coach.ts'
import {approve,modelInput,talk} from '../shared/tasky.ts'
import {balance,dueCheck,logCheck,support} from '../shared/wellbeing.ts'
import {recallAnswer,lookup} from '../shared/recall.ts'
import {searchMemory,sessionLength,remember} from '../shared/memory.ts'
import {pace} from '../shared/day.ts'
const today=dateKey(),tomorrow=shift(today,1)
const study={...blank('Study',tomorrow,'University'),title:'Nauka ROS',time:'14:00',duration:90}
const another=patch=>({...study,id:crypto.randomUUID(),...patch})
test('partial check-ins ignore missing scales and use calendar boundaries',()=>{
 let p=logCheck(empty(),{energy:9},new Date('2025-12-31T10:00'))
 p=logCheck(p,{energy:1},new Date('2026-01-02T10:00'))
 p=logCheck(p,{energy:3,frustrated:9},new Date('2026-01-02T17:00'))
 p=planSchema.parse(p)
 for(const period of ['Day','Month','Year']){
  const {averages}=balance(p,'2026-01-02',period)
  assert.deepEqual(averages,[{key:'energy',mean:2,count:2},{key:'frustrated',mean:9,count:1}])
 }
 assert.equal(balance(p,'2026-01-02','Week').entries.length,3)
 assert.equal(dueCheck(p,'2026-01-02'),false)
 assert.equal(dueCheck(p,'2026-01-03'),true)
 assert.equal(dueCheck({...p,muteCheck:true}),false)
 assert.equal(dueCheck({...p,skipCheck:today}),false)
 for(const invalid of [{},{mood:0},{tired:-1},{sad:11},{sleep:3.5}])assert.equal(planSchema.safeParse(logCheck(p,invalid)).success,false)
 assert.equal(pace({angry:8}),10)
 assert.equal(pace({happy:5}),25)
 assert.match(support({frustrated:10},true),/trudny/)
 assert.doesNotMatch(modelInput(p,'next',[]),/checkins|frustrated|energy/)
})
test('search is account scoped, bilingual and respects numbered project names',()=>{
 const p={...empty(),memory:['Wolę naukę wieczorem','Decisions · ROS\nMap'],openTopics:['Nauka Pythona'],projects:[{title:'ROS 2',steps:[],due:today,kind:'Goal'}]}
 assert.deepEqual(searchMemory(p,'study evening'),[p.memory[0]])
 assert.deepEqual(searchMemory(p,'ROS 2'),['ROS 2'])
 assert.match(recallAnswer(p,lookup('Znajdź w pamięci naukę')),/Pythona/)
 assert.deepEqual(searchMemory({...p,memory:[]},'evening'),[])
 assert.deepEqual(searchMemory(empty(),'ROS'),[])
})
test('review selects future sessions, saves only a confirmed rule and replaces it by subject',()=>{
 const p={...empty(),items:[study,another({title:'ROS 2'}),another({checks:[tomorrow]}),another({private:true}),another({repeat:'Weekly'})]}
 const start=review('Słuchaj, plan nie działa',p)
 assert.ok(start.next&&!start.next.ids)
 const detail=review('plan nauki ROS',p,start.next)
 assert.deepEqual(detail.next.ids,[study.id])
 const reply=review('Jestem zmęczony, chcę 20 minut',p,detail.next)
 assert.equal(reply.change.items[0].duration,20)
 assert.equal(p.memory.length,0)
 const updated=planSchema.parse(approve(p,reply.change))
 assert.deepEqual(updated.memory,['Sesje · ROS · 20 min'])
 assert.equal(sessionLength(updated,'ros'),20)
 assert.equal(sessionLength(updated,'ROS 2'),45)
 assert.equal(talk('Dodaj naukę ROS jutro o 09:00',updated).change.items[0].duration,20)
 assert.equal(talk('Dodaj naukę ROS jutro o 09:00 na 2 godziny',updated).change.items[0].duration,120)
 assert.doesNotMatch(modelInput(updated,'study ROS 2',[]),/Sesje · ROS ·/)
 assert.deepEqual(remember(updated.memory,'Sessions · ROS · 30 min'),['Sessions · ROS · 30 min'])
 assert.equal(talk('Zaplanuj naukę ROS do '+shift(today,6),updated).change.items[0].duration,20)
 assert.equal(talk('Zaplanuj naukę ROS po 40 minut do '+shift(today,6),updated).change.items[0].duration,40)
 assert.equal(review('tylko dziś 30 minut',p,detail.next).change.memory,undefined)
 assert.equal(review('nie wiem',p,detail.next).change,undefined)
 assert.equal(review('wieczorem',p,detail.next).change.items[0].time,'17:00')
})
test('a group goal links to a task in a different area and stays quiet once completed',()=>{
 const p={...empty(),items:[study]}
 const draft=progressCommand('Dodaj cel Kurs w grupie Work do '+tomorrow,p)
 const goal={...draft.change.items[0],remind:true,time:'09:00'}
 assert.equal(goal.group,'Work')
 assert.ok(goal.objective)
 const updated=approve(p,{items:[goal]})
 const link=progressCommand('Powiąż zadanie Nauka ROS z celem Kurs',updated)
 assert.equal(goal.links,undefined)
 assert.deepEqual(link.change.items[0].links,[study.id])
 assert.equal(nextAlerts(updated)[0].title,'Kurs')
 assert.deepEqual(nextAlerts({...updated,items:[{...goal,checks:[tomorrow]}]}),[])
})
test('progress excludes private tasks and a transfer updates savings after approval',()=>{
 const goal={...blank('Goal',tomorrow),title:'Bike',value:10000}
 const p={...empty(),items:[goal,another({private:true,date:today}),another({date:today,checks:[today]})]}
 assert.match(progress(p,today,true),/Dziś · 1 \/ 1/)
 const draft=progressCommand('Wpłać 21,50 na cel Bike',p)
 assert.equal(goal.saved,0)
 const next=approve(p,draft.change)
 assert.match(progressCommand('Jak mi idzie z oszczędzaniem?',next).text,/21\.50/)
 assert.equal(progressCommand('Withdraw 22 from Bike',next).change,undefined)
 assert.equal(progressCommand('Wpłać 20 PLN na cel Bike',p).change,undefined)
})
