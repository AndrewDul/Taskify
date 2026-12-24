import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,billsInMonth,dateKey,empty,planSchema,report} from '../shared/planner.ts'
import {approve} from '../shared/tasky.ts'
import {layoutOf,areaOf} from '../shared/workspace.ts'
import {decodeTurn} from '../server/brain.mjs'

const now=new Date('2031-02-03T05:30'),day=dateKey(now)
const decode=(p,...actions)=>decodeTurn(['OK',...actions],p,now)
const save=(p,...actions)=>planSchema.parse(JSON.parse(JSON.stringify(approve(p,decode(p,...actions).change))))

test('every module, window and editor can be opened, with its own options',()=>{
 for(const name of ['Today','Calendar','Tasks','Study','Shopping','Goals','Finance','Routines','Insights','Health','Work','Settings','Reminders','Search','Memory','Privacy','Workspace','Focus','Budget','Account','Install','CheckIn','Chat'])assert.ok(decode(empty(),['open',name]).view,name)
 for(const kind of ['Task','Event','Study','Shopping','Expense','Goal','Habit','Medication','Alarm','Bill'])assert.equal(decode(empty(),['form',kind]).view.target,kind)
 assert.deepEqual(decode(empty(),['open','Tasks','Done']).view,{mode:'tasks',target:'Done'})
 assert.equal(decode(empty(),['open','Finance','2031-01-01']).view.month,'2031-01-01')
 assert.deepEqual(decode(empty(),['play','flower']).view,{mode:'play',target:'flower'})
 for(const bad of [['play','dance'],['open','Admin'],['open','Tasks','Secret'],['menu','delete'],['setting','push',true],['setting','travel',-1]])assert.throws(()=>decode(empty(),bad),JSON.stringify(bad))
})

test('settings, areas, sections and group types are reviewed drafts',()=>{
 const p=save(empty(),['setting','travel',25],['setting','rest',10],['setting','suggestions',true])
 assert.deepEqual([p.travel,p.rest,p.suggestions],[25,10,'on'])
 assert.match(decode(p,['setting','travel',40]).text,/25 → 40 min/)
 let q=save(empty(),['area','add','Muzyka'],['group','Zespół','Muzyka'])
 const layout=layoutOf(q),area=layout.areas.find(a=>a.name==='Muzyka')
 assert.equal(areaOf(layout.spaces.find(s=>s.name==='Zespół')),area.key)
 q=save(q,['area','rename','Muzyka','Granie'],['section','Insights','hide'],['groupType','Zespół','Event'])
 assert.ok(layoutOf(q).areas.some(a=>a.name==='Granie'))
 assert.ok(!layoutOf(q).sections.includes('Insights'))
 assert.equal(layoutOf(q).spaces.find(s=>s.name==='Zespół').kind,'Event')
 assert.ok(layoutOf(save(q,['section','Insights','show'])).sections.includes('Insights'))
 assert.throws(()=>decode(q,['section','Nothing','hide']))
 assert.throws(()=>decode(q,['groupType','Zespół','Secret']))
})

test('entries can be completed, reopened, renamed and removed by name',()=>{
 let p=empty()
 p.items.push({...blank('Task',day),title:'Umyć okna'},{...blank('Shopping',day,'Home'),title:'Mleko'},{...blank('Habit',day),title:'Czytanie',time:'20:00'})
 p=save(p,['done','Umyć okna'],['done','mleko'],['done','Czytanie',day])
 assert.ok(p.items.every(i=>i.checks.length===1))
 assert.match(decode(p,['done','Umyć okna',day]).text,/już oznaczony/)
 p=save(p,['reopen','Czytanie',day],['edit','Umyć okna',{title:'Umyć szyby',priority:'High',minutes:50}])
 assert.deepEqual(p.items.find(i=>i.kind==='Habit').checks,[])
 assert.deepEqual((({title,priority,duration})=>[title,priority,duration])(p.items.find(i=>i.kind==='Task')),['Umyć szyby','High',50])
 assert.deepEqual(save(p,['remove','Czytanie'],['remove','Mleko']).items.map(i=>i.title),['Umyć szyby'])
})

test('one payment or the rest of a bill changes without touching paid months',()=>{
 let p=empty()
 p.items.push({...blank('Expense','2031-01-15','Home'),title:'Internet',value:3000,bill:true,repeat:'Monthly',checks:['2031-01-15']})
 p=save(p,['editBill','Internet','2031-02-15','once',{GBP:35}])
 assert.deepEqual([report(p,'2031-01-01').billed,report(p,'2031-02-01').billed,report(p,'2031-03-01').billed],[3000,3500,3000])
 p=save(p,['editBill','Internet','2031-04-15','future',{GBP:40}])
 assert.deepEqual([report(p,'2031-03-01').billed,report(p,'2031-04-01').billed,report(p,'2031-05-01').billed],[3000,4000,4000])
 assert.ok(billsInMonth(p,'2031-01-01')[0].paid)
 assert.throws(()=>decode(p,['editBill','Internet','2031-02-16','once',{GBP:1}]))
})

test('a project keeps its steps and reports work left after a corrected deadline',()=>{
 let p=save(empty(),['Task','Szkic pracy','2031-02-10','10:00',60],['Task','Druk','2031-02-25','10:00',30],['project','Praca zaliczeniowa','2031-02-28'])
 assert.equal(p.projects[0].steps.length,2)
 const r=decode(p,['deadline','praca zaliczeniowa','2031-02-20'])
 assert.match(r.text,/2031-02-28 → 2031-02-20/)
 assert.match(r.text,/Po nowym terminie zostają: „Druk”/)
 p=save(p,['deadline','praca zaliczeniowa','2031-02-20'],['move','Druk','2031-02-19'])
 assert.equal(p.projects[0].due,'2031-02-20')
 assert.equal(p.items.find(i=>i.title==='Druk').date,'2031-02-19')
})

test('letter case and empty optional fields do not change the meaning of an answer',()=>{
 const [a]=decode(empty(),['Event','Class',day,'17:00',60,'Personal','','weekly','high']).change.items
 assert.deepEqual([a.repeat,a.priority,a.value],['Weekly','High',0])
 assert.equal(decode(empty(),['Shopping','Rice','','','','Home','']).change.items[0].date,day)
 assert.equal(decode(empty(),['theme','Light']).view.target,'pearl')
 assert.equal(decode(empty(),['open','calendar',day,'week']).view.view,'Week')
 const p=empty();p.items.push({...blank('Habit',day),title:'Walk',time:'08:00'})
 assert.equal(decode(p,['edit','Walk',{repeat:'weekdays',priority:'low'}]).change.items[0].repeat,'Weekdays')
 for(const bad of [['Event','Class',day,'17:00',60,'Personal','','sometimes'],['Task','X',day,'','','','','','urgent'],['theme','lights']])assert.throws(()=>decode(empty(),bad),JSON.stringify(bad))
})
