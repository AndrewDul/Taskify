import test from 'node:test'
import assert from 'node:assert/strict'
import {load,recording,replayAll,situations,summary} from '../scripts/replay-answers.mjs'

const rows=await replayAll(await load(),situations()),row=id=>rows.find(r=>r.id.startsWith(id+' ')),met=r=>r.asks.filter(a=>a.met).map(a=>a.name)
test('all recorded conversations, messages and answers are present',()=>{
 const messages=recording.conversations.flatMap(c=>c.messages)
 assert.deepEqual([recording.conversations.length,messages.length,messages.flatMap(m=>m.requests).length],[40,49,89])
})
test('answers that were readable end in the wished state without a retry',()=>{
 for(const id of ['01','02','05','09','10','11','14','17','19','20','21','22','25','27','28','30','32','35','38','40']){
  const r=row(id)
  assert.deepEqual([r.live,r.retried,r.asks.every(a=>a.met)],[false,false,true],r.id+' '+JSON.stringify(r.asks))
 }
 assert.ok(summary(rows).retries<=10)
})
test('a situation that was never recorded is not counted as a success',()=>{
 for(const r of rows.filter(r=>r.live)){assert.equal(r.ok,false);assert.equal(met(r).length,0)}
 assert.deepEqual(rows.filter(r=>r.live).map(r=>r.id.slice(0,2)),['03','16','18','23','24','31','33','34'])
})
test('entries without a title and doubtful values stay out of the plan',()=>{
 for(const id of ['08','12','37','39'])assert.equal(row(id).unchanged,true,id)
})
test('no answer changes something that nobody asked for',()=>{
 const wished=['05','06','13','14','15','17','19','20','23','30','32','36']
 for(const r of rows)if(!wished.includes(r.id.slice(0,2)))assert.equal(r.unchanged,true,r.id)
 for(const m of rows.flatMap(r=>r.log).filter(m=>m.save==='saved'))assert.equal(m.state,'verified')
})
test('what the person reads holds no notation and no false report',()=>{
 const shown=rows.flatMap(r=>r.log.map(m=>[r.id,m.shown||'']))
 for(const [id,text] of shown){
  assert.doesNotMatch(text,/<\||\["|"reply"|#\d|^(?:question|reply)$|We need|commentary/,id)
 }
 // Nothing was drafted for the concert, so nothing may sound added.
 assert.doesNotMatch(row('07').log[0].shown,/added/)
 assert.match(row('07').log[0].shown,/not drafted/)
 // The parcel has an hour but no alert.
 assert.deepEqual(met(row('36')),['laundry done','parcel entry'])
 assert.match(row('36').log[1].shown,/No reminder is set/)
})
