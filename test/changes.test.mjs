import test from 'node:test'
import assert from 'node:assert/strict'
import {empty,planSchema} from '../shared/planner.ts'
import {lifeChange,goalHistory} from '../shared/life-changes.ts'
import {lifeTurn} from '../shared/life.ts'
import {knowledge} from '../shared/knowledge.ts'
import {factTurn} from '../shared/facts.ts'
import {writeNote} from '../shared/memory.ts'
import {preserveName,correctedWording,captionTitle,localInput} from '../server/local-model.mjs'

const day='2026-05-03'
const remember=(p,n)=>planSchema.parse(writeNote(p,n,undefined,day))
test('moving and starting a job are proposals with independent timelines',()=>{
 const before=remember(remember({...empty(),past:[]},'Mieszkam w Poznaniu'),'I work as a trainer')
 const change=lifeChange('Niedawno przeprowadzilam sie do Bielska-Białej.',before,day).change
 assert.match(knowledge('Gdzie mieszkam?',before,undefined,day).text,/Poznaniu/)
 const moved=remember(before,change.memory)
 const now=remember(moved,lifeChange('I started working as an artist',moved,day).change.memory)
 assert.match(knowledge('Where do I live?',now,undefined,day).text,/Bielska-Białej/)
 assert.match(lifeTurn('Gdzie wcześniej mieszkałam?',now,undefined,day).text,/Poznaniu/)
 assert.match(lifeTurn('What was my previous job?',now,undefined,day).text,/trainer/)
 assert.match(knowledge('Czym się zajmuję?',now,undefined,day).text,/artist/)
 for(const phrase of ['I just moved to Leeds for a week','I might move to York','Chyba zaczne prace jako grafik','I moved to Bath without memory','Przeprowadziłem się do Gdańska?','Mieszkam teraz w Toruniu, nie zapisuj'])
  assert.equal(lifeChange(phrase,now,day)?.change,undefined)
})
test('one confirmed relative is required before offering to add or remove an interest',()=>{
 const q='Moja siostra lubi teatr'
 const a=remember(empty(),'Relacja · Zoja · siostra')
 assert.equal(lifeChange(q,empty(),day).change,undefined)
 assert.equal(lifeChange(q,a,'2026-10-10').change,undefined)
 assert.equal(lifeChange(q,remember(a,'Relationship · May · sister'),day).change,undefined)
 assert.equal(factTurn(q+' i mieszkam w Łodzi',a)?.change,undefined)
 assert.equal(lifeChange('Moja siostra interesuje się muzyką',a,day).change.memory,'Zoja interesuje się muzyką')
 const b=remember(a,lifeChange(q,a,day).change.memory)
 assert.equal(lifeChange(q,b,day).change,undefined)
 assert.deepEqual(lifeChange('My sister no longer likes teatr',b,day).change,{forget:'Zoja lubi teatr'})
 assert.equal(lifeChange('Moja siostra juz nie lubi kina',b,day).change,undefined)
})
test('creative references carry just the immediately recalled current goal',()=>{
 const a=remember(remember({...empty(),past:[]},'Main goal · Singing'),'Main goal · Robot League')
 const thread=lifeTurn('What is my main goal?',a,undefined,day).thread
 const prompt='Give me a slogan for it. Keep the name.'
 const recent=goalHistory(a,thread,prompt,day)
 assert.deepEqual(recent,['Tasky: Your main goal · Robot League'])
 assert.equal(captionTitle(prompt,recent),'Robot League')
 assert.equal(captionTitle('Without memory. '+prompt,recent),undefined)
 assert.equal(goalHistory(a,thread,'Tell me a joke',day),undefined)
 assert.equal(goalHistory(a,{...thread,index:1},prompt,day),undefined)
 assert.equal(goalHistory(a,thread,prompt,'2026-11-01'),undefined)
 assert.doesNotMatch(JSON.stringify(localInput(a,'Without memory. '+prompt,recent)),/Robot League|Singing/)
})
test('whole name corrections handle hyphens without replacing unrelated fragments',()=>{
 assert.equal(correctedWording('Zamień Zima na Lato',['Tasky: Klub-Zima Zimowy']),'Klub-Lato Zimowy')
 assert.equal(correctedWording('Replace A-B with C',['Tasky: A-B C-A-B']),'C C-A-B')
 assert.equal(preserveName('Morski Orin','Orion'),'Morski Orion')
 assert.equal(preserveName('Orina Orin','Orion'),'Orina Orion')
 assert.equal(preserveName('Orion Orin','Orion'),'Orion Orin')
 assert.equal(preserveName('Orin Orian','Orion'),'Orin Orian')
 assert.equal(preserveName('Spokój i orion','Orion'),'Spokój i orion')
})
