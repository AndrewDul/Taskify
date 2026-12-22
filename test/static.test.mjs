import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {gunzipSync} from 'node:zlib'
import {staticAsset} from '../server/static.mjs'

test('only hashed static bundles use gzip and long-lived caching',t=>{
 const folder=mkdtempSync(join(tmpdir(),'taskify-assets-'))
 t.after(()=>rmSync(folder,{recursive:true,force:true}))
 mkdirSync(join(folder,'assets'))
 const file=join(folder,'assets','react-x7aF3B_z.js')
 const sample='console.log("Zażółć gęślą jaźń")'.repeat(100)
 writeFileSync(file,sample)
 const encoded=staticAsset(file,'text/javascript','br, gzip;q=0.8')
 assert.equal(encoded.headers['Content-Encoding'],'gzip')
 assert.equal(encoded.headers.Vary,'Accept-Encoding')
 assert.match(encoded.headers['Cache-Control'],/immutable/)
 assert.equal(gunzipSync(encoded.data).toString(),sample)
 assert.ok(encoded.data.length<Buffer.byteLength(sample))
 for(const accept of ['','br','gzip;q=0','gzip;q=0.000, br'])assert.equal(staticAsset(file,'text/javascript',accept).data.toString(),sample)
 const html=join(folder,'index.html')
 writeFileSync(html,sample)
 assert.equal(staticAsset(html,'text/html','gzip').headers['Cache-Control'],'no-cache')
 writeFileSync(html,'updated')
 assert.equal(staticAsset(html,'text/html','gzip').data.toString(),'updated')
})
