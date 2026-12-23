import test from 'node:test'
import assert from 'node:assert/strict'
import {motion,origin} from '../src/play-motion.ts'

for(const width of [280,520,1140]){
 const send={x:12,y:126}
 const track={size:width<300?46:78,send,left:70-width,edge:33,
  well:[{x:19,y:123},{x:47-width,y:123}],
  buttons:[{x:55-width,y:126},{x:106-width,y:126},{x:-40,y:126},send]}
 test('Tasky visits each control and settles on the rim at width '+width,()=>{
  const phases=new Set(),visited=new Set()
  let previous
  for(let i=0;i<2400;i++){
   const f=motion(track,'tour',i/60)
   phases.add(f.phase)
   assert.ok(f.scale>0&&f.scale<=1)
   assert.ok(f.x>=-width&&f.x<56&&f.y<=140)
   if(previous)assert.ok(Math.hypot(f.x-previous.x,f.y-previous.y)<14)
   if(f.phase==='step'||f.phase==='patter'){
    for(const p of track.buttons)if(Math.hypot(f.x-p.x,f.y-p.y)<2)visited.add(p)
   }
   previous=f
   if(f.done)break
  }
  assert.deepEqual([...phases],['drop','roll','crawl','step','patter','climb','walk','settle'])
  assert.equal(visited.size,track.buttons.length)
  assert.deepEqual([previous.x,previous.y,previous.scale,previous.done],[0,0,1,true])
 })
 test('Dragging across '+width+' pixels leads to a walk and a soft landing',()=>{
  const at={x:track.left,y:0}
  const end=.8+Math.abs(track.left)/176
  assert.equal(motion(track,'drag',.3,at).x,track.left)
  assert.equal(motion(track,'return',0,at).x,at.x)
  assert.equal(motion(track,'return',end/2,at).stand,1)
  assert.ok(motion(track,'return',end+.1,at).squish>0)
  assert.equal(motion(track,'return',end+1,at).done,true)
 })
 test('Gifts lead to kisses and a return to the normal pose at '+width,()=>{
  for(const gift of ['heart','sweet','flower','balloon']){
   assert.equal(motion(track,gift,1).hold,1)
   assert.equal(motion(track,gift,3).fly>0,gift==='balloon')
   assert.ok(motion(track,gift,4).kiss>0)
   const f=motion(track,gift,6)
   assert.deepEqual([f.x,Math.abs(f.y),f.done],[origin.x,origin.y,true])
  }
 })
}
