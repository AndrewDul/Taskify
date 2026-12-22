import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,empty,planSchema} from '../shared/planner.ts'
import {activeMemory,searchMemory,writeNote} from '../shared/memory.ts'
import {lifeChange,clarifyRelative} from '../shared/life-changes.ts'
import {relationTurn,relationContext} from '../shared/relations.ts'
import {timeline} from '../shared/timeline.ts'
import {lifeTurn} from '../shared/life.ts'
import {knowledge} from '../shared/knowledge.ts'
import {afterTopicSwitch,conversationalPhrase} from '../shared/phrasing.ts'
import {adviceConstraint,localReply,polishChat} from '../server/local-model.mjs'
import {language,languages,budgetLabel,primary,exact} from '../shared/languages.ts'
import {readGuest,restoreGuest,saveGuest,PlanConflict} from '../src/guest.ts'

const p={...empty(),memory:['Relacja · Ola · siostra','Ola lubi teatr','Ola pracuje nad projektem Orion']}
test('Polish cases and English pronouns stay attached to the last confirmed person',()=>{
 const previous=relationTurn('Nad czym pracuje moja siostra?',p)
 assert.match(previous.text,/Orion/)
 for(const question of ['A co ona lubi?','Czym się interesuje?','What does she like?','What do they like?'])
  assert.equal(relationTurn(question,p,previous.reference).text,'Ola lubi teatr')
 assert.match(relationTurn('What does she like?',p).text,/Who do you mean/)
 assert.equal(relationTurn('Kto interesuje się teatrem?',p).text,'Ola lubi teatr')
 const change=lifeChange('Moja siostra już nie lubi teatru',p).change
 assert.deepEqual(change,{forget:'Ola lubi teatr'})
 assert.equal(lifeChange('Moja siostra interesuje się teatrem',p).change,undefined)
 assert.equal(lifeChange('Moja siostra już nie lubi teatru i kina',p).change,undefined)
 const updated=writeNote(p,undefined,change.forget)
 assert.doesNotMatch(relationTurn('A co lubi?',updated,previous.reference).text,/teatr/)
 assert.equal(lifeChange('Moja siostra już nie lubi gier planszowych',{...p,memory:[...p.memory,'Ola lubi gry planszowe']}).change.forget,'Ola lubi gry planszowe')
})
test('clarification rechecks the family role and never chooses between similar names',()=>{
 const sisters={...p,memory:[...p.memory,'Relacja · Lena · siostra']}
 const first=lifeChange('Moja siostra lubi kino',sisters)
 assert.ok(!first.change)
 const choice=first.relativeChoice
 assert.equal(clarifyRelative('Chodzi mi o Olę',sisters,choice).change.memory,'Ola lubi kino')
 assert.equal(clarifyRelative('Lena',p,choice).change,undefined)
 for(const raw of ['Lena?','Nowy temat','Ola albo Lena','Bez pamięci','Lena, dodaj zadanie'])
  assert.equal(clarifyRelative(raw,sisters,choice),undefined)
 assert.equal(clarifyRelative('Ola',sisters,{...choice,names:['Ola Green','Ola White']}),undefined)
 assert.equal(lifeChange('Moja siostra nie lubi już teatru',{...p,memory:[...p.memory,'Ola interesuje się teatrem']}).change,undefined)
})
test('phrasing repairs only the question or command and leaves literal data and consent alone',()=>{
 for(const [input,expected] of [
  ['Hej, Tasky, powiedz mi jeszcze, gdize mieszkma?', 'gdzie mieszkam?'],
  ['Cześć! Dodja naukę Juto jutro o 16','dodaj naukę Juto jutro o 16'],
  ['Doadj naukę Łódź jurto od 14 do 18','dodaj naukę Łódź jutro od 14 do 18'],
  ['Could you remind me whta is my main gaol?', 'what is my main goal?'],
  ['Schedule Tomorow tomorow at 14','Schedule Tomorow tomorrow at 14']
 ])assert.equal(conversationalPhrase(input),expected)
 for(const word of ['tka','yess','zapsiz','Nie dodawaj tego','Kod Juto 3','Powiedz mi hasło','Add "Juto" for £50'])
  assert.equal(conversationalPhrase(word),word)
})
test('changing topic or language does not require a separate command',()=>{
 assert.equal(afterTopicSwitch('Zmieńmy temat. Jak działa Łódź?'),'Jak działa Łódź?')
 assert.equal(afterTopicSwitch('On another note, is it sunny?'),'is it sunny?')
 assert.equal(afterTopicSwitch('My book is called New Topic. Read it.'),undefined)
 assert.equal(polishChat('A gdyby tak pojechac w gory?',['User: I want to go on holiday']),true)
 assert.equal(polishChat('I am visiting Łódź. Suggest a walk.',['User: Opowiedz mi o Łodzi']),false)
 assert.equal(polishChat('Jak zacząć mówić po angielsku w domu?',[]),true)
 assert.equal(polishChat('Odpowiedz po angielsku. Jak zacząć mówić po angielsku?',[]),false)
 assert.equal(polishChat('How do I learn to speak in Polish?',[]),false)
 assert.equal(polishChat('Answer in Polish. How do I learn to speak in Polish?',[]),true)
 const reply=(text,q='Any ideas?')=>localReply(JSON.stringify({text,items:[]}),q,empty()).text
 assert.equal(reply('Sure! Try **rice and beans**.'),'Try rice and beans.')
 assert.equal(reply('Write **this**','Explain Markdown'),'Write **this**')
 assert.throws(()=>reply('Sure! **Task saved**.'))
 assert.match(adviceConstraint('Podaj jedną krótką radę',true),/jedną/)
 assert.match(adviceConstraint('One simple tip please',false),/single/)
 assert.equal(adviceConstraint('More than one tip',false),'')
 assert.equal(adviceConstraint('Zamiast jednej rady daj mi trzy',true),'')
})
test('every bundled language has distinct readable save and cancel actions',()=>{
 assert.equal(new Set(languages.map(l=>l.code)).size,languages.length)
 for(const l of languages){
  assert.equal(language(l.code),l)
  for(const [key,value] of Object.entries(l))assert.ok(value?.trim()&&!value.includes('\uFFFD'),l.code+' '+key)
  for(const value of [l.save,l.cancel])assert.ok(exact(primary(value),value),l.code)
  assert.ok(!exact(primary(l.save),l.cancel),l.code)
 }
 assert.equal(budgetLabel('estimate',true),'Szacowane wydatki')
 assert.equal(budgetLabel('costs',false),'Fixed costs')
})
test('private turns cannot create life facts or retrieve a relationship',()=>{
 assert.equal(lifeTurn('My main goal is music without memory',p),undefined)
 assert.equal(knowledge('I live in Leeds without memory',p),undefined)
 assert.equal(relationTurn('Ola lubi teatr bez pamięci',p),undefined)
 assert.deepEqual(relationContext(p,'Without memory tell me about Ola'),[])
 const plan={...empty(),memory:['I live in Leeds'],past:[{note:'I live in York',from:'2024-01-01',until:'2024-02-01'}]}
 assert.equal(timeline(plan).length,2)
 plan.past[0].note='I live in Bath'
 assert.ok(!timeline(plan).some(row=>row.note.includes('York')))
 plan.memory.length=0
 assert.deepEqual(timeline(plan),[])
})
test('the memory snapshot expires on edits, date changes and plan changes',()=>{
 const a={...empty(),memory:['Ola lubi teatr'],memoryDates:['2024-01-01'],openTopics:['Atlas']}
 const b={...empty(),memory:['Ola lubi kino']}
 const day='2024-03-30'
 activeMemory(a,day).pop()
 assert.deepEqual(activeMemory(a,day),['Ola lubi teatr'])
 assert.deepEqual(activeMemory(a,'2024-03-31'),[])
 a.memoryDates[0]='2024-03-01'
 assert.deepEqual(activeMemory(a,'2024-03-31'),a.memory)
 assert.deepEqual(searchMemory(a,'Atlas'),['Atlas'])
 a.openTopics[0]='Orion'
 a.memory[0]='Ola lubi filmy'
 assert.deepEqual(searchMemory(a,'Atlas'),[])
 assert.deepEqual(searchMemory(a,'teatr'),[])
 assert.deepEqual(activeMemory(a,day),['Ola lubi filmy'])
 assert.deepEqual(activeMemory(b,day),['Ola lubi kino'])
 assert.deepEqual(searchMemory(b,'filmy'),[])
})
test('a full planner survives failed recovery, competing tabs and a retry without data loss',async()=>{
 const plan={...empty(),items:Array.from({length:5000},(_,i)=>({...blank('Task','2024-01-01'),title:'Exercise '+i})),
  memory:Array.from({length:2000},(_,i)=>'Module '+i+' · notes'),
  checkins:Array.from({length:10000},()=>({id:crypto.randomUUID(),day:'2024-01-01',time:'09:10',scores:{mood:5}}))}
 const records=new Map([['guest','damaged']])
 let full=true
 const store={getItem:k=>records.get(k)??null,removeItem:k=>records.delete(k),setItem(k,v){
  if(k==='guest'&&full)throw new Error('quota')
  records.set(k,v)
 }}
 const backup=JSON.stringify(plan),lock=async f=>f()
 await assert.rejects(restoreGuest(store,'damaged',backup,lock),/quota/)
 assert.deepEqual([...records],[['guest','damaged']])
 full=false
 await restoreGuest(store,'damaged',backup,lock)
 const original=readGuest(store)
 assert.deepEqual(original.plan,plan)
 const changed=writeNote(original.plan,'I live in York')
 await saveGuest(store,original,changed,lock)
 await assert.rejects(saveGuest(store,original,empty(),lock),PlanConflict)
 assert.deepEqual(readGuest(store).plan,changed)
 assert.equal([...records.values()].filter(v=>v==='damaged').length,1)
 assert.ok(!planSchema.safeParse({...plan,items:plan.items.concat(blank())}).success)
})
