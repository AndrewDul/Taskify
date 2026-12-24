import test from 'node:test'
import assert from 'node:assert/strict'
import {empty} from '../shared/planner.ts'
import {contextNotes} from '../shared/context-notes.ts'
import {forgetChat,forgetTurns} from '../shared/conversation.ts'
import {foreignCurrency,sensitiveText,writeNote} from '../shared/memory.ts'
import {approve} from '../shared/tasky.ts'
import {recordSave,historyLines} from '../shared/history.ts'
import {messageLanguage,language} from '../shared/languages.ts'
import {kin} from '../shared/words.ts'
import {interfaceCodes} from '../shared/control.ts'
import {interfaceNames} from '../src/i18n.ts'
import {brain,decodeTurn,turnInput} from '../server/brain.mjs'
import {readData} from '../server/context.mjs'

const now=new Date('2030-02-04T09:00')
const plan=(...notes)=>notes.reduce((p,n)=>writeNote(p,n,undefined,'2030-01-10'),empty())
const pick=(p,q,follow='')=>contextNotes(p,q,follow,[],'2030-02-04').map(r=>r[0])
const decode=(p,...actions)=>decodeTurn(['OK',...actions],p,now)

test('one named subject is found among many similar notes',()=>{
 const subjects='algebra analiza fizyka chemia biologia logika mechanika statystyka grafika historia ekonomia prawo filozofia astronomia botanika'.split(' ')
 const p=plan(...subjects.map((s,i)=>`Egzamin z przedmiotu ${s} jest ${i+1} maja`))
 for(const [q,s] of [['Kiedy zdaję mechanikę?','mechanika'],['egzamin ze statystyki','statystyka'],['a z astronomii?','astronomia']]){
  const got=pick(p,q)
  assert.ok(got.some(n=>n.includes(s)),q)
  assert.ok(got.length<=10)
 }
})

test('relations and one further step are followed without joining unrelated people',()=>{
 const p=plan('Tomek pracuje nad projektem Orion','Projekt Orion dotyczy fotografii','Ewa pracuje nad projektem Lira','Projekt Lira dotyczy muzyki','Próby zespołu Lira są w czwartki')
 const got=pick(p,'Nad czym pracuje Tomek i czego to dotyczy?')
 assert.ok(got.includes('Tomek pracuje nad projektem Orion')&&got.includes('Projekt Orion dotyczy fotografii'))
 assert.ok(pick(p,'Co wiesz o Ewie?').includes('Projekt Lira dotyczy muzyki'))
})

test('inflected forms match, while numbers and short lookalikes do not',()=>{
 for(const [a,b] of [['egzamin','egzaminu'],['fotografia','fotografie'],['siostra','siostrze'],['meeting','meetings']])assert.ok(kin(a,b),a+b)
 for(const [a,b] of [['29','23'],['2030','2031'],['dom','kot'],['nowa','nowhere'],['praca','prawo'],['marzec','marek'],['kod','koc']])assert.ok(!kin(a,b),a+b)
})

test('a corrected fact replaces the old one, and history keeps only the new value',()=>{
 let p=plan('Mój egzamin jest 29 stycznia')
 p=approve(p,decode(p,['replace','Mój egzamin jest 29 stycznia','Mój egzamin jest 3 lutego']).change)
 assert.deepEqual(p.memory,['Mój egzamin jest 3 lutego'])
 const lines=['User: Mój egzamin jest 29 stycznia','Tasky: Dobrze.','User: Pokaż kalendarz','User: Mój egzamin nie jest 29 stycznia, tylko 3 lutego']
 assert.deepEqual(forgetTurns(lines,['Mój egzamin jest 29 stycznia'],['Mój egzamin jest 3 lutego']),lines.slice(1))
})

test('a forgotten note leaves saved memory, its history, the chat context and the next request',()=>{
 let p={...plan('Lubię jazz'),past:[]}
 p=writeNote(p,'Nie lubię jazz',undefined,'2030-01-20')
 assert.equal(p.past.length,1)
 const forget=decode(p,['forget','nie lubię jazz']).change
 p=approve(p,forget)
 assert.deepEqual([p.memory,p.past],[[],[]])
 const chat={messages:[{me:true,text:'Zapamiętaj, że nie lubię jazzu',omit:false},{text:'Zapamiętać?',omit:false}],earlier:['User: Nie lubię jazzu']}
 const cleared=forgetChat(chat,['Nie lubię jazz'],[])
 assert.ok(cleared.messages.every(m=>m.omit))
 assert.deepEqual(cleared.earlier,[])
 assert.deepEqual(forgetTurns(['User: Nie lubię jazzu'],['Nie lubię jazz'],[]),[])
 const turns=recordSave([{user:'ok',reply:'ok',topics:[],about:[]}],forget)
 assert.match(historyLines(turns).at(-1),/one note forgotten/)
 assert.doesNotMatch(historyLines(turns).join(),/jazz/)
 assert.doesNotMatch(JSON.stringify(turnInput(p,{prompt:'Jaką muzykę lubię?',history:[]},now)),/jazz/)
})

test('similar notes are only pointed out, and an unclear target becomes a question',()=>{
 const p=plan('Trening biegania mam we wtorki','Trening pływania mam w piątki')
 const r=decode(p,['remember','Trening biegania mam w środy'])
 assert.match(r.text,/Podobna notatka zostaje: „Trening biegania mam we wtorki”/)
 assert.equal(approve(p,r.change).memory.length,3)
 assert.throws(()=>decode(p,['forget','trening']),e=>e.reason==='ambiguous')
 assert.throws(()=>decode(p,['forget','kolacja']),e=>e.reason==='missing')
 assert.throws(()=>decode(p,['remember','Moje hasło to kot123']),e=>e.reason==='private')
})

test('several facts are saved together, and an earlier version is marked as past',()=>{
 let p=approve(empty(),decode(empty(),['remember','Mieszkam w Toruniu'],['remember','Lubię szachy']).change)
 assert.deepEqual(p.memory,['Mieszkam w Toruniu','Lubię szachy'])
 p=writeNote({...p,past:[]},'Mieszkam w Lublinie',undefined,'2030-02-01')
 const rows=contextNotes(p,'Gdzie mieszkam?','',[],'2030-02-04')
 assert.ok(rows.some(r=>r[0]==='Mieszkam w Lublinie'&&r[1]==='2030-02-01'))
 assert.ok(rows.some(r=>r[0]==='Mieszkam w Toruniu'&&r[2]==='past'))
})

test('each plan has its own context and the size stays small',()=>{
 const a=plan('Projekt Alfa ma termin w maju'),b=plan('Projekt Beta ma termin w lipcu')
 assert.ok(!pick(a,'projekt').join().includes('Beta')&&!pick(b,'projekt').join().includes('Alfa'))
 const large=empty()
 large.memory=Array.from({length:4000},(_,i)=>'Projekt numer '+i+' ma opis i termin')
 const input=turnInput(large,{prompt:'Pokaż projekt',history:Array(40).fill('User: '+'długa wiadomość '.repeat(80))},now)
 assert.ok(input.notes.length<=10)
 assert.ok(Buffer.byteLength(JSON.stringify(input))<14000)
 assert.deepEqual(turnInput(a,{prompt:'Odpowiedz bez pamięci',history:['User: x']},now).notes,[])
})

test('a repeating entry stays in context after the first tick',()=>{
 const p=approve(empty(),decodeTurn(['OK',['Habit','Rozciąganie','2030-02-04','07:00',10,'Personal',null,'Daily']],empty(),new Date('2030-02-04T05:00')).change)
 p.items[0].checks=['2030-02-04']
 const input=turnInput(p,{prompt:'co jutro?'},now)
 assert.deepEqual(input.busy,Array.from({length:6},(_,n)=>['2030-02-0'+(5+n),'07:00','07:10']).map(b=>[b[0].replace('-010','-10'),b[1],b[2]]))
 assert.doesNotMatch(JSON.stringify(input),/Rozciąganie/)
 // Whether it is done today is part of an explicit read.
 assert.deepEqual(readData([['read','schedule','2030-02-04','2030-02-05']],p,{prompt:'co jutro?'},now).schedule.map(r=>[r[1],r[2],r.at(-1)==='done']),[['Rozciąganie','2030-02-04',true],['Rozciąganie','2030-02-05',false]])
})

test('the reply language follows ordinary sentences, not names or numbers',()=>{
 const en=language('en-GB'),pl=language('pl-PL'),de=language('de-DE')
 for(const s of ['Ustaw budżet na 1200','ania ma dwa koty ale nie ma psa','zmien na 3000 prosze','co mam jutro'])assert.equal(messageLanguage(s,en).code,'pl-PL',s)
 for(const s of ['move the meeting to 5','what do I have tomorrow?','please remember that'])assert.equal(messageLanguage(s,pl).code,'en-GB',s)
 for(const [s,l] of [['3000',pl],['Orion',en],['ROS2 16:00',pl],['Kino Praha',de]])assert.equal(messageLanguage(s,l).code,l.code,s)
})

test('every language offered to the assistant has an interface translation',()=>{
 assert.deepEqual([...interfaceCodes].sort(),Object.keys(interfaceNames).sort())
 assert.equal(decode(empty(),['language','de']).view.target,'de')
 assert.throws(()=>decode(empty(),['language','xx']))
})

test('a subject called CAD is not mistaken for a currency',()=>{
 for(const s of ['Egzamin CAD jest w marcu','I study CAD on Mondays'])assert.ok(!foreignCurrency(s)&&!sensitiveText(s),s)
 for(const s of ['100 CAD','CAD 100','50cad','20 zł','30 EUR'])assert.ok(foreignCurrency(s),s)
})

test('notes listed for a choice stay on this device',async t=>{
 const p=plan('Wizyta u lekarza w piątki','Wizyta u fryzjera w soboty')
 t.mock.method(globalThis,'fetch',async()=>Response.json({output_text:JSON.stringify(['OK',['forget','wizyta']]),usage:{}}))
 const {reply}=await brain({account:'0'.repeat(32),token:'fake-only',free:true},p,{prompt:'Zapomnij o wizycie',pl:true},now)
 assert.match(reply.local,/lekarza/)
 assert.doesNotMatch(reply.text,/lekarza|fryzjera/)
 const near=decode(plan('Leki biorę rano po śniadaniu'),['remember','Herbatę piję rano po śniadaniu'])
 assert.doesNotMatch(near.text,/Leki/)
})
