// Opt-in end-to-end check. Only the installed local model sees the synthetic text.
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {chromium} from 'playwright-core'
import {detect} from '../server/local-model.mjs'
import {checkInterpretation} from './check-interpretation.mjs'

const selected=await detect(true)
assert.ok(selected,'Connect a supported local Ollama model first')
const folder=mkdtempSync(join(tmpdir(),'taskify-interpret-'))
Object.assign(process.env,{TASKIFY_TEST:'yes',TASKIFY_DATA:folder,CF_FREE_ONLY:'no'})
const {server}=await import('../server/main.mjs')
let browser
try{
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 const url='http://127.0.0.1:'+server.address().port
 const errors=[]
 browser=await chromium.launch()
 await checkInterpretation(browser,url,errors,selected)
 assert.deepEqual(errors,[])
}finally{
 await browser?.close()
 await new Promise(resolve=>server.close(resolve))
 rmSync(folder,{recursive:true,force:true})
}
