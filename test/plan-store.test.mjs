import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {empty} from '../shared/planner.ts'
import {planStore} from '../server/plan-store.mjs'

// Transparent test codec so the fixture can inspect the exact migration.
// The HTTP account test checks the real encrypted database.
test('legacy plans migrate lazily and only changed notebook pages are rewritten',t=>{
 const db=new DatabaseSync(':memory:')
 t.after(()=>db.close())
 db.exec('CREATE TABLE users(id INTEGER PRIMARY KEY,box BLOB,rev INTEGER DEFAULT 0)')
 const seal=(owner,data)=>Buffer.from(JSON.stringify([owner,data]))
 function open(owner,box){
  const [key,value]=JSON.parse(Buffer.from(box).toString())
  assert.equal(key,owner)
  return value
 }
 const insert=db.prepare('INSERT INTO users(id,box) VALUES(?,?)')
 const legacy={...empty(),memory:['old note'],openTopics:['trip']}
 insert.run(1,seal(1,legacy))
 insert.run(2,seal(2,empty()))
 const row=(id=1)=>db.prepare('SELECT * FROM users WHERE id=?').get(id)
 const writes=[]
 const store=planStore(db,(key,v)=>{writes.push(key);return seal(key,v)},open)
 const read=()=>store.read(row())
 assert.deepEqual(read(),legacy)
 assert.equal(row().rev,0)
 const updated={...legacy,memory:Array.from({length:1000},(_,i)=>'note '+i)}
 assert.equal(store.write(1,0,updated),true)
 assert.deepEqual(read(),updated)
 assert.equal(open(1,row().box).memory,undefined)
 assert.equal(open(1,row().box).openTopics,undefined)
 assert.deepEqual(store.read(row(2)),empty())
 assert.equal(store.write(1,0,empty()),false)
 assert.deepEqual(read(),updated)
 writes.length=0
 updated.groups.push('Travel')
 store.write(1,1,updated)
 assert.deepEqual(writes,[1])
 updated.memory[200]='correction'
 store.write(1,2,updated)
 assert.equal(writes.length,3)
 assert.deepEqual(planStore(db,seal,open).read(row()),updated)
 db.exec(`CREATE TRIGGER simulate_failure BEFORE UPDATE ON tasky_memory
 WHEN NEW.page=1 BEGIN SELECT RAISE(ABORT,'write failed'); END;`)
 assert.throws(()=>store.write(1,3,{...updated,memory:updated.memory.slice(1)}),/write failed/)
 assert.equal(row().rev,3)
 assert.deepEqual(read(),updated)
 db.exec('DROP TRIGGER simulate_failure')
 const pages=()=>db.prepare('SELECT count(*) n FROM tasky_memory').get().n
 store.write(2,0,legacy)
 store.write(1,3,empty())
 assert.equal(pages(),1)
 assert.deepEqual(read(),empty())
 assert.deepEqual(store.read(row(2)),legacy)
 db.exec('DELETE FROM users WHERE id=2')
 assert.equal(pages(),0)
})
