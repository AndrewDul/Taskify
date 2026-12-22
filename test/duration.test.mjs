import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {build} from 'esbuild'
import {blank,empty,eventData,finishAt,planSchema} from '../shared/planner.ts'

const {outputFiles}=await build({
 entryPoints:['src/duration.tsx'],bundle:true,format:'cjs',packages:'external',platform:'node',write:false
})
const target={exports:{}}
new Function('module','exports','require',outputFiles[0].text)(target,target.exports,createRequire(import.meta.url))
const {DurationPicker,durationMinutes,formatDuration}=target.exports
const date='2027-02-10'
const render=props=>renderToStaticMarkup(createElement(DurationPicker,{date,time:'14:00',initial:240,...props}))

test('four hours survive saving and reopening and match the calendar export',()=>{
 const session={...blank('Study',date),title:'Robotics',time:'14:00',duration:durationMinutes('4','00')}
 const saved=JSON.stringify({...empty(),items:[session]})
 const [item]=planSchema.parse(JSON.parse(saved)).items
 assert.equal(item.duration,240)
 assert.equal(eventData(item).stop,date+'T18:00:00')
 const view=render({initial:item.duration})
 assert.match(view,/Hours<input[^>]*value="4"/)
 assert.match(view,/Minutes<input[^>]*value="00"/)
 assert.match(view,/>18:00<\/output>/)
 assert.match(view,/aria-pressed="true">4 h</)
 assert.deepEqual([...view.matchAll(/aria-pressed="\w+">([^<]+)/g)].map(m=>m[1]),['15 min','30 min','1 h','2 h','4 h'])
})

test('the picker accepts whole minutes up to a day without rolling invalid fields over',()=>{
 for(const [h,m,total] of [['','1',1],['0','05',5],['4','',240],['1','30',90],['23','59',1439],['24','00',1440]]){
  assert.equal(durationMinutes(h,m),total)
 }
 for(const [h,m] of [['',''],['0','00'],['-1','30'],['1','60'],['1.5','0'],['2','1e1'],['24','01'],['25','']]){
  assert.equal(durationMinutes(h,m),0)
 }
 assert.equal(formatDuration(90),'1 h 30 min')
 assert.equal(formatDuration(45),'45 min')
})

test('midnight is marked, untimed sessions have no implied start and actual time stays optional',()=>{
 assert.deepEqual(finishAt(date,'22:00',240),{date:'2027-02-11',time:'02:00'})
 assert.match(render({time:'22:00'}),/02:00<small>next day/)
 assert.match(render({time:'23:30',initial:30,pl:true}),/00:00<small>nast. dnia/)
 assert.match(render({time:''}),/>—<\/output>/)
 const actual=render({actual:true,initial:undefined})
 assert.match(actual,/Actual duration \(optional\)/)
 assert.doesNotMatch(actual,/role="alert"|<output|type="time"|aria-pressed="true"/)
})
