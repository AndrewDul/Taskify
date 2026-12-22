import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {dirname,resolve} from 'node:path'
import {blank,empty} from '../shared/planner.ts'
import {approve,revise,talk} from '../shared/tasky.ts'

const read=file=>readFileSync(file,'utf8')

test('the example in the readme leaves both breaks and the meeting intact',()=>{
 const now=new Date('2027-05-12T12:00:00')
 const plan=empty()
 const meeting={...blank('Event','2027-05-13','Work'),title:'Team meeting',time:'18:00',duration:60}
 plan.items.push(meeting)
 const readme=read('README.md')
 const prompt=readme.match(/^> (Tomorrow,.*)$/m)[1]
 const edit=readme.match(/Try “(Change the second block[^”]+)”/)[1]
 const draft=talk(prompt,plan,now).change
 assert.deepEqual(draft.items.map(i=>[i.date,i.time,i.duration]),[
  ['2027-05-13','17:00',45],['2027-05-13','19:15',45]
 ])
 const revised=revise(edit,draft,now,plan).change
 assert.equal(revised.items[1].priority,'High')
 assert.equal(revised.items[0].priority,draft.items[0].priority)
 assert.deepEqual(plan.items,[meeting])
 assert.equal(approve(plan,revised).items.length,3)
})

test('local documentation links and images resolve in a fresh checkout',()=>{
 for(const file of ['README.md','CONTRIBUTING.md','CHANGELOG.md','ROADMAP.md','docs/memory.md','docs/architecture.md']){
  for(const [,url] of read(file).matchAll(/(?:\]\(|(?:src|href)=")([^)"\s]+)/g)){
   if(/^https?:\/\//.test(url))continue
   const [target,anchor]=url.split('#')
   const path=resolve(dirname(file),target||file)
   assert.ok(existsSync(path),file+' links to '+url)
   if(anchor){
    const headings=[...read(path).matchAll(/^#+ (.+)$/gm)].map(m=>m[1].trim().toLowerCase().replaceAll(' ','-'))
    assert.ok(headings.includes(anchor),file+' links to '+url)
   }
  }
 }
})
