import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {getCloudConfig,profileName,saveCloudProfile,requestAI} from '../server/cloud.mjs'

test('Windows protects a local AI profile and never overwrites it',{skip:process.platform!=='win32'},t=>{
 const folder=mkdtempSync(join(tmpdir(),'taskify-profile-'))
 t.after(()=>rmSync(folder,{recursive:true}))
 const sample={account:'0'.repeat(32),token:'test-only-credential-for-profile',free:true}
 saveCloudProfile(folder,sample)
 assert.equal(readFileSync(join(folder,profileName)).includes(sample.token),false)
 assert.deepEqual(getCloudConfig(folder,{}),sample)
 assert.equal(getCloudConfig(folder,{TASKIFY_TEST:'yes'}),null)
 assert.equal(getCloudConfig(folder,{CF_FREE_ONLY:'no'}),null)
 assert.throws(()=>saveCloudProfile(folder,sample),/EEXIST/)
})
test('cloud calls require a confirmed free profile and do not redirect authentication',async t=>{
 const mock=t.mock.method(globalThis,'fetch',async (url,options)=>{
  assert.equal(options.redirect,'error')
  return Response.json({result:{output_text:'OK'}})
 })
 const config={account:'f'.repeat(32),token:'test-only-credential-for-profile'}
 await assert.rejects(requestAI(config,{}))
 assert.equal(mock.mock.callCount(),0)
 assert.equal((await requestAI({...config,free:true},{})).text,'OK')
})
