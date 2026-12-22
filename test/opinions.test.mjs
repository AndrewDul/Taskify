import test from 'node:test'
import assert from 'node:assert/strict'
import {knowledge} from '../shared/knowledge.ts'
import {empty,blank,planSchema} from '../shared/planner.ts'
import {approve} from '../shared/tasky.ts'
const ask=(p,s)=>knowledge(s,p)
const agree=(p,s)=>planSchema.parse(JSON.parse(JSON.stringify(approve(p,ask(p,s).change))))
test('approved changes to one interest survive reload without altering other interests',()=>{
 const p=agree(agree({...empty(),past:[]},'Uwielbiam makowiec'),'I enjoy cycling')
 assert.match(ask(p,'co uwielbiam?').text,/makowiec/)
 const next=agree(p,'I no longer like cycling')
 assert.doesNotMatch(ask(next,'co lubię?').text,/cycling/)
 assert.match(ask(next,'What do I dislike?').text,/cycling/)
 assert.match(ask(next,'Co kiedyś lubiłem?').text,/enjoy cycling/)
 assert.equal(p.past.length,0)
 const cleared=approve(next,{forget:next.memory.at(-1)})
 assert.equal(cleared.past.length,0)
 assert.doesNotMatch(ask(cleared,'What do I dislike?').text,/cycling/)
})
test('negation, uncertainty, stale notes and explicit privacy choices',()=>{
 const saved=agree(empty(),'Uwielbiam kompot')
 const now=agree(saved,'Już nie lubię kompotu')
 assert.equal(now.past,undefined)
 assert.equal(now.memory.length,1)
 for(const msg of ['Uwielbiam rower ale nie lubie roweru','Uwielbiam rower albo rolki','I love passwords','do not save I like tea'])
  assert.ok(!ask(saved,msg)?.change)
 const stale={...saved,memoryDates:['2020-01-01']}
 assert.match(ask(stale,'co lubie?').text,/potwierdzenia/)
 assert.doesNotMatch(ask(empty(),'co lubie?').text,/kompot/)
})
test('a deadline follows the current calendar and excludes deleted and private events',()=>{
 const event={...blank('Event','2099-04-12'),title:'Assessment · Painting'}
 const p={...empty(),items:[event,{...event,private:true,title:'Exam · Hidden'}]}
 assert.match(ask(p,'Kiedy mam zaliczenie?').text,/2099-04-12/)
 assert.doesNotMatch(ask(p,'When is my exam?').text,/Hidden/)
 assert.equal(ask(empty(),'Kiedy mam zaliczenie?'),undefined)
})
