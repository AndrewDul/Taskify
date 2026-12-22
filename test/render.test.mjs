import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {build} from 'esbuild'
import {createRequire} from 'node:module'

test('the offline React view renders for a demo and a blank workspace',async()=>{
 const {outputFiles}=await build({entryPoints:['src/main.tsx'],bundle:true,format:'cjs',packages:'external',platform:'node',loader:{'.css':'empty'},write:false})
 const target={exports:{}}
 globalThis.window={addEventListener(){}}
 globalThis.location={protocol:'file:'}
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{}})
 const create=new Function('module','exports','require',outputFiles[0].text)
 create(target,target.exports,createRequire(import.meta.url))
 const render=()=>renderToStaticMarkup(createElement(target.exports.App))
 const demo=render()
 for(const label of ['Robotics lab','Ask Tasky','Schedule','Daily progress','Priority tasks','Local commands','Andrew'])assert.ok(demo.includes(label),label)
 localStorage.started='yes'
 const blank=render()
 assert.doesNotMatch(blank,/Robotics lab/)
 assert.match(blank,/Your schedule is clear/)
})
