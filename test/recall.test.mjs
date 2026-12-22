import {test} from 'node:test'
import assert from 'node:assert/strict'
import {empty,blank,dateKey,shift} from '../shared/planner.ts'
import {approve,context,decode,modelInput,talk} from '../shared/tasky.ts'
import {appendTurn,chatHistory,compactHistory,decisionDraft,emptyChat} from '../shared/conversation.ts'

const say=(chat,text,me=true,omit=false)=>appendTurn(chat,{text,me,omit})
const save='Zapamiętaj ustalenia o projekcie Latarnia'
const query='Co ustaliliśmy o projekcie Latarnia?'
test('similarly named projects keep distinct deadlines in drafts, compressed history and model context',()=>{
 const first='Termin projektu ROS to 2028-01-15'
 const second='Termin projektu ROS 2 to 2028-04-15'
 const chat=say(say(emptyChat(),first),second)
 let p=empty()
 for(const [name,statement] of [['ROS',first],['ROS 2',second]]){
  const r=decisionDraft(chat,'Zapamiętaj ustalenia o projekcie '+name,p.memory)
  assert.equal(r.change.memory,'Ustalenia · '+name+'\n'+statement)
  p=approve(p,r.change)
 }
 assert.equal(chatHistory(chat,'Jakie są terminy?').length,2)
 assert.deepEqual(context(p,'Zaplanuj ROS 2','Wczoraj ROS').preferences,[p.memory[1]])
 assert.deepEqual(context(p,'Plan na projekt ROS','ROS 2').preferences,[p.memory[0]])
 for(const name of ['ROS 3','ROSA','Orion']){
  assert.deepEqual(context(p,'Kiedy kończymy projekt '+name+'?','ROS').preferences,[])
 }
 assert.equal(decisionDraft(say(emptyChat(),second),'Zapamiętaj ustalenia o projekcie ROS',[]).change,undefined)
})
test('only public overnight work reaches the next day model context',()=>{
 const date=shift(dateKey(),-1)
 const overnight={...blank('Event',date),title:'Night shift',time:'23:00',duration:120}
 const hidden={...blank('Study',date),title:'Quiet time',time:'21:00',duration:240,private:true}
 const p={...empty(),items:[overnight,hidden]}
 assert.deepEqual(context(p,'Plan today').schedule.map(i=>i.title),['Night shift'])
 overnight.checks=[date]
 assert.deepEqual(context(p,'Plan today').schedule,[])
})
test('a clear date triggers a local offer, never a silent change or a hidden calendar entry',()=>{
 const today=new Date('2027-03-20T08:00')
 const p=empty()
 const first=talk('Termin projektu Latarnia to 2027-06-09.',p,today)
 assert.ok(first.change.memory)
 assert.deepEqual(p.memory,[])
 const saved=approve(p,first.change)
 const later=talk('Jednak termin projektu Latarnia to 2027-06-13.',saved,today)
 assert.match(later.text,/Zastąpić/)
 const corrected=approve(saved,later.change)
 assert.equal(corrected.memory.length,1)
 assert.equal(corrected.items.length,0)
 assert.doesNotMatch(talk(query,corrected,today).text,/06-09/)
 assert.ok(talk('The deadline for project Beacon is 2027-04-30.',p,today).change.memory)
 for(const line of ['Termin projektu Latarnia to 2027-04-31.','Termin projektu Latarnia to 2027-01-01.',
  'Czy termin projektu Latarnia to 2027-06-09?', 'Nie zapisuj. Termin projektu Latarnia to 2027-06-09.'])
  assert.equal(talk(line,p,today)?.change,undefined)
})
test('an explicit unknown answer cannot smuggle a change outside the proposal schema',()=>{
 assert.deepEqual(decode('Nie wiem'),{text:'Nie wiem'})
 assert.deepEqual(decode('I don’t know.'),{text:'I don’t know.'})
 assert.throws(()=>decode('Nie wiem. Zapisano spotkanie.'))
 assert.throws(()=>decode('Task saved'))
})
test('keep a short conversation intact when the next instruction refers to the chosen priority',()=>{
 const lines=['User: Raport jest pilniejszy niż slajdy. Od czego zacząć?', 'Tasky: Zacznij od raportu.',
 'User: Na tę ważniejszą rzecz potrzebuję dwóch bloków po 45 minut.', 'Tasky: Kiedy masz czas?',
 'User: Mam czas od 17:00 do 20:00.', 'Tasky: Wolne godziny to 17:00 i 19:15.']
 assert.deepEqual(compactHistory(lines,'Tylko drugi blok.'),lines)
 const long=[...lines,...Array.from({length:24},(_,i)=>'User: Dziękuję '+i)]
 assert.deepEqual(compactHistory(long,'Tylko drugi blok.').slice(0,2),lines.slice(0,2))
})

test('recall an old project, replace a date, approve a short note and start a fresh chat',()=>{
 let chat=say(emptyChat(),'Termin projektu Latarnia to 2027-06-09.')
 chat=say(chat,'Projekt Latarnia ma priorytet nad folderem.')
 for(let i=0;i<80;i++){
  chat=say(chat,'Dziękuję za wskazówkę '+i)
  chat=say(chat,'Jasne '+i,false)
 }
 assert.equal(chat.messages.length,59)
 assert.match(chatHistory(chat,query).join(' '),/2027-06-09/)
 const before=empty()
 const first=decisionDraft(chat,save,before.memory)
 assert.equal(before.memory.length,0)
 const saved=approve(before,first.change)
 assert.match(talk(query,saved).text,/2027-06-09/)
 chat=say(emptyChat(),'Jednak termin projektu Latarnia to 2027-06-15.')
 chat=say(chat,'Termin projektu Latarnia to 2028-08-08.',false)
 chat=say(chat,'Projekt Latarnia to prywatne hasło.')
 chat=say(chat,'Projekt Latarnia to poufna zmiana.',true,true)
 const next=approve(saved,decisionDraft(chat,save,saved.memory).change)
 assert.equal(next.memory.length,1)
 const reply=talk(query,next).text
 assert.match(reply,/2027-06-15/)
 assert.match(reply,/priorytet/)
 assert.doesNotMatch(reply,/2027-06-09|2028|hasło|poufna/)
 assert.match(talk('Co ustaliliśmy o projekcie Delta?',next).text,/Nie mam/)
 assert.doesNotMatch(talk(query,empty()).text,/2027/)
 assert.deepEqual(chatHistory(emptyChat(),query),[])
 assert.equal(decisionDraft(emptyChat(),save,next.memory).change,undefined)
 assert.ok(context(next,'Zaplanuj projekt Latarnia').preferences.some(s=>s.includes('06-15')))
 assert.doesNotMatch(modelInput(next,'Zaplanuj projekt Delta',[]),/Latarnia/)
 assert.equal(context(next,'plan').preferences.length,0)
})

test('long history excludes private text before trimming, while preserving corrections and order',()=>{
 const privateLines=['User: Projekt '+ 'a'.repeat(400)+' hasło', 'User: My name is Toni','User: 999933','User: PIN 1245','User: private@example.invalid','User: Nie zapisuj ustaleń o projekcie A']
 const recent=['User: Instead use 18:00','Tasky: Which draft?','User: The second one','Tasky: Understood']
 const history=['User: Project Beacon deadline 2027-01-09','User: Project Beacon deadline 2027-02-15',...privateLines,...recent]
 const result=compactHistory(history,'Project Beacon')
 assert.deepEqual(result,['User: Project Beacon deadline 2027-02-15',...recent])
 assert.deepEqual(compactHistory(privateLines,'Project'),[])
 assert.equal(decisionDraft(say(emptyChat(),'Projekt Latarnia ma termin jutro.'),save,[]).change,undefined)
 assert.equal(decisionDraft(say(emptyChat(),'Czy termin projektu Latarnia to 2027-01-01?'),save,[]).change,undefined)
 assert.ok(compactHistory(Array.from({length:100},(_,i)=>'User: Project '+i+' '+ 'x'.repeat(310)),'Project').join('').length<=1850)
})

test('find short subject names, a distant appointment and a recurring event in a busy planner',()=>{
 const now=dateKey(),day=shift(now,94)
 const p={...empty(),memory:['ROS lab uses room Alpha',...Array.from({length:1000},(_,i)=>'Folder '+i)]}
 p.items=Array.from({length:80},(_,i)=>({...blank('Task',shift(now,i)),title:'Task '+i}))
 p.items.push({...blank('Event',day),time:'14:15',title:'Review'},
  {...blank('Event',now),time:'11:45',title:'Standup',repeat:'Daily'},
  {...blank('Task',day),time:'20:00',title:'Private meeting',private:true})
 const data=context(p,'Plan ROS on '+day)
 assert.deepEqual(data.preferences,['ROS lab uses room Alpha'])
 assert.equal(data.partialSchedule,true)
 assert.equal(data.schedule.length,10)
 assert.ok(data.schedule.some(i=>i.title==='Review'))
 assert.ok(data.schedule.some(i=>i.title==='Standup'))
 assert.doesNotMatch(JSON.stringify(data),/Private meeting|Folder/)
 assert.equal(p.items.length,83)
})
