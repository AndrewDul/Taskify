import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,dateKey,empty,planSchema,shift} from '../shared/planner.ts'
import {approve,context,decode,revise,talk,timeOf} from '../shared/tasky.ts'
import {alarmShortcut} from '../shared/alarm.ts'

const now=new Date('2026-12-21T10:00')
const calendar=()=>({...empty(),items:[{
 ...blank('Event','2026-12-22','Work'),title:'Spotkanie',time:'18:00',duration:60
}]})
function chat(p,...messages){
 let r
 for(const line of messages)r=talk(line,p,now,r?.follow,r?.dialog)
 return r
}

test('a trip takes precedence over a general request for help and still needs consent',()=>{
 const p=empty(),q='Za miesiąc jadę do Londynu, nie wiem od czego zacząć.'
 const offer=chat(p,q)
 assert.equal(offer.dialog.topic,'trip')
 assert.equal(offer.dialog.stage,'offer')
 assert.equal(chat(p,q,'Nie teraz').change,undefined)
 const draft=chat(p,q,'Tak, 15 stycznia pociągiem').change
 assert.match(draft.project.title,/Londyn/)
 assert.equal(draft.project.due,'2027-01-15')
 assert.match(draft.items[0].title,/pociąg/)
 assert.deepEqual(p,empty())
 planSchema.parse(approve(p,draft))
})

test('the phone shortcut only receives a time, never a title, future day or recurrence',()=>{
 const i={...blank('Alarm','2026-12-22'),title:'Private meeting',time:'06:40'}
 const url='shortcuts://run-shortcut?name=Taskify%20Alarm&input=text&text=06%3A40'
 assert.equal(alarmShortcut(i,now),url)
 assert.equal(alarmShortcut(i,new Date('2026-12-22T06:39')),url)
 for(const edit of [{repeat:'Daily'},{kind:'Event'},{time:'10:01'},{time:'27:88'},{date:'2026-12-21'},{date:'2026-12-23'}])
  assert.equal(alarmShortcut({...i,...edit},now),undefined)
 assert.equal(alarmShortcut(i,new Date('2026-12-22T06:40')),undefined)
})

test('a request for two work blocks respects both buffers, without moving the meeting',()=>{
 const p=calendar()
 const q='Jutro między 17:00 a 20:00 wciśnij mi dwa bloki pracy nad raportem po 45 min. Zostaw 15 minut przerwy przed i po spotkaniu.'
 const draft=chat(p,q).change
 assert.deepEqual(draft.items.map(i=>i.time),['17:00','19:15'])
 assert.ok(draft.items.every(i=>i.kind==='Task'&&i.duration===45&&i.date==='2026-12-22'&&i.title.includes('raportem')))
 assert.equal(chat(p,q.replace('20:00','19:59')).change,undefined)
 assert.equal(p.items.length,1)
 assert.equal(approve(p,draft).items[0].time,'18:00')
})

test('feedback about the number of suggestions has an effect only after approval',()=>{
 const p=empty()
 p.items=['A','B'].map(title=>({...blank('Task',dateKey(now)),title}))
 const draft=chat(p,'Za dużo mi wypisujesz. Dawaj tylko jedno zadanie naraz.').change
 assert.equal(chat(p,'Zaplanuj dzień').change.items.length,2)
 assert.equal(chat(approve(p,draft),'Zaplanuj dzień').change.items.length,1)
})

test('an alarm question retains its date and requires a real time',()=>{
 const q='Obudź mnie jutro.',p=empty()
 assert.equal(chat(p,q).change,undefined)
 const [alarm]=chat(p,q,'O 6:40.').change.items
 assert.deepEqual([alarm.kind,alarm.date,alarm.time,alarm.remind],['Alarm','2026-12-22','06:40',true])
 for(const bad of ['07:75','29:00','7:5','13pm','06:30:40']){
  assert.equal(timeOf('o '+bad),'')
  assert.equal(chat(p,q,'o '+bad).change,undefined)
 }
 assert.equal(chat(p,'Ustaw budzik 21 grudnia 2026 o 07:30').change,undefined)
 assert.equal(chat(p,'Ustaw budzik na 31 lutego o 9').change,undefined)
 assert.equal(chat(p,q,'o 07:75','o 06:40').change.items[0].time,'06:40')
})

test('a relative wake-up time crosses midnight and does not block the whole interval',()=>{
 const late=new Date('2026-12-31T23:57:00')
 for(const q of ['Ustaw budzik za 5 minut','Wake me up in 5 minutes']){
  const [alarm]=talk(q,empty(),late).change.items
  assert.deepEqual([alarm.date,alarm.time,alarm.duration,alarm.remind],['2027-01-01','00:02',1,true])
 }
 assert.equal(talk('Obudź mnie za 0 minut',empty(),late).change,undefined)
 assert.equal(talk('Obudź mnie jutro za 2 godziny',empty(),now).change,undefined)
})

test('AI context drops completed one-off tasks and expired series before taking the nearest tasks',()=>{
 const today=dateKey(),yesterday=shift(today,-1)
 const p=empty()
 p.items.push({...blank('Task',today),title:'Finished',checks:[today]},
  {...blank('Event',yesterday),title:'Over',repeat:'Daily',end:yesterday})
 for(let i=70;i>=0;i--)p.items.push({...blank('Task',shift(today,i)),title:'Task '+i})
 const {schedule}=context(p)
 assert.equal(schedule.length,60)
 assert.equal(schedule[0].title,'Task 0')
 assert.equal(schedule.at(-1).title,'Task 59')
 assert.equal(p.items[0].title,'Finished')
})

test('Polish and British dates use the next year when necessary and never count as a time',()=>{
 for(const date of ['5 stycznia','5 January 2027','05/01/2027','05.01.2027','2027-01-05']){
  const p=empty(),q='Ustaw budzik na '+date
  assert.equal(chat(p,q).change,undefined)
  const [i]=chat(p,q+' o 06:20').change.items
  assert.deepEqual([i.date,i.time],['2027-01-05','06:20'])
 }
 const [task]=chat(empty(),'Przypomnij mi o oddaniu raportu na 5 stycznia o 11:00').change.items
 assert.equal(task.title,'oddaniu raportu')
 assert.equal(chat(empty(),'Zaplanuj naukę ROS do jutra').change.items.length,1)
 assert.ok(chat(empty(),'Zaplanuj naukę ROS do 29 stycznia').change.items.every(i=>i.date<'2027-01-29'))
})

test('two timed tasks can be corrected independently and collisions keep the original draft',()=>{
 const p=calendar()
 const draft=chat(p,'Dodaj raport jutro na 14:00 niski priorytet i spotkanie o 16:00').change
 assert.equal(draft.items[0].priority,'Low')
 assert.equal(draft.items[0].title,'raport')
 assert.deepEqual(draft.items.map(i=>i.time),['14:00','16:00'])
 const result=revise('Przesuń drugie na 15:30',draft,now,p)
 assert.deepEqual(result.change.items.map(i=>i.time),['14:00','15:30'])
 for(const q of ['Przesuń drugie na 18:15','Drugie na 14:10','Drugie na 22:87','Drugie na 31 lutego','Na 15:30'])
  assert.deepEqual(revise(q,draft,now,p).change,draft)
})

test('the model cannot ask to save an empty draft or supply an incomplete, duplicate or conflicting schedule',()=>{
 const date=shift(dateKey(),1)
 const p=empty()
 p.items.push({...blank('Event',date),title:'Private',private:true,time:'18:00',duration:60})
 const task={title:'Write report',date,kind:'Task',group:'Work',priority:'Medium',time:'17:00',duration:45,repeat:'Once',remind:false}
 const review=items=>decode(JSON.stringify({text:'Czy zapisać tę propozycję?',groups:[],items}),'Zaplanuj raport',p)
 assert.throws(()=>review([]),/Empty proposal/)
 assert.throws(()=>decode('<|start|>'))
 assert.throws(()=>review([task,task]),/Duplicate/)
 assert.throws(()=>review([task,{...task,time:'17:20'}]),/Conflicting/)
 assert.throws(()=>review([{...task,time:'18:15'}]),/Conflicting/)
 assert.equal(review([task,{...task,time:'19:15'}]).change.items.length,2)
 assert.deepEqual(decode('{"text":"O której godzinie chcesz się obudzić jutro?","groups":[],"items":[]}').change,undefined)
})
