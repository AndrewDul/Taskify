import test from 'node:test'
import assert from 'node:assert/strict'
import {runScenarios} from '../scripts/run-chat-scenarios.mjs'
import * as development from '../scripts/chat-scenarios.mjs'
import * as control from '../scripts/chat-scenarios-control.mjs'
import * as final from '../scripts/chat-scenarios-final.mjs'

// Scripted model output. A pass says that the application handles an answer,
// not that a language model would produce it.
test('at least five hundred distinct Polish and English conversations end in the expected plan',async()=>{
 const sets=[development.scenarios(),control.scenarios(),final.scenarios()],all=sets.flat()
 const words=all.map(s=>s.turns.map(t=>t.user||'').join('\n')+JSON.stringify(s.turns.map(t=>t.model)))
 assert.ok(all.length>=500)
 assert.equal(new Set(all.map(s=>s.id)).size,all.length)
 assert.ok(new Set(words).size>=500,'distinct '+new Set(words).size)
 assert.ok(Math.abs(all.filter(s=>s.en).length*2-all.length)<=20)
 const rows=[...await runScenarios(sets[0],development.clockAt),...await runScenarios(sets[1],control.clockAt),...await runScenarios(sets[2],final.clockAt)]
 assert.deepEqual(rows.filter(r=>!r.ok),[])
})
