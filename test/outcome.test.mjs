import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {blank,dateKey,empty,planSchema,setBudget,shift} from '../shared/planner.ts'
import {approve} from '../shared/tasky.ts'
import {observeChanges} from '../shared/memory.ts'
import {describe,verify} from '../shared/outcome.ts'
import {createOperation} from '../shared/operation.ts'

const day=dateKey(),next=shift(day,1)
const item=(kind,title,rest={})=>({...blank(kind,rest.date||day),title,...rest})
const stored=(p,change)=>planSchema.parse(JSON.parse(JSON.stringify(observeChanges(p,approve(p,change)))))
const say=(p,change,after=stored(p,change),rest={})=>describe(verify(p,change,after),{pl:true,delivery:'open',...rest})

const laundry=item('Task','Pranie'),report=item('Task','Raport',{date:next,time:'10:00'}),goal=item('Goal','Rower',{date:next,value:80000,saved:10000})
const base=()=>({...empty(),items:[laundry,report,goal],memory:['Lubię jazz','Klara mieszka w Opolu'],memoryDates:['','']})

test('every kind of approved change is confirmed from the stored plan',()=>{
 const p=base(),parcel=item('Task','Wysłać paczkę',{date:next,time:'17:00',remind:true})
 const changes=[
  {items:[parcel]},{items:[{...laundry,checks:[day]}]},{items:[{...report,time:'12:00',duration:45}]},{items:[{...goal,saved:12480,deposits:[{date:day,amount:2480}]}]},
  {remove:report.id},{removals:[report.id,laundry.id]},{removeDay:{date:next,ids:[report.id]}},{memory:'Gram na flecie'},{facts:['Piję herbatę','Mam kota']},{forget:'Klara mieszka w Opolu'},{forget:'Lubię jazz',memory:'Lubię bluesa'},
  {budget:{income:150000,reserve:20000},budgetDate:day},{groups:['Chór'],items:[item('Event','Próba',{date:next,time:'18:00',group:'Chór'})]},{rename:{from:'Work',to:'Studio'}},{travel:25,rest:10},{learn:true},{nudges:{mode:'off'}},
  {project:{kind:'Goal',title:'Remont',due:shift(day,30),steps:[report.id]}}
 ]
 for(const change of changes){
  const result=verify(p,change,stored(p,change))
  assert.equal(result.state,'verified',JSON.stringify(change).slice(0,120)+' '+JSON.stringify(result.missing.concat(result.unexpected)).slice(0,300))
  assert.ok(result.met.length>0)
  // The same check against the untouched plan must never pass.
  assert.equal(verify(p,change,p).state,'failed',JSON.stringify(change).slice(0,120))
 }
})
test('a single lost field, entry or note is found',()=>{
 const p=base(),parcel=item('Task','Paczka',{date:next,time:'17:00',remind:true}),change={items:[{...laundry,checks:[day]},parcel],memory:'Gram na flecie'},full=stored(p,change)
 const lose=edit=>verify(p,change,{...full,items:full.items.map(edit).filter(Boolean)})
 for(const [name,edit] of [['reminder',i=>i.id===parcel.id?{...i,remind:false}:i],['hour',i=>i.id===parcel.id?{...i,time:'07:00'}:i],['entry',i=>i.id===parcel.id?undefined:i],['done mark',i=>i.id===laundry.id?{...i,checks:[]}:i]]){
  const r=lose(edit)
  assert.equal(r.state,'partial',name)
  assert.equal(r.missing.length,1,name)
  assert.doesNotMatch(describe(r,{pl:true,delivery:'open'}),/^Zapis|Plan zapisany/)
 }
 assert.equal(verify(p,change,{...full,memory:p.memory,memoryDates:p.memoryDates}).state,'partial')
 const twice=verify(p,change,{...full,items:[...full.items,{...parcel,id:randomUUID()}]})
 assert.equal(twice.unexpected.length,1)
 assert.notEqual(twice.state,'verified')
})
test('a change that nobody approved is reported',()=>{
 const p=base(),change={items:[{...laundry,checks:[day]}]},full=stored(p,change)
 for(const after of [{...full,items:full.items.filter(i=>i.id!==goal.id)},{...full,items:full.items.map(i=>i.id===report.id?{...i,title:'Inny'}:i)},{...full,memory:[],memoryDates:[]},setBudget(full,day,{income:1})]){
  const r=verify(p,change,after)
  assert.ok(r.unexpected.length>0)
  assert.notEqual(r.state,'verified')
 }
})
test('confirmations state facts in a friendly way',()=>{
 const p=base(),parcel=item('Task','Wysłać paczkę',{date:next,time:'17:00',remind:true})
 const both=say(p,{items:[{...laundry,checks:[day]},parcel]})
 assert.match(both,/Pranie.*wykonane/)
 assert.match(both,/Wysłać paczkę.*17:00.*przypomnienie/)
 const plain=say(p,{items:[{...parcel,remind:false}]})
 assert.match(plain,/bez przypomnienia/i)
 assert.doesNotMatch(plain,/przypomnienie włączone/)
 assert.match(say(p,{remove:report.id}),/Raport.*usunię/)
 for(const text of [both,plain])assert.doesNotMatch(text,/verified|partial|warunek|operacj|id\b|\[|\{/i)
 // A private title stays out of the chat.
 assert.doesNotMatch(say({...p,health:true},{grantHealth:true,items:[item('Medication','Sekretna nazwa',{date:next,time:'08:00',remind:true,private:true,duration:1})]}),/Sekretna/)
 const en=describe(verify(p,{items:[parcel]},stored(p,{items:[parcel]})),{pl:false,delivery:'open'})
 assert.match(en,/reminder/i)
})
test('what is known about a reminder is never more than the channel shows',()=>{
 const p=base(),change={items:[item('Task','Paczka',{date:next,time:'17:00',remind:true})]}
 const text=delivery=>say(p,change,undefined,{delivery})
 assert.match(text('push'),/zaplanowan/)
 assert.match(text('email'),/e-mail/i)
 assert.match(text('open'),/otwart/)
 assert.match(text('unknown'),/nie mam potwierdzenia/i)
 for(const delivery of ['push','email','open','unknown','native'])assert.doesNotMatch(text(delivery),/dostarczon|wysłan/i)
})
test('partial and failed results are told as such',()=>{
 const p=base(),change={items:[{...laundry,checks:[day]},item('Task','Paczka',{date:next,time:'17:00'})]},full=stored(p,change)
 const part=describe(verify(p,change,{...full,items:full.items.filter(i=>i.title!=='Paczka')}),{pl:true,delivery:'open'})
 assert.match(part,/Pranie/);assert.match(part,/nie.*Paczka|Paczka.*nie/is)
 assert.match(describe(verify(p,change,p),{pl:true,delivery:'open'}),/Niczego nie zapisałem/)
})
test('an operation walks through its states and is carried out once',()=>{
 const op=createOperation(),seen=[]
 op.subscribe(s=>seen.push(s))
 assert.equal(op.state,'proposed')
 op.present();assert.equal(op.state,'awaiting')
 assert.equal(op.stored(),false,'nothing can be stored before approval')
 assert.equal(op.approve(),true)
 assert.equal(op.approve(),false,'a second click does nothing')
 assert.equal(op.start(),true)
 assert.equal(op.start(),false)
 op.stored();op.settle('verified')
 assert.deepEqual(seen,['awaiting','approved','executing','stored','verified'])
 assert.equal(op.approve(),false,'a finished operation cannot run again')
 const part=createOperation();part.present();part.approve();part.start();part.stored();part.settle('partial')
 assert.equal(part.state,'partial');assert.equal(part.approve(),false)
 const failed=createOperation();failed.present();failed.approve();failed.start();failed.fail()
 assert.equal(failed.state,'failed');assert.equal(failed.approve(),true,'a failed one may be tried again')
 const dropped=createOperation();dropped.present();dropped.discard()
 assert.equal(dropped.approve(),false)
})
