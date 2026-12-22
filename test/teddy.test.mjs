import test from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {pose,renderTeddy} from '../src/teddy.ts'

test('Tasky looks up to think, follows typing and ends a celebration at rest',()=>{
 assert.ok(pose('thinking',.44).gazeY<0)
 assert.ok(pose('listening',.44).gazeY>0)
 assert.ok(pose('cheer',.74).happy>.85)
 assert.ok(pose('cheer',.74).jump>0)
 assert.ok(pose('cheer',1.9).jump<.001)
 assert.equal(pose('idle',0).jump,0)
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
