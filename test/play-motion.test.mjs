import test from 'node:test'
import assert from 'node:assert/strict'
import {motion,origin,walkDelay} from '../src/play-motion.ts'

for(const width of [280,520,1140]){
 const size=width===280?46:78
 const track={size,ceiling:500,send:{x:6,y:128},left:66-width,
  spending:{x:-width*.34,y:126},today:{x:70-width,y:126}}
 const clip=(name,from=origin)=>{
  const frames=[]
  for(let i=0;i<5400;i++){
   const f=motion(track,name,i/60,from)
   frames.push(f)
   assert.ok(Number.isFinite(f.x+f.y+f.turn)&&f.x>=-width&&f.y<135)
   if(f.done)break
  }
  const end=frames.at(-1)
  assert.ok(end.done&&end.x===0&&end.y===0&&end.stand===0)
  return frames
 }
 const phases=frames=>Array.from(new Set(frames.map(f=>f.phase)))
 test('Both climbs face the panel until Tasky reaches the rim at width '+width,()=>{
  for(const name of ['tour','flower']){
   const frames=clip(name)
   const pivot=frames.filter(f=>f.phase==='facePanel')
   const climb=frames.filter(f=>f.phase==='climb')
   const turn=frames.filter(f=>f.phase==='turn')
   assert.ok(pivot.length>30&&climb.length>120&&turn.length>30)
   assert.ok(pivot.every((f,i)=>f.y===track.today.y&&(!i||f.back>=pivot[i-1].back)))
   assert.ok(climb.every(f=>f.back===1&&f.turn===0))
   assert.ok(turn.every((f,i)=>f.y===0&&(!i||f.back<=turn[i-1].back)))
   assert.ok(frames.filter(f=>f.phase==='walk').every(f=>f.back===0))
  }
 })
 test('Grounded walk across the buttons and rim at width '+width,()=>{
  const frames=clip('tour')
  assert.deepEqual(phases(frames),['lower','drop','shake','prepare','jump','land','buttons','facePanel','climb','turn','walk','sit'])
  for(const phase of ['walk','buttons']){
   const steps=frames.filter(f=>f.phase===phase)
   for(const [i,f] of steps.entries()){
    assert.ok(f.feet.some(foot=>foot.y<.01&&foot.y>-.01&&foot.load>=.5))
    for(const [j,foot] of f.feet.entries()){
     const last=steps[i-1],previous=last?.feet[j]
     if(previous?.load>0&&foot.load>0){
      const drift=f.x-last.x+(foot.x-previous.x)*size/440
      assert.ok(Math.abs(drift)<1e-6,'Planted foot slid by '+drift)
     }
    }
   }
   for(const j of [0,1])assert.ok(steps.some(f=>f.feet[j].y<-41))
  }
  assert.ok(frames.every(f=>Math.abs(f.tilt)<.25))
  assert.equal(frames.find(f=>f.phase==='shake').x,track.send.x)
  assert.equal(frames.find(f=>f.phase==='land').x,track.spending.x)
  assert.ok(frames.some(f=>f.phase==='shake'&&Math.abs(f.shake)>.8))
  const climbing=frames.filter(f=>f.phase==='climb')
  for(const j of [0,1]){
   assert.ok(climbing.some(f=>f.grip[j]>.95))
   assert.ok(climbing.some(f=>f.feet[j].y<-40))
  }
  assert.ok(climbing.every((f,i)=>i===0||f.y<=climbing[i-1].y))
 })
 test('Returning from a drag and carrying a flower at width '+width,()=>{
  const from={x:track.left,y:0}
  assert.equal(motion(track,'drag',.3,from).x,track.left)
  assert.deepEqual(phases(clip('return',from)),['balance','walk','sit'])
  const flower=clip('flower')
  assert.deepEqual(phases(flower),['flower','deliver','offer','slip','recover','facePanel','climb','turn','walk','sit'])
  assert.equal(flower.find(f=>f.phase==='recover').x,track.today.x)
  assert.ok(flower.some(f=>f.offer>.9&&f.hold>.9))
 })
 test('Each present has its own reaction at width '+width,()=>{
  assert.deepEqual(phases(clip('heart')),['hug','kiss','sit'])
  assert.deepEqual(phases(clip('sweet')),['hug','wave','sit'])
  assert.ok(clip('balloon').length>4.2*60)
  const high=clip('flight')
  assert.ok(Math.min(...high.map(f=>f.y))<-380)
  assert.ok(high.every(f=>f.y>=-track.ceiling&&f.x<=1))
  assert.ok(high[246].x<high[376].x&&high[376].x>high[460].x)
 })
}
test('Every automatic wait is between five and twenty minutes',()=>{
 const samples=Array.from({length:100},walkDelay)
 assert.ok(samples.every(ms=>ms>=300000&&ms<1200000))
 assert.ok(new Set(samples).size>1)
})
