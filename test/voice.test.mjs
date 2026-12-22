import test from 'node:test'
import assert from 'node:assert/strict'
import {empty} from '../shared/planner.ts'
import {social,personal,chatStyle} from '../shared/guidance.ts'
import {approve} from '../shared/tasky.ts'
const p=empty()
test('style changes only on approval, works in both languages and can be reset',()=>{
 const warm=approve(p,social('Mów do mnie swobodnie',p).change)
 assert.equal(chatStyle(p),'neutral')
 assert.match(social('Jak się masz?',warm).text,/Miś/)
 const direct=approve(warm,social('Use a matter-of-fact tone',warm).change)
 assert.equal(direct.memory.length,1)
 assert.equal(chatStyle(direct),'direct')
 assert.doesNotMatch(social('Jak się masz?',direct).text,/Miś/)
 assert.equal(social('Udało mi się!',warm).reaction,'cheer')
 assert.equal(social('I did it!',direct).reaction,undefined)
 assert.equal(social('Nie udało mi się',warm),undefined)
 assert.equal(chatStyle(approve(direct,social('Wróć do neutralnego tonu',direct).change)),'neutral')
})
test('listening retains the topic locally without saving text or treating minutes as an instruction',()=>{
 const start=social('Chcę po prostu pogadać',p)
 const first=personal('W pracy utknąłem na 35 minut przy raporcie Atlas',p,start.support)
 assert.equal(first.support.subject,'work')
 assert.equal(first.reaction,'listening')
 assert.ok(first.choices.includes('Nie teraz'))
 assert.doesNotMatch(JSON.stringify(first),/Atlas|35/)
 const second=personal('I nadal nie wiem, co z tym zrobić',p,first.support)
 assert.equal(second.support.subject,'work')
 assert.notEqual(first.text,second.text)
 assert.equal(second.change,undefined)
 assert.equal(personal('Nie teraz',p,second.support).support,undefined)
 assert.deepEqual(p,empty())
})
