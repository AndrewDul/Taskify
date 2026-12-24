// Writes docs/format-coverage.md from the list of capabilities. A test compares both.
//   node scripts/format-coverage.mjs
import {writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {capabilities,reads} from './format-capabilities.mjs'

const code=text=>'`'+text.replaceAll('|','\\|')+'`'
export function coverage(){
 const areas=[...new Set(capabilities.map(c=>c.area))],of=a=>capabilities.filter(c=>c.area===a),names=(list)=>[...new Set(list)].map(code).join(' ')
 return ['# What both answer formats can do','','This table comes from [one list of capabilities](../scripts/format-capabilities.mjs). A [test](../test/format-coverage.test.mjs) runs each line in both formats and compares the draft, the views and the lists. It also fails if an action of the present format or an argument of a tool is missing here.','',
  '| Area | Functions | A, actions | B, tools |','| --- | ---: | --- | --- |',
  ...areas.map(a=>'| '+a+' | '+of(a).length+' | '+names(of(a).flatMap(c=>c.list.map(x=>x[0])))+' | '+names(of(a).flatMap(c=>c.tools.map(x=>x[0])))+' |'),
  '| Saved data | '+reads.length+' | `read` | `read_data` |','| Message, wishes, conversation, question, refusal | 5 | first element, `wants`, `talk`, `ask`, `no` | `note_wishes` |','',
  ...areas.flatMap(a=>['## '+a,'','| Function | A | B |','| --- | --- | --- |',...of(a).map(c=>'| '+c.name+' | '+c.list.map(x=>code(JSON.stringify(x))).join(' ')+' | '+c.tools.map(([n,x])=>code(n+' '+JSON.stringify(x))).join(' ')+' |'),'']),
  '## Saved data','','| Function | A | B |','| --- | --- | --- |',...reads.map(([t,a,b])=>'| Read '+t+' | '+code(JSON.stringify(a))+' | '+code('read_data '+JSON.stringify(b))+' |'),''].join('\n')
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)writeFileSync('docs/format-coverage.md',coverage())
