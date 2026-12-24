import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,dateKey,empty,planSchema,shift} from '../shared/planner.ts'
import {approve} from '../shared/tasky.ts'
import {combineDraft,draftFits,falseClaim,honestText} from '../shared/draft.ts'
import {decodeTurn} from '../server/brain.mjs'

const now=new Date('2031-02-03T05:30'),day=dateKey(now),next=shift(day,1)
const decode=(p,actions,{at=now,draft=[],text='OK',pl=true}={})=>decodeTurn([text,...actions],p,at,dateKey(at),pl,draft)
const rows=items=>items.map(i=>[i.title,i.date.slice(8),i.time,i.duration])
const saved=(p,change)=>planSchema.parse(JSON.parse(JSON.stringify(approve(p,change))))

test('a full day keeps every activity and still asks about the unclear one',()=>{
 const actions=[['Alarm','Pobudka',day,'08:00'],['Task','Dojazd na uczelnię',day,'08:40',20],['Event','Wykłady',day,'after',300,'University'],['Study','ROS2 w bibliotece',day,'after',360],
  ['Task','Powrót do domu',day,'after',20],['Task','Obiad',day,'after',30],['Medication',null,day,null],['Task','Sen',day,'11:30',10]]
 const r=decode(empty(),actions,{text:'Oto plan. O której przypomnieć o tabletkach?'})
 assert.match(r.text,/O której przypomnieć o tabletkach\?/)
 assert.match(r.text,/Podaj dokładną godzinę przypomnienia/)
 assert.match(r.text,/„Sen” 11:30 .*23:30\?/)
 const plan=saved(empty(),r.change)
 assert.deepEqual(rows(plan.items),[['Pobudka','03','08:00',1],['Dojazd na uczelnię','03','08:40',20],['Wykłady','03','09:00',300],['ROS2 w bibliotece','03','14:00',360],['Powrót do domu','03','20:00',20],['Obiad','03','20:20',30],['Sen','03','11:30',10]])
 assert.equal(plan.health,false)
})

test('an existing wake-up is reused and does not block the rest of the day',()=>{
 for(const repeat of ['Once','Daily']){
  const p=empty()
  p.items.push({...blank('Alarm',day),title:'Wake up',time:'08:00',duration:1,remind:true,repeat})
  const r=decode(p,[['Alarm','Pobudka',day,'08:00'],['Task','Kawa',day,'after',15],['Event','Zajęcia',day,'09:00',60,'University']])
  assert.match(r.text,/Już zapisane, bez powielania: „Wake up”/)
  const plan=saved(p,r.change)
  assert.equal(plan.items.filter(i=>i.kind==='Alarm').length,1)
  assert.equal(plan.items.find(i=>i.title==='Kawa').time,'08:05')
 }
 const p=empty()
 p.items.push({...blank('Alarm',day),title:'Wake up',time:'07:00',duration:1,remind:true})
 assert.match(decode(p,[['Alarm','Pobudka',day,'08:00']]).text,/Tego dnia masz już: „Wake up” .*07:00/)
 const only=decode(p,[['Alarm','Pobudka',day,'07:00']])
 assert.equal(only.change,undefined)
 assert.match(only.text,/Już zapisane/)
})

test('a partly past day keeps later entries and names the missed alarm',()=>{
 const at=new Date('2031-02-03T10:15')
 const r=decode(empty(),[['Alarm','Pobudka',day,'08:00'],['Event','Wykład',day,'12:00',60,'University'],['Medication',null,day,'09:00'],['Medication',null,day,'20:00']],{at})
 assert.match(r.text,/„Pobudka” 08:00 · ta godzina już minęła/)
 assert.match(r.text,/Przypomnienie 09:00 · ta godzina już minęła/)
 assert.deepEqual(r.change.items.map(i=>i.time),['12:00','20:00'])
 assert.throws(()=>decode(empty(),[['Alarm','Pobudka',day,'08:00']],{at}),/Invalid/)
 const overnight=decode(empty(),[['Event','Koncert',day,'22:30',120],['Task','Powrót',day,'after',30]])
 assert.deepEqual(rows(overnight.change.items)[1],['Powrót','04','00:30',30])
})

test('a correction keeps ids, omitted fields and the saved original',()=>{
 const p=empty()
 p.items.push({...blank('Event',next,'Work'),title:'Dentist',time:'14:00',duration:45,notes:'Room 4'})
 const first=decode(p,[['move','Dentist',null,'15:00']]).change.items
 // By moving again, by editing, or by repeating the whole entry.
 for(const again of [['move','Dentist',null,'16:30'],['edit','Dentist',{time:'16:30'}],['Event','Dentist',next,'16:30']]){
  const fixed=decode(p,[again],{draft:first})
  const plan=saved(p,combineDraft({items:first},fixed,true).change)
  assert.deepEqual(plan.items.map(i=>[i.id,i.time,i.duration,i.group,i.notes]),[[p.items[0].id,'16:30',45,'Work','Room 4']],again[0])
 }
 const long=decode(empty(),[['Task','Report',next,'10:00',90,'Work',null,null,'High']]).change.items
 const later=decode(empty(),[['Task','Report',next,'11:00']],{draft:long}).change.items[0]
 assert.deepEqual([later.id,later.time,later.duration,later.group,later.priority],[long[0].id,'11:00',90,'Work','High'])
})

test('nothing leaves a draft silently',()=>{
 const p=empty()
 const items=[...decode(p,[['Task','Pranie',day,'18:00',30],['Task','Spacer',day,'19:00',30]]).change.items,{...blank('Medication',day,'Health'),title:'Tabletka',time:'20:00',duration:1,remind:true,private:true}]
 const previous={items,grantHealth:true},open=items.slice(0,2)
 const rewrite=combineDraft(previous,decode(p,[['Task','Spacer',day,'19:30']],{draft:open}),true)
 assert.deepEqual(rewrite.change.items.map(i=>[i.title,i.time]),[['Pranie','18:00'],['Spacer','19:30'],['Tabletka','20:00']])
 // A replaced list, if one ever arrives, names what it leaves out.
 const replaced=combineDraft(previous,{change:{items:[open[1]]}},true)
 assert.deepEqual(replaced.change.items.map(i=>i.title),['Spacer','Tabletka'])
 assert.match(replaced.notes.join(),/„Pranie” 18:00/)
 assert.match(rewrite.notes.join(),/Prywatne przypomnienie/)
 assert.doesNotMatch(rewrite.notes.join(),/Tabletka/)
 const added=combineDraft(previous,decode(p,[['keep'],['Task','Zakupy',day,'20:30',20]],{draft:open}),true)
 assert.deepEqual(added.change.items.map(i=>i.title),['Pranie','Spacer','Zakupy','Tabletka'])
 assert.doesNotMatch(added.notes.join(),/Nie ma już/)
 const money=combineDraft(previous,decode(p,[['budget',1200]],{draft:open}),true)
 assert.equal(money.change.items.length,3)
 assert.equal(money.change.budget.income,120000)
 const gone=combineDraft(previous,decode(p,[['remove','Pranie']],{draft:open}),true)
 assert.deepEqual(gone.change.items.map(i=>i.title),['Spacer','Tabletka'])
 const quiet=combineDraft(previous,decode(p,[['cancel','private'],['keep'],['Task','Obiad',day,'13:00']],{draft:open}),true)
 assert.ok(!quiet.change.items.some(i=>i.private))
 assert.equal(quiet.change.grantHealth,undefined)
 const fresh=combineDraft(previous,decode(p,[['cancel'],['Task','Kino',day,'19:00']],{draft:open}),true)
 assert.deepEqual(fresh.change.items.map(i=>i.title),['Kino'])
 const last=decode(p,[['remove','Pranie']],{draft:[items[0]]})
 assert.equal(combineDraft({items:[items[0]]},last,true).change,undefined)
})

test('similar titles need a date, a series is never moved by accident, and private entries stay out',()=>{
 const p=empty()
 p.items.push({...blank('Event',day),title:'Trening',time:'17:00'},{...blank('Event',next),title:'Trening',time:'18:00'},
  {...blank('Habit',day),title:'Czytanie',time:'21:00'},{...blank('Event',day),title:'Sekret',time:'12:00',private:true})
 assert.throws(()=>decode(p,[['move','Trening',null,'19:00']]),e=>e.reason==='ambiguous'&&/17:00.*18:00/.test(e.hint(true)))
 assert.equal(decode(p,[['move','Trening',null,'19:00',next]]).change.items[0].id,p.items[1].id)
 assert.throws(()=>decode(p,[['move','Czytanie',next]]))
 const series=decode(p,[['edit','Czytanie',{time:'20:00'}]])
 assert.match(series.text,/całej serii/)
 assert.throws(()=>decode(p,[['remove','Sekret']]),e=>e.reason==='missing')
 assert.equal(decode(p,[['done','treningu',day]]).change.items[0].checks[0],day)
 assert.throws(()=>decode(p,[['edit','Czytanie',{unknown:1}]]))
})

test('a whole day moves together, except what the user keeps',()=>{
 const p=empty()
 p.items.push({...blank('Event',day),title:'Lekarz rodzinny',time:'09:00'},{...blank('Task',day),title:'Raport',time:'10:00',duration:60},{...blank('Study',day,'University'),title:'Analiza',time:'22:30',duration:60},
  {...blank('Alarm',day),title:'Wake up',time:'07:00',duration:1,remind:true},{...blank('Task',day),title:'Bez godziny'})
 const later=decode(p,[['shift',day,120,{except:['lekarza']}]])
 const plan=saved(p,later.change)
 const at=title=>{const i=plan.items.find(i=>i.title===title);return [i.date.slice(8),i.time]}
 assert.deepEqual(at('Lekarz rodzinny'),['03','09:00'])
 assert.deepEqual(at('Raport'),['03','12:00'])
 assert.deepEqual(at('Analiza'),['04','00:30'])
 assert.match(later.text,/Bez zmian: .*Lekarz rodzinny.*Wake up|Bez zmian: .*Wake up.*Lekarz rodzinny/)
 const study=saved(p,decode(p,[['shift',day,0,{to:'2031-02-07',only:['Study']}]]).change)
 assert.deepEqual(study.items.filter(i=>i.date==='2031-02-07').map(i=>i.title),['Analiza'])
 assert.throws(()=>decode(p,[['shift',day,60,{except:['Nieznane spotkanie']}]]),e=>e.reason==='missing')
 assert.throws(()=>decode(p,[['shift',day,0,{to:'2031-02-01'}]]),e=>e.reason==='past')
})

test('study sessions respect the deadline, daily hours, busy time and dependencies',()=>{
 const p={...empty(),rest:10}
 p.items.push({...blank('Event',next),title:'Zmiana',time:'17:00',duration:60},{...blank('Task',next),title:'Notatki',time:'16:00',duration:30})
 const r=decode(p,[['sessions','Robotyka',240,60,'2031-02-07',{start:'16:00',end:'20:00',after:'Notatki'}]])
 const items=r.change.items
 assert.equal(items.reduce((n,i)=>n+i.duration,0),240)
 assert.ok(items.every(i=>i.date>=next&&i.date<='2031-02-07'&&i.time>='16:00'&&i.time<='19:00'))
 assert.deepEqual([items[0].time,items[0].after],['18:10',p.items[1].id])
 assert.throws(()=>decode(p,[['sessions','Robotyka',240,60,'2031-02-07',{start:'16:00',end:'20:00',days:[6,7]}]]),e=>e.reason==='space')
 const tight=decode(p,[['sessions','Robotyka',600,60,next,{start:'16:00',end:'20:00'}]])
 assert.match(tight.text,/mieści się 120 z 600 min/)
 assert.throws(()=>decode(p,[['sessions','Robotyka',60,60,next,{from:next,start:'16:55',end:'17:55'}]]),e=>e.reason==='space')
 assert.throws(()=>decode(p,[['sessions','Robotyka',60,60,'2031-01-20']]),e=>e.reason==='date')
})

test('a blocked day is spread over later days and leaves fixed entries',()=>{
 const p=empty()
 p.items.push({...blank('Task',next),title:'Raport',time:'10:00',duration:60},{...blank('Event',next),title:'Wizyta',time:'12:00'})
 const r=decode(p,[['replan',next,3]]),plan=saved(p,r.change)
 assert.match(r.text,/Bez zmian: „Wizyta” 12:00/)
 assert.ok(plan.items.find(i=>i.title==='Raport').date>next)
 assert.equal(plan.items.find(i=>i.title==='Wizyta').date,next)
})

test('dates cross a month, a leap day, a year and a clock change without drifting',()=>{
 for(const [date,expected] of [['2032-02-28','2032-02-29'],['2031-02-28','2031-03-01'],['2031-12-31','2032-01-01'],['2031-03-30','2031-03-31'],['2031-10-26','2031-10-27']]){
  const p=empty(),at=new Date(date+'T00:30')
  p.items.push({...blank('Task',date),title:'Late work',time:'23:00',duration:45})
  assert.deepEqual(rows(decode(p,[['shift',date,120]],{at}).change.items),[['Late work',expected.slice(8),'01:00',45]],date)
  assert.deepEqual(rows(decode(empty(),[['Task','A',date,'23:30',60],['Task','B',date,'after',30]],{at}).change.items)[1],['B',expected.slice(8),'00:30',30],date)
 }
})

test('only the application reports a save, and useful sentences stay',()=>{
 assert.equal(honestText('Dodałem spacer. O której wracasz?',true,false,true),'O której wracasz?')
 assert.equal(honestText('Zapisano.',true,false,true),'Proponuję zmianę.')
 assert.equal(honestText('I have saved it.',false,true,false),'Opening the view.')
 assert.equal(honestText('Zamknąłem kalendarz i zmieniłem motyw.',false,true,true),'Zamknąłem kalendarz i zmieniłem motyw.')
 for(const text of ['Zapisałem budżet.','I’ve added it.','Otwieram kalendarz.','Gotowe.','The meeting has been moved.'])assert.ok(falseClaim(text),text)
 for(const text of ['Masz jutro dwa spotkania.','You have two meetings tomorrow.','Kiedy to dodałeś?','Chcesz, żebym to zapisał?'])assert.ok(!falseClaim(text),text)
 assert.throws(()=>decode(empty(),[],{text:'Zapisałem budżet.'}),e=>e.reason==='claim')
})

test('a draft survives an unrelated save but not a change to its own entry',()=>{
 const p=empty()
 p.items.push({...blank('Task',day),title:'A'},{...blank('Task',day),title:'B'})
 const change={items:[{...p.items[0],time:'10:00'}]}
 assert.ok(draftFits(change,p,{...p,items:[p.items[0],{...p.items[1],checks:[day]}]}))
 assert.ok(!draftFits(change,p,{...p,items:[{...p.items[0],title:'Changed'},p.items[1]]}))
 assert.ok(!draftFits({budget:{income:1}},p,{...p,income:5}))
})
