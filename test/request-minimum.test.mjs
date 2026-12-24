import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,dateKey,empty,shift} from '../shared/planner.ts'
import {approve} from '../shared/tasky.ts'
import {readData,turnInput} from '../server/context.mjs'
import {decodeTurn} from '../server/turn.mjs'
import {draftPayload,settleReply} from '../shared/draft.ts'
import {historyLines,recordSave,recordTurn} from '../shared/history.ts'

const now=new Date('2030-02-04T09:00'),day=dateKey(now),next=shift(day,1)
const wire=(p,body)=>{const i=turnInput(p,{history:[],...body},now);return {input:i,text:JSON.stringify({...i,request:''})}}
const decode=(p,actions,draft=[])=>decodeTurn(['OK',...actions],p,now,day,true,draft)
const seeded=(...items)=>({...empty(),items})

test('a greeting carries availability but no title, code, draft name or distant day',()=>{
 const p=seeded({...blank('Task',next),title:'Kod do garażu 4821',time:'10:00',duration:45},{...blank('Event','2030-07-10'),title:'Rozmowa o awansie',time:'12:00'})
 const draft=draftPayload({items:[{...blank('Event',shift(day,2)),title:'Wizyta u lekarza',time:'09:00'},{...blank('Expense',day),title:'Obiad firmowy',value:1000}]},p)
 const {input,text}=wire(p,{prompt:'hej',selected:'2030-07-10',draft})
 assert.doesNotMatch(text,/garaż|4821|awans|lekarz|Obiad|12:00|10\.00|1000/i)
 assert.deepEqual(input.busy,[[next,'10:00','10:45']])
 assert.deepEqual(input.draft.entries,[['#1','Event','2030-02-06','09:00',30],['#2','Expense','2030-02-04','',30]])
})

// The rule must not depend on known words, so the titles are random letters.
test('random titles never travel unless the message contains them',()=>{
 let seed=7
 const random=()=>(seed=seed*1103515245+12345>>>0)/4294967296
 const word=()=>Array.from({length:7},()=>'bdfgklmnprstwz'[Math.floor(random()*14)]+'aeiouy'[Math.floor(random()*6)]).join('').slice(0,9)
 for(let round=0;round<60;round++){
  const w=Array.from({length:11},word),p=seeded(
   {...blank('Task',next),title:w[0]+' '+w[1],time:'10:00'},{...blank('Event',shift(day,3)),title:w[2],time:'13:00'},{...blank('Habit',day),title:w[3],time:'20:00'},{...blank('Goal','2030-12-01'),title:w[4],value:100},{...blank('Expense',day),title:w[5],value:123},{...blank('Task',day),title:w[6],checks:[day]})
  p.groups.push(w[7]);p.memory=[w[8]+' '+w[9]];p.memoryDates=['']
  p.projects=[{kind:'Goal',title:w[10],due:shift(day,3),steps:[p.items[0].id]}]
  const draft=draftPayload({items:[{...blank('Task',next),title:'Szkic '+w[1]}],groups:[w[7]],memory:w[9]},p)
  for(const prompt of ['hej','Zaplanuj mi jutro dwie godziny nauki','What should I do now?',w[0]]){
   const {text}=wire(p,{prompt,draft})
   for(const x of w)assert.ok(!text.toLowerCase().includes(x.toLowerCase()),round+' '+prompt+' exposed '+x)
  }
  assert.ok(wire(p,{prompt:'Przełóż '+w[2]+' na 15'}).text.includes(w[2]))
  assert.ok(wire(p,{prompt:'Pokaż grupę '+w[7]}).input.groups.includes(w[7]))
 }
})

test('availability merges blocks, clips midnight and leaves private reminders out',()=>{
 const p=seeded({...blank('Event',day),title:'A',time:'10:00',duration:60},{...blank('Task',day),title:'B',time:'10:30',duration:90},{...blank('Event',day),title:'C',time:'23:30',duration:60},{...blank('Task',day),title:'Done',time:'15:00',checks:[day]},
  {...blank('Habit',day),title:'D',time:'07:00',duration:15,end:next},{...blank('Event',day),title:'Hidden',time:'17:00',private:true},{...blank('Alarm',next),title:'Wake',time:'06:00',duration:1,remind:true},{...blank('Event',shift(day,8)),title:'Later',time:'09:00'})
 assert.deepEqual(wire(p,{prompt:'hej'}).input.busy,[[day,'07:00','07:15'],[day,'10:00','12:00'],[day,'23:30','24:00'],[next,'00:00','00:30'],[next,'07:00','07:15']])
})

test('conflicts and duplicates are still found without any title in the request',()=>{
 const p=seeded({...blank('Event',next),title:'Rozmowa o awansie',time:'12:00',duration:60})
 const r=decode(p,[['Task','Lunch',next,'12:30',30]])
 assert.match(r.text,/nakładające się.*Rozmowa o awansie/)
 assert.doesNotMatch(r.said+r.memo,/awans/)
 assert.match(decode(p,[['Event','Rozmowa o awansie',next,'12:00',60]]).text,/Już zapisane/)
})

test('a draft can be corrected by number or name, and nothing in it is lost',()=>{
 const p=seeded({...blank('Event',next,'Work'),title:'Narada',time:'11:00',notes:'keep'})
 const first=decode(p,[['Event','Dentysta',next,'15:00',30],['Task','Pranie',next,'17:00',20],['move','Narada',null,'12:00']])
 const items=first.change.items,by=(r,title)=>r.change.items.find(i=>i.title===title)
 const apply=(...actions)=>decode(p,actions,items)
 assert.equal(by(apply(['move','#1',null,'16:30']),'Dentysta').time,'16:30')
 assert.equal(by(apply(['edit','#2',{minutes:45}]),'Pranie').duration,45)
 assert.deepEqual(apply(['remove','#2']).change.items.map(i=>i.title),['Dentysta','Narada'])
 assert.equal(by(apply(['move','#3',null,'13:00']),'Narada').notes,'keep')
 // New entries join the draft. Only an explicit cancel starts again.
 assert.deepEqual(apply(['Task','Zakupy',next,'18:00',20]).change.items.map(i=>i.title),['Dentysta','Pranie','Narada','Zakupy'])
 assert.deepEqual(apply(['Event','Dentysta',next,'16:00']).change.items.map(i=>[i.title,i.time]),[['Dentysta','16:00'],['Pranie','17:00'],['Narada','12:00']])
 assert.deepEqual(apply(['cancel'],['Task','Kino',next,'20:00',90]).change.items.map(i=>i.title),['Kino'])
 for(const bad of ['#0','#4','#x'])assert.throws(()=>apply(['move',bad,null,'10:00']),bad)
 const settled=settleReply(first.change,apply(['remove','#1'],['remove','#2'],['remove','#3']),true)
 assert.equal(settled.change,undefined)
 assert.equal(approve(p,apply(['move','#3',null,'14:00']).change).items.filter(i=>i.title==='Narada').length,1)
})

test('history keeps the last exchange whole and never repeats a title from the app',()=>{
 const p=seeded({...blank('Event',next),title:'Rozmowa o awansie',time:'12:00'})
 let turns=[]
 const step=(user,actions,text='OK',extra={})=>{const r={...decodeTurn([text,...actions],p,now,day,true),...extra},s=settleReply(undefined,r,true);turns=recordTurn(turns,user,s);return s}
 const saved=step('Jutro o 9 trening na basenie',[['Task','Trening na basenie',next,'09:00',60]])
 turns=recordSave(turns,saved.change)
 assert.match(historyLines(turns).join('\n'),/trening na basenie/)
 assert.match(historyLines(turns).at(-1),/saved: 1 entry \(2030-02-05 09:00\)/)
 step('Co mam jutro?',[],'O dwunastej Rozmowa o awansie.',{topics:['entries'],about:['the calendar']})
 assert.match(historyLines(turns).at(-1),/awans/)
 step('hej',[],'Cześć!')
 const lines=historyLines(turns).join('\n')
 assert.doesNotMatch(lines,/awans|basen/)
 assert.match(lines,/Co mam jutro\?/)
 assert.match(lines,/Earlier: an entry/)
 assert.match(lines,/Cześć!/)
})

test('a read is narrow, masks codes and cannot fish for unrelated notes',()=>{
 const p=seeded(...Array.from({length:60},(_,i)=>({...blank('Task',shift(day,i)),title:'Zadanie numer '+(i+1)+' kod 99'+(1000+i),time:'10:00'})))
 p.memory=['Alarm w domu: 4821#','Kontakt anna@example.org +48 600 700 800','Lubię pierogi z kapustą','Lubię pierogi z serem','Lubię pierogi ruskie','Rower stoi u Jana'];p.memoryDates=p.memory.map(()=>'')
 const read=(list,prompt='co mam jutro')=>readData(list,p,{prompt,history:[]},now)
 const week=read([['read','schedule',day,shift(day,6)]]).schedule
 assert.equal(week.length,7)
 assert.doesNotMatch(JSON.stringify(week),/99\d{4}/)
 assert.match(JSON.stringify(week),/Zadanie numer 3/)
 // A longer span answers with availability only.
 const month=read([['read','schedule',day,shift(day,30)]])
 assert.equal(month.schedule,undefined)
 assert.equal(month.busy.length,31)
 assert.doesNotMatch(JSON.stringify(month),/Zadanie/)
 assert.equal(read([['read','schedule',day,shift(day,40)]]),undefined)
 assert.equal(read([['read','finance'],['read','goals'],['read','schedule',day,day]]),undefined)
 // Search words that the conversation never used return very little.
 assert.ok(read([['read','notes','pierogi']],'hej').notes.length<=2)
 assert.equal(read([['read','notes','pierogi']],'jakie pierogi lubię?').notes.length,3)
 assert.ok(read([['read','entry','zadanie']],'hej').schedule.length<=2)
 for(const list of [[['read','notes','alarm kontakt dom']],[['read','groups'],['read','projects']]])assert.doesNotMatch(JSON.stringify(read(list,'alarm kontakt dom')),/4821|example\.org|600 700/)
})
