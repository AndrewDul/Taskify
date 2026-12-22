import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,empty,dateKey,shift,planSchema} from '../shared/planner.ts'
import {relationTurn,relationContext} from '../shared/relations.ts'
import {approve,modelInput} from '../shared/tasky.ts'
import {readLink,writeNote} from '../shared/memory.ts'
const member='Ola pracuje nad projektem Atlas',hobby='Ola lubi astronomię',about='Projekt Atlas dotyczy robotyki'
const day=dateKey()
const entry={...blank('Event',shift(day,1)),title:'Demo Atlas',time:'13:00'}
const step={...blank('Task',day),title:'Kalibracja'}
const source={...empty(),items:[entry,step,{...blank('Event',day),title:'Demo Atlas 2'},{...blank('Event',day),title:'Atlas ukryty',private:true}],
 projects:[{title:'Atlas',kind:'Goal',due:shift(day,3),steps:[step.id]}]}
const saved=[member,hobby,about,'Sam works on project Atlas 2','Sam likes chess'].reduce((plan,n)=>approve(plan,relationTurn(n,plan).change),source)
test('links follow approved people, topics and project tasks across languages and sessions',()=>{
 const p=planSchema.parse(JSON.parse(JSON.stringify(saved)))
 assert.equal(relationTurn('Who works on project Atlas?',p).text,member)
 const person=relationTurn('Co wiesz o Oli?',p)
 for(const fact of [member,hobby,about,step.title,entry.title])assert.ok(person.text.includes(fact),fact)
 assert.doesNotMatch(person.text,/Sam|chess|ukryty|Atlas 2/)
 assert.equal(relationTurn('A co lubi?',p,person.reference).text,hobby)
 assert.equal(relationTurn('Kto lubi astronomię?',p).note,hobby)
 assert.equal(relationTurn('Nad czym pracuje Ola?',p).note,member)
 assert.match(relationTurn('A jakie zadania?',p,person.reference).text,/Kalibracja/)
 assert.doesNotMatch(relationTurn('A jakie zadania?',empty(),person.reference).text,/Atlas|Kalibracja/)
 assert.deepEqual(source.memory,[])
})
test('corrections, opt-outs, ambiguity, expiry and forgetting break old paths immediately',()=>{
 const drop=relationTurn('Zapomnij, że '+member,saved)
 assert.equal(drop.change.forget,member)
 const next=approve(saved,drop.change)
 assert.doesNotMatch(relationTurn('Tell me about Ola',next).text,/Atlas/)
 assert.ok(relationTurn('Tell me about Ola',saved).text.includes('Atlas'))
 const moved=approve(saved,{forget:member,memory:'Ola works on project Vega'})
 assert.doesNotMatch(relationTurn('Tell me about Ola',moved).text,/Atlas/)
 assert.deepEqual(relationContext(writeNote(empty(),member,undefined,shift(day,-91)),'Ola'),[])
 const ambiguous=writeNote(writeNote(empty(),'Ola Kowal lubi szachy'),'Ola Nowak lubi pływanie')
 assert.match(relationTurn('Co lubi Ola?',ambiguous).text,/którą osobę/)
 for(const note of ['Ola lubi tabletki','Ola lubi moje hasło','Ola lubi szachy?','Ola nie lubi szachów','Ola lubi szachy, nie zapisuj'])
  assert.equal(relationTurn(note,empty())?.change,undefined,note)
 assert.equal(readLink('I like football'),undefined)
})
test('an overlapping project name in memory takes precedence over a shorter title',()=>{
 const p=writeNote({...saved,items:[{...entry,title:'Demo Atlas Blue'}]},'Sam works on project Atlas Blue')
 assert.doesNotMatch(relationTurn('Tell me about Ola',p).text,/Demo Atlas Blue/)
 assert.match(relationTurn('Tell me about Sam',p).text,/Demo Atlas Blue/)
})
test('only relevant links reach local inference, none are added to cloud preferences',()=>{
 assert.deepEqual(relationContext(saved,'Help Ola with her presentation'),[member,hobby,about])
 assert.deepEqual(relationContext(saved,'Atlas 3'),[])
 assert.deepEqual(relationContext(empty(),'Ola'),[])
 assert.doesNotMatch(modelInput(saved,'Tell me about Ola',[]),/astronomię|robotyki/)
 assert.doesNotMatch(relationContext(saved,'Plan Atlas 2').join(' '),/Ola/)
})
