import test from 'node:test'
import assert from 'node:assert/strict'
import {empty} from '../shared/planner.ts'
import {requestTurn,calendarTurn} from '../shared/requests.ts'
import {conversationalInput} from '../shared/dialogue.ts'
import {detectLanguage} from '../shared/languages.ts'
import {social} from '../shared/guidance.ts'
import {clean} from '../shared/memory.ts'
import {talk} from '../shared/tasky.ts'

const now=new Date('2027-01-12T07:00:00'),p=empty()
const ask=input=>{
 const q=conversationalInput(input)
 return requestTurn(q,p,now)??talk(q,p,now)
}
test('Polish scheduling keeps the same meaning with full, mixed, decomposed and plain spelling',()=>{
 const inputs=[
  ['Hej, mógłbyś mi proszę zaplanować naukę ROS jutro o piętnastej na półtorej godziny?','15:00',90],
  ['Chciałbym jutro pouczyć się ROS od czternastej do osiemnastej','14:00',240],
  ['W środę chcę się uczyć ROS od 14 do 16','14:00',120],
  ['Wrzuć mi proszę naukę ROS jutro na dwie i pół godziny','',150],
  ['Muszę jutro o 14 pouczyć się ROS przez godzinę','14:00',60],
  ['Czy mogłabyś mi dodać naukę ROS jutro o szóstej wieczorem na pół godziny?','18:00',30],
  ['Dodaj naukę ROS jutro o 14:00 na 4 godziny i 30 minut','14:00',270]
 ]
 for(const [prompt,time,duration] of inputs){
  for(const line of [prompt,prompt.normalize('NFD'),clean(prompt),prompt.replace(/[óśżć]/gi,clean)]){
   const i=ask(line)?.change?.items[0]
   assert.deepEqual([i?.kind,i?.date,i?.time,i?.duration,clean(i?.title||'')],['Study','2027-01-13',time,duration,'nauka ros'],line)
  }
 }
 assert.equal(ask('czy moglbys mi dodac nauke Łódź 2 jutro o ósmej?').change.items[0].title,'Nauka Łódź 2')
})
test('spoken Polish handles reminders, agenda follow-ups and conversation without creating unwanted tasks',()=>{
 const i=ask('czy moglbys mi jutro przypomniec o odbiorze paczki o 17?').change.items[0]
 assert.deepEqual([i.title,i.time,i.remind],['odbiorze paczki','17:00',true])
 const answer=calendarTurn('co mnie czeka jutro?',{...p,items:[i]},undefined,now)
 assert.match(answer.text,/paczki/)
 assert.equal(calendarTurn('a pojutrze?',p,answer.thread,now).thread.date,'2027-01-14')
 for(const line of ['Potrzebuje pomyslu na prezentacje','Chcialbym porozmawiac','Chcialabym sie wygadac','Nie chce nic dodawac','Musze o cos zapytac']){
  assert.equal(ask(line)?.change,undefined,line)
 }
 assert.equal(social('Chcialabym sie wygadac',p).support.mode,'listen')
 assert.equal(detectLanguage('Wymysl krotka nazwe dla klubu').code,'pl-PL')
 assert.equal(clean('ĄĆĘŁŃÓŚŹŻ'),'acelnoszz')
})
