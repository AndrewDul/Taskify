// Opt in with node scripts/check-bilingual.mjs. Fictional conversations stay on loopback.
import assert from 'node:assert/strict'
import {detect,infer,localInput,polishChat} from '../server/local-model.mjs'
import {empty} from '../shared/planner.ts'
import {clean} from '../shared/memory.ts'
const selected=await detect(true)
assert.ok(selected?.includes(' + '),'Connect both local models')
const themes=[
 ['warsztat robotyki','robotics workshop','Iskra','Kometa'],
 ['piknik sąsiedzki','community picnic','Las','Park'],
 ['klub astronomii','astronomy club','Orion','Atlas'],
 ['bieg miejski','city run','Sprint','Tempo'],
 ['wieczór gier','game night','Retro','Pixel'],
 ['kurs fotografii','photography course','Kadr','Zoom'],
 ['koncert','concert','Echo','Solo'],
 ['wyprawa rowerowa','cycling trip','Bike','Tour'],
 ['projekt szkolny','school project','Alfa','Beta'],
 ['festiwal książek','book festival','Book','Story']
]
const names=['Ola','Anna','Ewa','Nina','Marta','Sara','Julia','Lena','Ada','Emilia']
const cases=[]
for(const pl of [true,false])for(const [i,row] of themes.entries()){
 const [a,b,word,next]=row
 const name=names[i],topic=pl?a:b
 const ask=(x,y)=>pl?x:y
 const goal=ask('Główny cel','Main goal')+' · '+topic+' '+word
 const plan={...empty(),memory:[goal,'Relacja · '+name+' · siostra','Relationship · Adam · brother']}
 const first=ask('Wymysl krotka nazwe. Temat to '+topic+'. Uzyj slowa '+word+'.','Give me a short name for a '+topic+'. Include the word '+word+'.')
 const keep=ask('Napisz jedno zdanie zaproszenia na '+topic+' pod nazwa '+word+'.','Write a one sentence invitation to a '+topic+' called '+word+'.')
 const scenarios=[
  [first,word,ask('Jednak zamiast '+word+' uzyj slowa '+next+'. Sama nazwa.','Replace '+word+' with '+next+'. Only give the new title.'),next,word],
  [keep,word,ask('Krocej, ale zachowaj nazwe.','Make it shorter but keep the name.'),word],
  [ask('Jaki mam główny cel? Podaj jego nazwę.','What is my main goal? Include its name.'),word,ask('Napisz dla niego motto. Zachowaj nazwe.','Give me a slogan for it. Keep its name.'),word],
  [ask('Chce zaprosic rodzine na '+topic+'. Jak ma na imie moja siostra?','I want to invite my family to a '+topic+'. What is my sister called?'),name,ask('A moj brat? Tylko imie.','And my brother? Just his name.'),'Adam',name],
  [ask('Napsiz krotki tekst na plakat. Temat: '+topic+'. Użyj słowa '+word+'.','Please writ a short poster line for a '+topic+'. Use '+word+'.'),word,ask('Zmieniamy temat. Podaj tylko slowo '+next+'.','Change of topic. Give me only the word '+next+'.'),next,word]
 ]
 scenarios.forEach(([first,want,last,final,avoid],kind)=>cases.push({pl,plan,kind,turns:[[first,want],[last,final,avoid]]}))
}
let passed=0,bytes=0,prompts=0,wrongLanguage=0,generated=0
const times=[],failed=[]
const start=Date.now()
for(const [index,c] of cases.entries()){
 const history=[]
 let ok=true
 for(const [q,want,avoid] of c.turns){
  const before=Date.now()
  const data=localInput(c.plan,q,history)
  bytes+=Buffer.byteLength(JSON.stringify(data))
  prompts++
  if(polishChat(q,data.recent)!==c.pl)wrongLanguage++
  try{
   const {reply,tokens}=await infer(c.plan,q,history,[],selected)
   if(tokens)generated++
   const text=clean(reply.text)
   times.push(Date.now()-before)
   const has=w=>new RegExp('(?:^|[^a-z])'+clean(w)+'(?:$|[^a-z])').test(text)
   if(!has(want)||avoid&&has(avoid)||reply.change){
    console.log('Miss',index+1,history.length?'follow-up':'first',want,reply.text.slice(0,130))
    ok=false
   }
   history.push('User: '+q,'Tasky: '+reply.text)
  }catch(e){console.log('Error',index+1,e.message);ok=false;break}
 }
 if(ok)passed++
 else failed.push(index+1)
 if((index+1)%10===0)console.log(index+1,'cases',passed,'passed',Date.now()-start,'ms')
}
times.sort((a,b)=>a-b)
console.log({selected,passed,failed,prompts,generated,wrongLanguage,meanInputBytes:Math.round(bytes/prompts),medianMs:times[Math.floor(times.length/2)],p95Ms:times[Math.ceil(times.length*.95)-1]})
if(passed!==cases.length||wrongLanguage)process.exitCode=1
