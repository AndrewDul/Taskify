import {test} from 'node:test'
import assert from 'node:assert/strict'
import {blank,empty,planSchema} from '../shared/planner.ts'
import {languages,primary,detectLanguage,languageCommand,fatigue,agenda} from '../shared/languages.ts'
import {dayCommand,overview,suggestTask,replan,pace} from '../shared/day.ts'
import {talk,approve,overlaps} from '../shared/tasky.ts'

const now=new Date('2027-01-12T10:00'),today='2027-01-12'
const task=(title,duration,time='',kind='Task')=>({...blank(kind,today),time,duration,title})
const low={mood:6,drive:6,energy:2,sleep:5}

test('all language packs can show the day, offer a check-in and draft tomorrow’s meeting',()=>{
 const p=empty()
 assert.ok(languages.length>=39)
 for(const l of languages){
  const text=primary(l.add)+' '+primary(l.event)+' '+primary(l.tomorrow)+' 14:00'
  assert.equal(detectLanguage(text).code,l.code,text)
  assert.equal(languageCommand(primary(l.hello),l,p,now).text,l.intro)
  assert.equal(fatigue(primary(l.tired),l),'low',l.name)
  assert.ok(agenda(p,l,'today',now).includes(l.empty))
  const draft=talk(text,p,now)
  const next=planSchema.parse(approve(p,draft.change))
  assert.equal(p.items.length,0)
  assert.equal(next.items[0].kind,'Event',text)
  assert.equal(next.items[0].date,'2027-01-13',text)
  assert.equal(next.items[0].time,'14:00')
  assert.ok(agenda(next,l,'tomorrow',now).includes(next.items[0].title))
 }
})

test('greets with typos, tolerates transposed commands and reads local numerals',()=>{
 const p=empty()
 assert.match(talk('czesc ja mas zna imie ?',p,now).text,/Jestem Tasky/)
 assert.equal(talk('Dodja spotkanie jutro o 14:00',p,now).change.items[0].kind,'Event')
 assert.equal(talk('أضف اجتماع غدًا ١٤:٠٠',p,now).change.items[0].time,'14:00')
 assert.equal(talk('Añade reunión mañana a las 14:00',p,now).change.items[0].title,'reunión')
 assert.equal(talk('Añade reunión mañana 2 pm',p,now).change.items[0].time,'14:00')
 assert.ok(!talk('Añade reunión 2027-02-31 14:00',p,now)?.change)
 assert.equal(talk('我很累',p,now).text,detectLanguage('我很累').ask)
})
test('handles negation, tiredness, short sleep and privacy without storing scores',()=>{
 for(const s of ['Nie jestem zmęczony','I am not tired','No estoy cansada','Jestem wypoczęty'])assert.equal(fatigue(s,detectLanguage(s)),'fine',s)
 for(const s of ['Spałem tylko 3 godziny','I slept 4 hours','Dzisiaj jestem bardzo zmęczona','I feel very tired'])assert.equal(fatigue(s,detectLanguage(s)),'low',s)
 assert.equal(fatigue('On jest zmęczony',languages[1]),'')
 const p=empty()
 assert.ok(!talk('jestem zmęczony',p,now).change)
 assert.deepEqual(p,empty())
 assert.equal(pace(low),10)
 assert.equal(pace(),25)
 assert.equal(pace({energy:9,drive:9,mood:9,sleep:8}),45)
})
test('a short task fits before an appointment and fixed slots survive rescheduling',()=>{
 const p=empty(),long=task('Report',45,'08:00'),quick=task('Read notes',10),meeting=task('Call',30,'10:15','Event')
 const alarm=task('Private',5,'11:00','Alarm')
 p.items.push(long,quick,meeting,alarm)
 assert.equal(suggestTask(p,now,low).item.title,quick.title)
 assert.match(dayCommand('Mam 20 minut',p,now,low).text,/Read notes.*10 min/)
 const r=dayCommand('Spóźnię się 30 minut',p,now)
 assert.ok(!overlaps(p,r.change.items))
 assert.ok(r.change.items.every(i=>i.time>='10:30'))
 assert.equal(r.change.items.length,2)
 const next=approve(p,r.change)
 assert.equal(next.items.length,p.items.length)
 assert.ok(next.items.includes(meeting)&&next.items.includes(alarm))
 assert.equal(long.time,'08:00')
 assert.equal(overview(p,now).free,625)
 assert.equal(replan(p,new Date(today+'T22:30')).change,undefined)
 const overnight={...meeting,date:'2027-01-11',time:'23:30',duration:90}
 p.items.push(overnight)
 assert.equal(suggestTask(p,new Date(today+'T00:15')).minutes,0)
})
test('a conversational workspace can be adjusted later without replacing a saved group',()=>{
 const p=empty()
 const school=approve(p,talk('Mam 15 lat i chodzę do szkoły',p,now).change)
 assert.ok(!school.layout.sections.includes('Finance'))
 const custom=approve(school,talk('Dodaj sekcję Klienci na spotkania',school,now).change)
 const visit=talk('Dodaj konsultację jutro o 14:00 do grupy klienci',custom,now).change.items[0]
 assert.equal(visit.kind,'Event')
 assert.equal(visit.group,'Klienci')
 const result=approve(custom,talk('Zmień grupę Klienci na wydatki',custom,now).change)
 assert.equal(result.layout.spaces.find(g=>g.name==='Klienci').kind,'Expense')
 assert.equal(custom.layout.spaces.find(g=>g.name==='Klienci').kind,'Event')
 assert.equal(result.groups.filter(g=>g==='Klienci').length,1)
})
test('named bills answer price and due date questions in context',()=>{
 const p=empty()
 const next=approve(p,talk('Płacę £35 za internet co miesiąc 15 dnia',p,now).change)
 assert.equal(next.items[0].title,'internet')
 assert.match(talk('Ile płacę za internet?',next,now).text,/2027-01-15.*internet.*35/)
 assert.match(talk('When is internet due?',next,now).text,/2027-01-15.*internet/)
 assert.equal(talk('Dodaj rachunek za internet £35 co miesiąc 15 dnia',next,now).change,undefined)
})
