// Synthetic input only. The default run never needs provider credentials.
import assert from 'node:assert/strict'
import {cloudInstructions,getCloudConfig,model,requestAI} from '../server/cloud.mjs'
import {guardCloud} from './request-budget.mjs'
import {appendTurn,chatHistory,emptyChat,decisionDraft} from '../shared/conversation.ts'
import {blank,empty,shift,dateKey} from '../shared/planner.ts'
import {approve,context,decode,modelInput} from '../shared/tasky.ts'

const today=dateKey()
const old=shift(today,42),deadline=shift(today,49)
const plan=empty()
for(let i=0;i<60;i++){
 plan.items.push({...blank('Event',shift(today,i),'Work'),title:'Team catch-up '+(i+1),time:'12:30'})
}
const lines=['User: Termin projektu Latarnia to '+old+'.','Tasky: Rozumiem.',
 'User: Zmiana. Termin projektu Latarnia to '+deadline+'. Priorytet ma raport.',
 'Tasky: Rozumiem zmianę.']
for(let i=0;i<80;i++){
 lines.push('User: W którym folderze uporządkować materiały ze spotkania zespołu numer '+(i+1)+'?',
  'Tasky: Możesz trzymać dokumenty razem z pozostałymi materiałami tego zespołu w folderze spotkań.')
}
const chat=lines.reduce((chat,line)=>appendTurn(chat,{text:line.replace(/^\w+: /,''),me:line.startsWith('User:'),omit:false}),emptyChat())
const prompt='Jaki jest aktualny termin projektu Latarnia i co ma priorytet? Podaj datę w formacie RRRR-MM-DD i nazwę rzeczy. Jeżeli nie wiesz, powiedz to. Bez zadań.'
// For this fixture the old selection was all 60 events, no notes, no projects
// and the last 12 messages. Use the same model and instructions for both.
const before=JSON.stringify({data:context(plan),recent:lines.slice(-12),request:prompt})
const after=modelInput(plan,prompt,chatHistory(chat,prompt))
const draft=decisionDraft(chat,'Zapamiętaj ustalenia o projekcie Latarnia',plan.memory)
assert.ok(draft.change?.memory)
const saved=approve(plan,draft.change)
const fresh=modelInput(saved,prompt,[])
const unknown=modelInput(saved,'Jaki jest termin projektu Orion? Jeśli brakuje tej informacji, odpowiedz tylko „Nie wiem”. Bez zadań.',[])
assert.ok(!before.includes('Latarnia to '))
for(const input of [after,fresh]){
 const {data,recent}=JSON.parse(input)
 const evidence=JSON.stringify([...data.preferences,...recent])
 assert.ok(evidence.includes(deadline)&&evidence.includes('raport')&&!evidence.includes(old))
}
assert.ok(!unknown.includes('Latarnia'))
assert.ok(Buffer.byteLength(after)<Buffer.byteLength(before)/2)
console.log('Messages',lines.length,'events',plan.items.length,'input bytes excluding instructions',Buffer.byteLength(before),Buffer.byteLength(after))
if(process.argv.includes('--live')){
 const config=getCloudConfig(process.env.TASKIFY_DATA||'.taskify')
 if(!config)throw Error('Cloud AI is not configured.')
 const guard=guardCloud('check-memory',{model})
 const counts={}
 for(const [name,input] of Object.entries({before,after,fresh,unknown})){
  const reply=await requestAI(config,{instructions:cloudInstructions,input,max_output_tokens:1600})
  const parsed=decode(reply.text,JSON.parse(input).request,plan)
  counts[name]=reply.inputTokens
  const pass=name==='unknown'?/nie wiem/i.test(parsed.text):parsed.text.includes(deadline)&&/\brapor(?:t\w*|cie)\b/i.test(parsed.text)
  console.log(name,'input tokens',reply.inputTokens||'unavailable','recall',pass,'answer',parsed.text.slice(0,170))
  if(parsed.change||(!pass&&name!=='before'))process.exitCode=1
 }
 guard.close()
 if(counts.before&&counts.after)console.log('Input reduction, percent',Math.round((1-counts.after/counts.before)*1000)/10)
}
