import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,dateKey,empty,shift} from '../shared/planner.ts'
import {approve} from '../shared/tasky.ts'
import {combineDraft,draftFits,planChanged,settleReply} from '../shared/draft.ts'
import {decodeTurn,turnInput} from '../server/brain.mjs'

const now=new Date('2031-02-03T14:20'),day=dateKey(now),next=shift(day,1)
const decode=(p,actions,draft=[],text='OK')=>decodeTurn([text,...actions],p,now,day,true,draft)
const seeded=(...items)=>({...empty(),items})

test('a target chosen from an incomplete name is always pointed out',()=>{
 const p=seeded({...blank('Task',next),title:'Raport roczny'})
 for(const action of [['remove','Raport'],['move','Raport',shift(day,3)],['edit','raport',{minutes:50}],['done','Raport']])
  assert.match(decode(p,[action]).text,/„Raport” · wybieram „Raport roczny”|„raport” · wybieram „Raport roczny”/,action[0])
 assert.doesNotMatch(decode(p,[['remove','raport roczny']]).text,/wybieram/)
 assert.throws(()=>decode(p,[['remove','Raport miesięczny']]),e=>e.reason==='missing')
 assert.throws(()=>decode(seeded(...['Obiad firmowy','Obiad rodzinny'].map(title=>({...blank('Expense',day),title,value:100}))),[['remove','Obiad']]),e=>e.reason==='ambiguous')
 const near=seeded({...blank('Expense',day),title:'Spacer',value:100},{...blank('Habit',day),title:'Spacer z psem',time:'18:00'},{...blank('Event',next),title:'Wizyta',private:true},{...blank('Event',next),title:'Wizyta babci'})
 // An entry on another day is a question, not a target.
 assert.throws(()=>decode(near,[['move','Wizyta babci',null,'10:00','2031-03-01']]),e=>e.reason==='elsewhere')
 for(const bad of [['done','Spacer',day],['remove','Wizyta']])assert.throws(()=>decode(near,[bad]),e=>e.reason==='missing',bad.join())
 // A withheld title is a placeholder, never a name to search for.
 assert.throws(()=>decode(p,[['move','Private entry',next]]),e=>e.reason==='missing'&&!e.hint(true).includes('Private entry'))
})

test('moving today leaves entries that have already started',()=>{
 const p=seeded({...blank('Event',day),title:'Wykład',time:'08:00',duration:60},{...blank('Event',day),title:'Narada',time:'14:00',duration:60},{...blank('Task',day),title:'Zakupy',time:'17:00'},{...blank('Task',day),title:'Bieganie',time:'19:00'})
 const r=decode(p,[['shift',day,60]])
 assert.deepEqual(r.change.items.map(i=>[i.title,i.time]),[['Zakupy','18:00'],['Bieganie','20:00']])
 assert.match(r.text,/Bez zmian: .*Wykład.*Narada/)
 assert.throws(()=>decode(p,[['shift',day,-240]]),e=>e.reason==='past')
 // An explicit start includes them.
 assert.equal(decode(p,[['shift',day,120,{start:'08:00'}]]).change.items.length,4)
})

test('undo is never mixed with a new change',()=>{
 assert.throws(()=>decode(empty(),[['undo'],['Task','Nowe',next]]),e=>e.reason==='contradiction')
 assert.equal(decode(empty(),[['undo'],['theme','dark']]).views.length,2)
})

test('a correction reports every replaced part of the draft',()=>{
 const p=empty(),coffee=['Expense','Kawa',day,null,null,null,3]
 const two=decode(p,[coffee,coffee]).change
 const kept=combineDraft(two,decode(p,[['Expense','Kawa',day,null,null,null,4]],two.items),true)
 assert.deepEqual(kept.change.items.map(i=>i.value).sort(),[300,400])
 const one=combineDraft(two,{change:{items:[{...two.items[0],value:400}]}},true)
 assert.equal(one.change.items.length,1)
 assert.match(one.notes.join(),/Nie ma już w szkicu: „Kawa”/)
 const months=combineDraft(decode(p,[['budget',1000]]).change,decode(p,[['budget',900,'income','2031-04-01']]),true)
 assert.match(months.notes.join(),/2031-02/)
 const facts=combineDraft(decode(p,[['remember','Lubię góry']]).change,decode(p,[['remember','Mój rower stoi w piwnicy']]),true)
 assert.deepEqual([...facts.change.facts||[],facts.change.memory].filter(Boolean).sort(),['Lubię góry','Mój rower stoi w piwnicy'])
 const corrected=combineDraft(decode(p,[['remember','Mieszkam w Toruniu']]).change,decode(p,[['remember','Mieszkam w Lublinie']]),true)
 assert.equal(corrected.change.memory,'Mieszkam w Lublinie')
 assert.equal(corrected.change.facts,undefined)
})

test('discarding without a draft does not claim that one existed',()=>{
 const reply=decode(empty(),[['cancel']])
 assert.match(settleReply(undefined,reply,true).text,/Nie ma otwartego szkicu/)
 assert.match(settleReply({items:[blank()]},reply,true).text,/Odrzuciłem szkic/)
})

test('a removal prepared for a whole day is refused once that day has changed',()=>{
 const p=seeded({...blank('Task',next),title:'A'}),change=decode(p,[['removeDay',next]]).change
 const later={...p,items:[...p.items,{...blank('Task',next),title:'B'}]}
 // The merge ignores an outdated list, so accepting it would report a removal that never happened.
 assert.equal(approve(later,change).items.length,2)
 assert.equal(draftFits(change,p,later),false)
 assert.equal(planChanged(later,approve(later,change)),false)
 assert.equal(planChanged(p,approve(p,change)),true)
 assert.equal(draftFits(change,p,{...p,rest:5}),true)
})

test('one bad action among many leaves nothing behind',()=>{
 const p=seeded({...blank('Goal',next),title:'Rower',value:10000,saved:500})
 p.memory=['Lubię herbatę']
 const good=[['Task','A',next],['deposit','Rower',10],['budget',500],['remember','Lubię kawę'],['theme','dark'],['group','Nowa']]
 for(const bad of [['deposit','Rower',-5],['remove','Nieistniejący wpis'],['open','Nowhere'],['read','finance'],['approve'],['edit','Rower',{saved:9}],['forget','Nieznana notatka']])
  for(const at of [0,3,6]){
   const list=good.slice();list.splice(at,0,bad)
   assert.throws(()=>decode(p,list),JSON.stringify(bad))
  }
 assert.deepEqual([p.items.length,p.items[0].saved,p.memory.length,p.groups.length],[1,500,1,5])
})

test('names of open windows do not carry private titles',()=>{
 const p=empty();p.groups.push('Terapia par')
 for(const view of ['Edytuj „Wizyta u onkologa”','Terapia par'])assert.doesNotMatch(JSON.stringify({...turnInput(p,{prompt:'hej',view},now),request:''}),/onkolog|Terapia/)
 assert.equal(turnInput(p,{prompt:'hej',view:'Kalendarz'},now).view,'Kalendarz')
})

test('an entry that already exists is reported even when the answer claims a new save',()=>{
 const p=seeded({...blank('Task',next),title:'Pranie',time:'09:00'})
 for(const claim of ['Dodałem.','I have added it.','Gotowe.']){
  const r=decode(p,[['Task','Pranie',next,'09:00']],[],claim)
  assert.equal(r.change,undefined)
  assert.match(r.text,/^Już zapisane, bez powielania: „Pranie”/)
  assert.doesNotMatch(r.said,/Dodałem|added|Gotowe/)
 }
})
