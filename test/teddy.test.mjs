import test from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {gestureSeconds,pickGesture,pose,renderTeddy} from '../src/teddy.ts'

test('Tasky looks up to think, follows typing and ends a celebration at rest',()=>{
 assert.ok(pose('thinking',.44).gazeY<0)
 assert.ok(pose('listening',.44).gazeY>0)
 assert.ok(pose('cheer',.74).happy>.85)
 assert.ok(pose('cheer',.74).jump>0)
 assert.ok(pose('cheer',1.9).jump<.001)
 assert.equal(pose('idle',0).jump,0)
})

test('Tasky looks down the input line, then springs up and lands when a message leaves',()=>{
 const left=pose('listening',.8),right=pose('listening',.3)
 assert.ok(left.gazeX<right.gazeX&&right.gazeX<0)
 assert.ok(left.pitch>0&&left.gazeY>0)
 const send=pose('send',.25)
 assert.ok(send.jump>20&&send.lift>0&&send.pitch<0)
 assert.ok(pose('send',.52).jump<.001)
})

test('idle gestures are distinct, finish at rest and never repeat immediately',()=>{
 const rest=pose('idle',0)
 const poses=new Set()
 for(const name of ['look','tilt','stretch','doze']){
  const mid=pose('idle',gestureSeconds/2,0,name)
  assert.notDeepEqual(mid,rest)
  poses.add(JSON.stringify(mid))
  for(const [key,value] of Object.entries(pose('idle',gestureSeconds,0,name))){
   assert.ok(Math.abs(value-rest[key])<.001,key)
  }
  assert.notEqual(pickGesture(name),name)
  assert.deepEqual(pose('thinking',.5,0,name),pose('thinking',.5))
 }
 assert.equal(poses.size,4)
})

test('the animated face blinks on the visor without changing the original plush texture',async()=>{
 const original=await sharp('public/tasky.png').resize(440).ensureAlpha().raw().toBuffer()
 const texture=new Uint8ClampedArray(original)
 const draw=renderTeddy(texture,440,220)
 const frame=(m,t,blink=0)=>draw(pose(m,t,blink)).slice()
 const open=frame('idle',0),closed=frame('idle',0,1)
 const bright=img=>{
  let count=0
  for(let y=76;y<100;y++)for(let x=65;x<155;x++)if(img[(y*220+x)*4]>191)count++
  return count
 }
 assert.ok(bright(open)>80)
 assert.ok(bright(closed)<bright(open)/3)
 for(const expression of ['thinking','listening','reply','cheer']){
  const result=frame(expression,.67)
  assert.notDeepEqual(result,open)
  assert.equal(result[3],0)
  // The source visor is slightly translucent. Projection samples nearby pixels.
  assert.ok(Math.abs(result[(110*220+110)*4+3]-original[(220*440+220)*4+3])<4)
 }
 assert.deepEqual(Buffer.from(texture),original)
})
test('Tasky closes both eyes to sleep, checks the clock and raises a paw when puzzled',()=>{
 assert.equal(pose('sleep',1).blink,1)
 assert.ok(pose('clock',1.4).gazeY>6)
 assert.ok(pose('puzzled',.7).paw>1)
 assert.equal(pose('idle',1).paw,0)
})
