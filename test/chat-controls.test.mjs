import test from 'node:test'
import assert from 'node:assert/strict'
import {empty,blank,planSchema,budgetAt} from '../shared/planner.ts'
import {approve,explicitEntry,talk} from '../shared/tasky.ts'
import {planningTurn} from '../shared/planning-turn.ts'
import {reviewConflict} from '../shared/day-story.ts'
import {viewCommand} from '../shared/view-commands.ts'
import {workspaceCommand} from '../shared/workspace.ts'

const now=new Date('2030-02-04T05:00')
const day='2030-02-04'
const request=(s,p=empty())=>talk(s,p,now)

test('a matching wake-up is kept and a busy event is disclosed before the itinerary can be committed',()=>{
 const p=empty()
 p.items=[{...blank('Alarm',day),time:'06:00',title:'Wake up',duration:1,remind:true},
          {...blank('Task',day),time:'08:30',title:'Existing lesson'}]
 const first=planningTurn('Zaplanuj dzisiaj o 6 pobudka o 8 mam zajęcia, jadę do szkoły 15 minut, do 11 mam wykłady potem nauka do 16 potem wracam do domu i spać o 10:20',p,now)
 assert.equal(first.change,undefined)
 assert.equal(first.collision,true)
 const review=reviewConflict(first.story,p,now)
 assert.match(review.text,/22:20.*Wake up.*nakładają.*Existing lesson/s)
 assert.ok(review.change.items.every(i=>i.time!=='06:00'))
 assert.equal(p.items.length,2)
 const saved=planSchema.parse(approve(p,review.change))
 assert.equal(saved.items.filter(i=>i.time==='06:00').length,1)
 assert.ok(saved.items.some(i=>i.time==='07:45'&&i.duration===15))
 assert.ok(saved.items.some(i=>i.time==='08:00'&&i.duration===180))
 assert.ok(saved.items.some(i=>i.time==='08:30'&&i.title==='Existing lesson'))
 const privatePlan={...p,items:[p.items[0],{...p.items[1],private:true}]}
 assert.doesNotMatch(reviewConflict(first.story,privatePlan,now).text,/Existing lesson/)
})

test('including past entries requires a separate explicit instruction',()=>{
 const p=empty(),late=new Date(day+'T15:00')
 const initial=planningTurn('Zaplanuj dzisiaj pobudka o 7 potem śniadanie',p,late)
 assert.equal(initial.change,undefined)
 assert.ok(initial.choices.includes('Uwzględnij minione'))
 const r=planningTurn(initial.choices[0],p,late,undefined,undefined,undefined,undefined,initial.story)
 assert.equal(r.change.items[0].time,'07:00')
 assert.equal(p.items.length,0)
})

test('budgets are monthly income revisions and never tasks or savings deposits',()=>{
 for(const message of ['Ustaw budżet na 850,25 funtów','ustaw budzet na 850.25 funtoew','set my budget to £850.25','Nie ! ty miales ustawic moj budzet na 850.25 funtow nie robic zadania']){
  const p={...empty(),income:5500,reserve:2000,costs:1000,estimate:3000}
  const draft=request(message,p)
  assert.equal(draft.change.items,undefined)
  const saved=planSchema.parse(approve(p,draft.change))
  assert.equal(saved.items.length,0)
  assert.deepEqual(budgetAt(saved,day),{income:85025,reserve:2000,costs:1000,estimate:3000})
  assert.equal(budgetAt(saved,'2030-01-15').income,5500)
  assert.equal(p.budgets,undefined)
 }
 assert.equal(request('ustaw budżet na 500 GBP na kolejny miesiąc').change.budgetDate.slice(0,7),'2030-03')
 for(const msg of ['ustaw budżet na 800 EUR','ustaw budżet na 500 albo 600','ustaw budżet na -10','ustaw budżet na 10.555','ustaw budżet na 9 i usuń konto']){
  assert.equal(request(msg).change,undefined,msg)
 }
})

test('savings and non-financial objectives are separate goal types',()=>{
 for(const msg of ['ustaw cel zebym zaoszczedzil 950 funtow','ustaw cel oszczędnościowy na 950 GBP','set a savings goal of £950']){
  const goal=request(msg).change.items[0]
  assert.equal(goal.kind,'Goal')
  assert.equal(goal.value,95000)
  assert.equal(goal.saved,0)
  assert.equal(goal.objective,undefined)
 }
 const goal=request('Ustaw cel oszczędnościowy Rower na 425 GBP do 2031-05-07').change.items[0]
 assert.deepEqual([goal.title,goal.date,goal.value],['Rower','2031-05-07',42500])
 assert.equal(request('set a savings goal of £350 for Holiday').change.items[0].title,'Holiday')
 assert.equal(request('ustaw cel oszczędnościowy 75 GBP do 2031-02-30').change,undefined)
 assert.equal(request('ustaw cel opanować włoski').change.items[0].objective,true)
 for(const msg of ['ustaw cel oszczędnościowy w EUR 500','ustaw cel oszczędnościowy -35 GBP','ustaw cel żeby zaoszczędzić 10 albo 50 funtów']){
  assert.equal(request(msg).change,undefined)
 }
})

test('date navigation and view switches have no write intent and do not intercept memory',()=>{
 const p=empty()
 const move=q=>viewCommand(q,p,day,day)?.action
 for(const q of ['pokaż mi w kalendarzu czwartek','otwórz kalendarz na czwartek','show Thursday in calendar','open calendar for 2030-02-07']){
  assert.equal(move(q)?.target,'2030-02-07',q)
 }
 assert.equal(move('następny dzień').target,'2030-02-05')
 assert.equal(move('poprzedni tydzień').target,'2030-01-28')
 assert.equal(viewCommand('next month',p,'2032-01-31',day).action.target,'2032-02-29')
 for(const [name,key] of Object.entries({shopping:'Shopping',study:'Study',health:'Health',zadania:'Tasks',cele:'Goals',finanse:'Finance',rutyny:'Routines',statystyki:'Insights',kalendarz:'Calendar',praca:'Work',dzis:'Today'})){
  assert.equal(move('pokaż '+name)?.target,key,name)
 }
 assert.equal(move('dodaj do Study').target,'Study')
 assert.equal(move('dodaj do Health').group,'Health')
 assert.equal(move('szukaj w pamięci akwareli'),undefined)
 assert.equal(move('szukaj akwareli').mode,'search')
 assert.equal(move('pokaż nieukończone zadania i usuń wszystko'),undefined)
})

test('targeted entries preserve time and use existing groups and area types',()=>{
 const p=empty()
 p.groups.push('Studio 7')
 for(const [text,kind,group] of [
  ['dodaj do Health spacer jutro o 11','Task','Health'],
  ['dodaj spacer jutro o 11 do grupy Studio 7','Task','Studio 7'],
  ['dodaj do grupy Studio7 spacer jutro o 11','Task','Studio 7'],
  ['dodaj do Study spacer jutro o 11','Study','University'],
  ['add task spacer tomorrow at 11 to group Studio 7','Task','Studio 7']
 ]){
  const item=explicitEntry(text,p,now).change.items[0]
  assert.deepEqual([item.title,item.date,item.time,item.kind,item.group],['spacer','2030-02-05','11:00',kind,group],text)
 }
 assert.equal(explicitEntry('dodaj spacer 2030-02-30 do grupy Studio 7',p,now).change,undefined)
 assert.equal(explicitEntry('dodaj spacer w czwartek do grupy Studio 7',p,now).change.items[0].group,'Studio 7')
 assert.equal(explicitEntry('dodaj spacer do grupy Nieznana',p,now).change,undefined)
 const suggestion=workspaceCommand('Usuń grupę studio7',p)
 assert.match(suggestion.text,/Studio 7/)
 assert.equal(suggestion.change,undefined)
})
