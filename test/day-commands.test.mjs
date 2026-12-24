import test from 'node:test'
import assert from 'node:assert/strict'
import {empty,blank,planSchema} from '../shared/planner.ts'
import {approve,talk} from '../shared/tasky.ts'
import {planningTurn} from '../shared/planning-turn.ts'
import {guide} from '../shared/control.ts'
import {layoutOf,removeGroup,workspaceCommand} from '../shared/workspace.ts'
import {needsInterpretation} from '../shared/interpret.ts'
import {lines,removable} from '../shared/day-actions.ts'

const now=new Date('2030-02-04T05:00')
const day='2030-02-04'
const tell=(line,story,p=empty())=>planningTurn(line,p,now,undefined,undefined,undefined,undefined,story)
const clauses=['o 7 rano pobudka','o 8 mam zajecia wiec musze wyjechac wczesniej z domu','jade na uczelnie z 25 minut','do godziny 12 mam wyklady','pozniej chce pouczyc sie w bibliotece Go 3 tak do 18','potem wrocic do domu','zjesc kolacje','wziac leki i spac o 10:15']

test('calendar anchors survive every combination of optional commas and a course number',()=>{
 for(let mask=0;mask<128;mask++){
  const input='Zaplanuj mi dzisiejszy dzień '+clauses.map((s,i)=>s+(i<7&&mask&(1<<i)?',':'')).join(' ')
  const turn=tell(input)
  assert.match(turn.text,/22:15/,input)
  assert.equal(turn.change,undefined)
  assert.equal(needsInterpretation(input),false)
  assert.doesNotMatch(JSON.stringify(turn),/wziac|leki/)
  const next=tell('tak',turn.story)
  assert.deepEqual(next.change.items.map(i=>[i.title,i.kind,i.time,i.duration]),[
   ['pobudka','Task','07:00',10],['Dojazd na uczelnię','Task','07:35',25],
   ['Wykłady','Event','08:00',240],['Nauka w bibliotece Go 3','Study','12:00',360],
   ['Powrót do domu','Task','18:00',25],['Kolacja','Task','18:25',30],['Koniec dnia','Task','22:15',10]
  ],input)
  assert.ok(next.change.items.every(i=>i.date===day&&!i.remind))
 }
})

test('a corrected bedtime, an occupied journey and invalid travel times require separate handling',()=>{
 const input='Ułóż dzisiaj '+clauses.join(', ')
 const answer=tell('23:45',tell(input).story)
 assert.equal(answer.change.items.at(-1).time,'23:45')
 const p=empty()
 p.items=[{...blank('Event',day),title:'Conference',time:'07:40'}]
 const conflict=tell(input,undefined,p)
 assert.equal(conflict.change,undefined)
 assert.match(conflict.text,/Dojazd/)
 for(const minutes of [0,300]){
  assert.equal(tell(input.replace('25 minut',minutes+' minut')).change,undefined)
 }
})

test('an exact on command beats fuzzy off and exact group names beat page typos',()=>{
 const p=empty()
 for(const q of ['włącz kalendarz','wlacz kalendarz','włącz calendar','otowrz kalendarz'])assert.equal(guide(q,p).action.target,'Calendar')
 for(const q of ['wyłącz kalendarz','wylacz kalendarz','wylacvz kalendarz','zakmnij cele'])assert.equal(guide(q,p).action.target,'Tasky')
 assert.equal(guide('otworz gols',p).action.target,'Goals')
 assert.equal(guide('otworz cele',p).text,'Otwieram cele.')
 p.groups.push('Gols')
 assert.deepEqual(guide('otworz gols',p).action,{mode:'group',target:'Gols'})
 assert.equal(guide('włącz email',p).action.target,'enable')
 assert.equal(guide('wyłącz email',p).action.target,'disable')
})

test('a plain goal has an editable default group and requires approval',()=>{
 const p=empty()
 for(const q of ['zapisz nowy cel: Rysować węglem','stwórz cel Rysować węglem','dodaj nowy cel Rysować węglem','create a new goal: Rysować węglem']){
  const {change}=talk(q,p)
  assert.equal(p.items.length,0)
  const saved=planSchema.parse(approve(p,change))
  const goal=saved.items[0]
  assert.equal(goal.title,'Rysować węglem')
  assert.equal(goal.group,'Personal')
  assert.equal(goal.kind,'Goal')
  assert.equal(goal.objective,true)
  assert.equal(talk(q,saved).change,undefined)
 }
 assert.equal(talk('zapisz cel Album w grupie Studio',p).change,undefined)
 const savings=talk('zapisz cel Odłożyć £150',p).change.items[0]
 assert.equal(savings.kind,'Goal')
 assert.equal(savings.value,15000)
 assert.equal(savings.objective,undefined)
 assert.equal(talk('zapisz cel Odłożyć 150 EUR',p).change,undefined)
})

test('deleting a group only rehomes its entries and never uses a close match',()=>{
 const p=empty()
 p.groups.push('Studio 7','Studio 8')
 const x={...blank('Task',day,'Studio 7'),title:'Sketch'}
 const y={...blank('Task',day,'Studio 8'),title:'Print',after:x.id}
 p.items=[x,y]
 p.layout=layoutOf(p)
 const r=workspaceCommand('Usuń grupę studio 7',p)
 assert.ok(p.groups.includes('Studio 7'))
 const result=approve(p,r.change)
 assert.deepEqual(result.items,[{...x,group:'Personal'},y])
 assert.ok(!result.groups.includes('Studio 7'))
 assert.ok(!result.layout.spaces.some(s=>s.name==='Studio 7'))
 assert.deepEqual(result,removeGroup(p,'Studio 7'))
 for(const q of ['usuń grupę studio','delete group Personal','usuń grupę Studio 7 i Studio 8','nie usuwaj grupy Studio 7']){
  assert.equal(workspaceCommand(q,p)?.change,undefined)
 }
})

test('capability and dissatisfaction messages are not requests for the agenda',()=>{
 const p=empty()
 p.items=[{...blank('Task',day),title:'Conference'}]
 for(const q of ['co ty potrafisz robić ?','co możesz zrobić?','jesteś do niczego','wgl nie dzialsz']){
  const result=talk(q,p,now)
  assert.match(result.text,/Mogę|Przepraszam/)
  assert.doesNotMatch(result.text,/Conference/)
  assert.equal(result.change,undefined)
 }
})

test('a walk in the Health group keeps its name, while a health title stays masked',()=>{
 const walk={...blank('Task','2030-02-05','Health'),title:'Walk',time:'10:00'}
 assert.match(lines([walk],false),/Walk/)
 assert.ok(removable(walk,'2030-02-05'))
 assert.match(lines([{...walk,title:'Doctor visit'}],false),/Private entry/)
 assert.match(lines([{...walk,private:true}],true),/Prywatny wpis/)
})
