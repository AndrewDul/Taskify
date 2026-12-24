import test from 'node:test'
import assert from 'node:assert/strict'
import {capabilities,draft,now,plan,reads} from '../scripts/format-capabilities.mjs'
import {decodeTurn,tools as actions} from '../server/turn.mjs'
import {toActions,toolList,toolNames} from '../server/tools.mjs'
import {operations} from '../server/intents.mjs'
import {approve} from '../shared/tasky.ts'
import {readFileSync} from 'node:fs'
import {coverage} from '../scripts/format-coverage.mjs'

const plain=value=>JSON.stringify(value,(k,v)=>['trace','said'].includes(k)?undefined:v).replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g,(m=>id=>m.get(id)||(m.set(id,'id'+m.size),m.get(id)))(new Map()))
test('every capability gives the same result in both formats',()=>{
 for(const c of capabilities){
  let p=plan()
  if(c.hidden)p=approve(p,decodeTurn(['',['section','Insights','hide']],p,now).change)
  const pending=c.draft?draft():[],run=calls=>decodeTurn(['OK',...calls],p,now,'2031-02-03',true,pending)
  const a=run(c.list),b=run(c.tools.flatMap(([name,args])=>toActions(name,args).actions))
  assert.equal(plain(b),plain(a),c.area+' · '+c.name)
  assert.ok(a.change||a.views.length||a.local||a.screen||a.cancel||a.dropPrivate,c.name+' does something')
 }
})
test('the published table shows the tested list',()=>assert.equal(readFileSync('docs/format-coverage.md','utf8').replaceAll('\r\n','\n'),coverage()))
test('nothing of the present format is left out, and every tool is used',()=>{
 const covered=new Set(capabilities.flatMap(c=>c.list.map(a=>a[0])))
 assert.deepEqual(actions.filter(a=>!covered.has(a)&&!['read','wants'].includes(a)),[])
 assert.deepEqual(Object.keys(operations).filter(o=>!covered.has(o)),[])
 const used=new Set(['read_data',...capabilities.flatMap(c=>c.tools.map(t=>t[0]))])
 assert.equal(toolNames.length,15);assert.deepEqual(toolNames.filter(t=>!used.has(t)),[])
 for(const [topic,row,args] of reads)assert.deepEqual(toActions('read_data',args).actions,[row],topic)
 // Every argument of every tool appears in at least one capability.
 const seen=new Set([...capabilities.flatMap(c=>c.tools),...reads.map(r=>['read_data',r[2]])].flatMap(([name,args])=>Object.keys(args).map(k=>name+'.'+k)))
 const all=toolList.flatMap(({function:f})=>Object.keys(f.parameters.properties).map(k=>f.name+'.'+k)).filter(k=>k!=='note_wishes.reply')
 assert.deepEqual(all.filter(k=>!seen.has(k)),[])
})
