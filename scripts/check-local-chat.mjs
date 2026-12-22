// Explicit local-only evaluation, with invented personal details.
import assert from 'node:assert/strict'
import {detect,infer} from '../server/local-model.mjs'
import {empty} from '../shared/planner.ts'

const model=await detect(true)
assert.ok(model,'Connect a supported local Ollama model first')
const plan={...empty(),memory:['Relacja · Ola · siostra','Główny cel · zawody robotyczne','Habit · evening walks','Relationship · Tom · brother']}
const conversations=[
 [
  ['Moj glowny cel jest w notatkach. Podaj go krotko po polsku.',/robot/i],
  ['A teraz wymysl nazwe druzyny do tych zawodow. Uzyj slowa Iskra.',/iskr/i],
  ['Jednak zamiast Iskra uzyj slowa Kometa. Sama nazwa.',/komet/i,/iskr/i]
 ],
 [
  ['Chce zrobic prezent. Jak ma na imie moja siostra? Tylko imie.',/\bola\b/i],
  ['Napisz dla niej krotkie zyczenia z imieniem.',/\bol[au]\b/i,/twoj[a]? (?:siostra|brat)/i]
 ],
 [
  ['What is my daily habit? Use my notes and give only the habit.',/walk/i],
  ['Suggest a short title for that activity. Include the word Moon.',/moon/i],
  ['Replace Moon with Sun. Only give the new title.',/sun/i,/moon/i]
 ],
 [
  ['What is my brother called? Just his name.',/\btom\b/i],
  ['Write a birthday wish for him using his name.',/\btom\b/i]
 ]
]
let total=0,passed=0
for(const turns of conversations){
 const history=[]
 for(const [prompt,required,forbidden] of turns){
  total++
  const start=Date.now()
  try{
   const {reply}=await infer(plan,prompt,history,[],model)
   assert.ok(!reply.change,'Unrequested change')
   const ok=required.test(reply.text)&&!forbidden?.test(reply.text)
   if(ok)passed++
   console.log(total,ok?'pass':'miss',Date.now()-start,'ms',reply.text.slice(0,140))
   history.push('User: '+prompt,'Tasky: '+reply.text)
  }catch(err){console.log(total,'error',err.message.slice(0,80))}
 }
}
console.log('Content checks',passed,'/',total)
if(passed!==total)process.exitCode=1
