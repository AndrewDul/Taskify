import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const read=label=>JSON.parse(readFileSync('artifacts/'+label+'.json','utf8'))
const before=read('before'),after=read('after')
assert.equal(before.length,500)
assert.equal(after.length,before.length)
for(const [index,r] of before.entries()){
 assert.equal(r.family*10+r.n,index)
 for(const key of ['family','n','mobile','locale','dev'])assert.equal(r[key],after[index][key])
}
const families=['Follow-ups','Lists','Recall','Replanning','Navigation','Review','Outages']
const category=n=>[10,20,28,36,42,47,50].findIndex(limit=>n<limit)
const pct=(rows,p)=>{
 const times=rows.map(r=>r.ms).filter(Number.isFinite).sort((a,b)=>a-b)
 return times[Math.ceil(times.length*p)-1]
}
const groups=[...families.map((name,i)=>[name,r=>category(r.family)===i]),
 ['Desktop',r=>!r.mobile],['Phone emulation',r=>r.mobile],['Development',r=>r.dev],['Other families',r=>!r.dev],['Overall',()=>true]]
console.table(groups.map(([name,test])=>({
 name,cases:before.filter(test).length,before:before.filter(r=>test(r)&&r.ok).length,after:after.filter(r=>test(r)&&r.ok).length,
 improved:before.filter((r,i)=>test(r)&&!r.ok&&after[i].ok).length,lost:before.filter((r,i)=>test(r)&&r.ok&&!after[i].ok).length
})))
for(const [label,data] of [['Reference',before],['Candidate',after]]){
 console.log(label,'elapsed per input sequence, excluding page load and final review (ms)',pct(data,.5),pct(data,.95))
 assert.ok(!data.some(r=>r.error||r.errors?.length),'Resolve browser errors before drawing conclusions')
}
assert.ok(!before.some((r,i)=>r.ok&&!after[i].ok),'A previously passing case failed')
