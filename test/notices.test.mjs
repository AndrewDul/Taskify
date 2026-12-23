import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync,copyFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {renderNotices} from '../scripts/notices.mjs'

const read=path=>readFileSync(path,'utf8').replace(/\r\n/g,'\n').trimEnd()
test('the browser and standalone planner carry the original licence texts',t=>{
 const root=mkdtempSync(join(tmpdir(),'taskify-notices-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const copy=file=>{
  mkdirSync(join(root,file,'..'),{recursive:true})
  copyFileSync(file,join(root,file))
 }
 const deps=Object.keys(JSON.parse(read('package.json')).dependencies)
 for(const pkg of [...deps,'scheduler']){
  for(const file of ['package.json',pkg==='minisearch'?'LICENSE.txt':'LICENSE'])copy('node_modules/'+pkg+'/'+file)
 }
 for(const path of ['package.json','LICENSE','THIRD_PARTY_NOTICES.txt','public/mark.svg','public/tasky.png'])copy(path)
 mkdirSync(join(root,'dist'))
 writeFileSync(join(root,'dist/index.html'),'<html><body>Demo</body></html>')
 const build=()=>spawnSync(process.execPath,['scripts/standalone.mjs'].map(file=>join(process.cwd(),file)),{cwd:root,encoding:'utf8'})
 const result=build()
 assert.equal(result.status,0,result.stderr)
 const html=read(join(root,'artifacts/Taskify.html'))
 assert.ok(html.includes(read('LICENSE')))
 assert.equal(read(join(root,'dist/LICENSE.txt')),read('LICENSE'))
 assert.equal(read(join(root,'dist/THIRD_PARTY_NOTICES.txt')),renderNotices().trimEnd())
 for(const pkg of [...deps,'scheduler']){
  assert.ok(html.includes(read('node_modules/'+pkg+(pkg==='minisearch'?'/LICENSE.txt':'/LICENSE'))),pkg)
 }
 writeFileSync(join(root,'THIRD_PARTY_NOTICES.txt'),'out of date')
 assert.match(build().stderr,/npm run notices/)
})
