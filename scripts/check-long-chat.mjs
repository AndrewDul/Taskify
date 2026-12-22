// Optional integration test against the installed local models. All names are fictional.
import assert from 'node:assert/strict'
import {detect,infer} from '../server/local-model.mjs'
import {empty} from '../shared/planner.ts'
import {lifeTurn} from '../shared/life.ts'
import {goalHistory} from '../shared/life-changes.ts'

const model=await detect(true)
assert.ok(model,'Start a local Ollama model first')
const p={...empty(),memory:['Główny cel · Atlas Bałtyku','Relacja · Mira · siostra','Mira lubi kosmos']}
const initial=structuredClone(p)
const chats=[
 [
  ['Jaki jest mój główny cel?',/Atlas Bałtyku/],
  ['Napisz krótkie motto dla tego celu. Zachowaj nazwę.',/Atlas Bałtyku/],
  ['Zamień Atlas na Skarby',/Skarby Bałtyku/,/\bAtlas\b/],
  ['Write a short English title for a sailing club. Include the word Sail.',/\bSail\b/i],
  ['Replace Sail with Wave',/\bWave\b/i,/\bSail\b/i],
  ['Replace Wave with Breeze',/\bBreeze\b/i,/\bWave\b/i]
 ],
 [
  ['What is my main goal?',/Atlas Bałtyku/],
  ['Give me a short slogan for it. Keep the name.',/Atlas Bałtyku/],
  ['Replace Atlas with Mapa',/Mapa Bałtyku/,/\bAtlas\b/],
  ['Zaproponuj nazwę polskiego koła naukowego. Użyj słowa Fala.',/\bFala\b/i],
  ['Zamień Fala na Delta',/\bDelta\b/i,/\bFala\b/i],
  ['Bez pamieci. Podaj krotka wskazowke jak odpoczac po nauce.',/....../,/Mira|Bałtyku|Delta/i]
 ],
 [
  ['Jak ma na imie moja siostra? Tylko imie.',/Mira/i],
  ['Napisz krótkie życzenia urodzinowe dla niej z imieniem.',/Mir[aoey]/i],
  ['A teraz wymysl nazwe zespolu dla niej. Uzyj slowa Orion.',/\bOrion\b/i],
  ['Zamien Orion na Kometa',/\bKometa\b/i,/\bOrion\b/i],
  ['Write a short English invitation to a stargazing party. Include the word Nova.',/\bNova\b/i],
  ['Replace Nova with Vega',/\bVega\b/i,/\bNova\b/i]
 ],
 [
  ['Suggest a short name for a new bakery. Include the word Morning.',/\bMorning\b/i],
  ['Replace Morning with Sunrise',/\bSunrise\b/i,/Morning/i],
  ['Give me a friendly one-line greeting for the shop. Include the word Sunrise.',/\bSunrise\b/i],
  ['Replace Sunrise with Dawn',/\bDawn\b/i,/Sunrise/i],
  ['Give me an idea for a vegan cake with apples.',/apple/i],
  ['Without memory, explain what a bicycle is in one sentence.',/wheel|pedal|bike/i,/Mira|Dawn|Bałtyku/i]
 ]
]
let total=0,misses=0
for(const turns of chats){
 let history=[],thread
 for(const [prompt,want,avoid] of turns){
  const recall=lifeTurn(prompt,p)
  const context=goalHistory(p,thread,prompt)??history
  const reply=recall??(await infer(p,prompt,context,[],model)).reply
  thread=recall?.thread
  total++
  assert.ok(!reply.change,'Unexpected write proposal at turn '+total)
  if(!want.test(reply.text)||avoid?.test(reply.text)){
   misses++
   console.log('Miss',total,reply.text.slice(0,160))
  }
  if(!recall)history=[...context,'User: '+prompt,'Tasky: '+reply.text].slice(-10)
 }
}
assert.deepEqual(p,initial)
console.log('Long conversations',total-misses,'/',total)
assert.equal(misses,0)
