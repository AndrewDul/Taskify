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
 assert.equal((demo.match(/aria-label="Ask Tasky"/g)||[]).length,1)
 assert.match(demo,/class="taskyAvatar"/)
 assert.match(demo,/class="teddy" data-mood="idle"/)
 assert.match(demo,/src="\/tasky.png"/)
 assert.equal((demo.match(/<canvas /g)||[]).length,1)
 assert.doesNotMatch(demo,/class="mobile dock"/)
 assert.match(demo,/aria-controls="plannerMenu"/)
 assert.match(demo,/id="plannerMenu"/)
 assert.doesNotMatch(demo,/class="refractions"/)
 assert.match(demo,/class="composerWrap"><svg class="ribbon".*?<div class="composer"><svg class="neuralCorner"/s)
 assert.equal((demo.match(/class="neuralSignal"/g)||[]).length,4)
 assert.match(demo,/aria-expanded="false" aria-controls="dayOverview"/)
 assert.match(demo,/id="dayOverview"[^>]*inert=""[^>]*aria-hidden="true"/)
 assert.doesNotMatch(demo,/role="dialog"/)
 localStorage.started='yes'
 const blank=render()
 assert.doesNotMatch(blank,/Robotics lab/)
 assert.match(blank,/Your schedule is clear/)
})
