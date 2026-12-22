// Only the page number and owner are indexed. Keep the words inside the
// authenticated ciphertext. A calendar edit usually changes no memory pages.
const pageSize=32
export function planStore(db,seal,open){
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS tasky_memory(
  uid INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  page INTEGER NOT NULL,
  box BLOB NOT NULL,
  PRIMARY KEY(uid,page)
 ) WITHOUT ROWID;`)
 const get=db.prepare('SELECT page,box FROM tasky_memory WHERE uid=? ORDER BY page')
 const save=db.prepare('INSERT INTO tasky_memory(uid,page,box) VALUES(?,?,?) ON CONFLICT(uid,page) DO UPDATE SET box=excluded.box')
 const trim=db.prepare('DELETE FROM tasky_memory WHERE uid=? AND page>=?')
 const update=db.prepare('UPDATE users SET box=?,rev=rev+1 WHERE id=? AND rev=?')
 const aad=(uid,page)=>'tasky-memory/'+uid+'/'+page
 function read(user){
  const {notebook,...plan}=open(user.id,user.box)
  // Earlier accounts keep their inline notes until the next successful save.
  if(!notebook)return plan
  const rows=get.all(user.id)
  if(rows.length!==notebook.pages)throw Error('Incomplete memory')
  const values=rows.flatMap(({page,box},index)=>{
   if(page!==index)throw Error('Missing memory page')
   return open(aad(user.id,page),box)
  })
  if(values.length!==notebook.count)throw Error('Incomplete notes')
  plan.memory=values.slice(0,notebook.notes)
  if(notebook.hasTopics)plan.openTopics=values.slice(notebook.notes)
  return plan
 }
 function write(uid,revision,{memory,openTopics,...plan}){
  const values=memory.concat(openTopics||[])
  const notebook={notes:memory.length,hasTopics:!!openTopics,count:values.length,pages:Math.ceil(values.length/pageSize)}
  db.exec('BEGIN IMMEDIATE')
  try{
   if(!update.run(seal(uid,{...plan,notebook}),uid,revision).changes){
    db.exec('ROLLBACK')
    return false
   }
   const existing=get.all(uid)
   for(let page=0;page<notebook.pages;page++){
    const data=values.slice(page*pageSize,(page+1)*pageSize)
    const key=aad(uid,page)
    const row=existing[page]
    if(row?.page===page){
     const previous=open(key,row.box)
     if(data.length===previous.length&&data.every((v,i)=>v===previous[i]))continue
    }
    save.run(uid,page,seal(key,data))
   }
   trim.run(uid,notebook.pages)
   db.exec('COMMIT')
   return true
  }catch(error){
   db.exec('ROLLBACK')
   throw error
  }
 }
 return {read,write}
}
