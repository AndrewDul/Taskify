import test from 'node:test'
import assert from 'node:assert/strict'
import {clockAt,scenarios} from '../scripts/answer-control-cases.mjs'
import {runScenarios} from '../scripts/run-chat-scenarios.mjs'

test('conversations written after the code was frozen end as wished',async()=>{
 const rows=await runScenarios(scenarios(),clockAt)
 assert.ok(rows.length>=29)
 assert.deepEqual(rows.filter(r=>!r.ok),[])
})
