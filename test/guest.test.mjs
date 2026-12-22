import test from 'node:test'
import assert from 'node:assert/strict'
import {empty,blank,dateKey,id} from '../shared/planner.ts'
import {readGuest,saveGuest,restoreGuest,PlanConflict} from '../src/guest.ts'

function fixture(){
 const entries=new Map()
 const store={getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,v)}
 let queue=Promise.resolve()
 const lock=write=>{const job=queue.then(write);queue=job.catch(()=>{});return job}
 return {store,entries,lock}
}
test('guest writers must still own the snapshot when their turn arrives',async()=>{
 const {store,lock}=fixture()
 const first=readGuest(store),second=readGuest(store)
 const [a,b]=await Promise.allSettled([saveGuest(store,first,{...empty(),memory:['first']},lock),saveGuest(store,second,empty(),lock)])
 assert.equal(a.status,'fulfilled')
 assert.ok(b.reason instanceof PlanConflict)
 assert.deepEqual(readGuest(store).plan.memory,['first'])
 const restored=await saveGuest(store,a.value,a.value.plan,lock)
 assert.notEqual(restored.raw,a.value.raw)
 await assert.rejects(saveGuest(store,a.value,empty(),lock),PlanConflict)
})
test('corrupt guest data stays intact through failed reads, invalid imports and storage errors',async()=>{
 const {store,entries,lock}=fixture()
 for(const broken of ['','{','null','{"items":[]}']){
  entries.set('guest',broken)
  assert.throws(()=>readGuest(store))
  await assert.rejects(restoreGuest(store,broken,'{}',lock))
  await assert.rejects(restoreGuest({...store,setItem(){throw Error('full')}},broken,JSON.stringify(empty()),lock))
  assert.equal(entries.get('guest'),broken)
 }
 const file=JSON.stringify({...empty(),memory:['restored']})
 const invalid={...empty(),items:[{...blank('Expense'),title:'Missing amount'}]}
 await assert.rejects(restoreGuest(store,entries.get('guest'),JSON.stringify(invalid),lock),/positive amount/)
 assert.equal(entries.size,1)
 await assert.rejects(restoreGuest(store,'older',file,lock),PlanConflict)
 const backup=entries.get('guest')
 await restoreGuest(store,backup,file,lock)
 assert.ok([...entries].some(([key,v])=>key.startsWith('taskify-recovery-')&&v===backup))
 assert.equal(readGuest(store).demo,false)
 assert.deepEqual(readGuest(store).plan.memory,['restored'])
})
test('old guest plans survive upgrades and starting empty is one atomic change',async()=>{
 const {store,entries,lock}=fixture()
 entries.set('guest',JSON.stringify(empty()))
 const old=readGuest(store)
 assert.equal(old.demo,true)
 await saveGuest(store,{...old,demo:false},empty(),lock)
 assert.equal(readGuest(store).demo,false)
 await assert.rejects(saveGuest(store,old,empty(),lock),PlanConflict)
})
test('a large guest workspace survives stale saves, repeated quota failures and restoration',async()=>{
 const data=new Map(),lock=async write=>write()
 let full=false
 const store={getItem:key=>data.get(key)??null,setItem(key,value){
  if(full&&key==='guest')throw Error('full')
  data.set(key,value)
 },removeItem:key=>data.delete(key)}
 const day=dateKey(),items=Array.from({length:5000},(_,n)=>({...blank('Task',day),title:'Task '+n}))
 const plan={...empty(),items,memory:Array.from({length:1000},(_,i)=>'Note '+i)}
 const saved=await saveGuest(store,{raw:null,demo:false},plan,lock)
 await assert.rejects(saveGuest(store,{raw:null,demo:false},empty(),lock),PlanConflict)
 data.set('guest','broken')
 const broken={...empty(),lastTasks:[id()]}
 await assert.rejects(restoreGuest(store,'broken',JSON.stringify(broken),lock),/missing/)
 full=true
 for(let n=0;n<3;n++)await assert.rejects(restoreGuest(store,'broken',saved.raw,lock),/full/)
 assert.equal(data.size,1)
 assert.equal(data.get('guest'),'broken')
 full=false
 await restoreGuest(store,'broken',saved.raw,lock)
 assert.deepEqual(readGuest(store).plan,plan)
 assert.equal(data.size,2)
})
