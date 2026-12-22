import assert from 'node:assert/strict'
import test from 'node:test'
import {empty,planSchema} from '../shared/planner.ts'
import {approve} from '../shared/tasky.ts'
import {personal} from '../shared/guidance.ts'
import {feedbackFor,offerAllowed,outreachTurn,policy} from '../shared/outreach.ts'

const set=(p,q)=>planSchema.parse(approve(p,outreachTurn(q,p).change))
const start=set(empty(),'Wlacz adaptacyjne sugestie')
const time=(d,h=10)=>new Date(2026,3,d,h)
const respond=(p,d,ok=false,h=10)=>planSchema.parse({...p,outreach:feedbackFor(p,time(d,h),ok)})
test('refusals increase the gap only with consent, and old feedback expires',()=>{
 assert.equal(feedbackFor({...empty(),suggestions:'on'},time(1),false),undefined)
 const once=respond(start,1)
 assert.equal(offerAllowed(once,time(1,18)),false)
 const twice=respond(once,2)
 assert.equal(offerAllowed(twice,time(4)),false)
 assert.equal(offerAllowed(twice,time(5)),true)
 const third=respond(twice,5)
 assert.equal(policy(third,'2026-04-06').days,7)
 assert.equal(policy(third,'2026-06-01').days,1)
 assert.equal(policy(respond(third,12,true),'2026-04-13').days,1)
 assert.equal(approve(third,personal('Wyłącz sugestie',third).change).outreach,undefined)
 assert.equal(set(third,'Disable adaptive suggestions').outreach.responses.length,0)
})
test('accepted times guide future questions and manual choices take precedence',()=>{
 const morning=respond(respond(start,1,true),2,true)
 assert.equal(offerAllowed(morning,time(3,17)),false)
 const evening=set(morning,'Proponuj mi pomoc wieczorem')
 assert.equal(offerAllowed(evening,time(3,10)),false)
 assert.equal(offerAllowed(evening,time(3,18)),true)
 assert.equal(offerAllowed({...evening,snoozeUntil:'2026-04-15'},time(3,18)),false)
 assert.equal(offerAllowed(set(evening,'Offer suggestions every 5 days'),time(5,18)),false)
 assert.equal(outreachTurn('Sugestie co 50 dni',start).change,undefined)
 assert.equal(set(evening,'Reset suggestion settings').outreach,undefined)
 assert.notEqual(start.outreach.id,set(empty(),'Enable adaptive suggestions').outreach.id)
})
