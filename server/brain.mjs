import {list,listChat} from './formats/list.mjs'
import {tools} from './formats/tools.mjs'
import {decodeTurn,TurnError} from './turn.mjs'
import {readData,readDraft,readRequests,turnInput} from './context.mjs'
import {lostValues,needsAction,unmetWords} from './coverage.mjs'
import {changesData,explain,reviewIntent,sameWords} from './intent.mjs'
import {reading,sameReading} from './intents.mjs'
import {speak} from './speech.mjs'
import {shift} from '../shared/planner.ts'
export {decodeTurn} from './turn.mjs'
export {readAnswer} from './answer.mjs'
export {readDraft,turnInput} from './context.mjs'
export {instructions} from './guide.mjs'

// "list" is the format in use. The others belong to an experiment and have to be
// chosen: native tools, and the list through the endpoint of the tools.
export const formats={list,tools,'list-chat':listChat}
// One message makes at most three requests in the list format: the answer, one
// read and one retry. Native tools may need one request for each call, so they
// have a limit of their own. With strict wishes every change of data has to name
// the wish behind it, also a single one.
export async function brain(config,p,body,now=new Date(),related=[],{format='list',strict=format==='tools'}={}){
 const adapter=formats[format]
 const input=turnInput(p,body,now),pl=body.pl===true,t=(a,b)=>pl?a:b
 const guide=adapter.guide({today:input.today,tomorrow:shift(input.today,1),strict})
 const pending=readDraft(body.draft)
 let tokens=0,requests=0,extra='',data,retried=false,first,hint=''
 const decode=value=>decodeTurn(value,p,now,input.selected,pl,pending,body.prompt)
 // What the model could know about the plan in this turn.
 const setting=()=>({facts:[...input.schedule,...data?.schedule||[],...(data?.goals||[]).map(g=>[g.title]),...input.projects.map(x=>[x.title]),...[...input.notes,...data?.notes||[]].map(n=>[n[0]])].flat().filter(x=>typeof x==='string'),plan:p,
  data:!!data,asked:retried,open:!!input.draft})
 // Compare an answer with the wishes it has to serve.
 function review(value,wishes,stance){
  const reply=decode(value),{unmet,extras,doubts,given}=reviewIntent({wishes:wishes.filter(needsAction),stance:stance||wishes.length>0&&!wishes.some(needsAction),strict,reply,request:body.prompt,plan:p,pending:pending.items,budget:pending.budgetPennies||{},history:input.history,now})
  // A change without any named wish is asked about once. The checks of the whole
  // message below still apply if the model leaves the list out again.
  if(strict&&!retried&&!wishes.some(needsAction)&&reply.trace.some(s=>changesData(s.op)))unmet.push({quote:body.prompt.slice(0,160),why:'unlisted',steps:[]})
  const missed=[...unmetWords(wishes,String(value[0]||''),reply.notes||[],body.prompt,value.length-1),...lostValues(body.prompt,value,reply.change?.items,[...pending.items,...p.items],now)]
  return {value,reply,wishes,stance,unmet,extras,doubts,given,missed}
 }
 // The second answer has to repair the fault of the first one. The wishes of the
 // first answer stay in force, and its correct parts keep their values.
 function repair(value,wishes,stance){
  if(!first?.wishes.length)return review(value,wishes,stance)
  const unsure=[],kept=[],rows=[...wishes]
  for(const w of first.wishes){
   const at=rows.findIndex(x=>x.never===w.never&&sameWords(x.quote,w.quote)),now=at<0?undefined:rows.splice(at,1)[0]
   if(!now||now.by===w.by||sameReading(w.by,now.by)){kept.push(now?{...now,names:[...new Set([...w.names,...now.names])],target:now.target||w.target}:w);continue}
   // The same words now mean something else. Neither reading is proven.
   unsure.push({quote:w.quote,from:w.by,to:now.by})
   kept.push(now)
  }
  let turn=review(value,[...kept,...rows],stance)
  const right=(first.given||[]).filter(g=>g.at!==undefined&&!first.unmet.some(u=>u.steps.includes(g.at))&&!first.missed.some(m=>g.wish.quote.includes(m)))
  let next=value.slice(),changed=false
  for(const {wish,at} of right){
   if(unsure.some(u=>u.quote===wish.quote))continue
   const was=first.value[at+1],own=turn.given.find(g=>g.wish.by===wish.by&&sameWords(g.wish.quote,wish.quote))
   if(own?.at===undefined){next.push(was);changed=true}
   else if(JSON.stringify(next[own.at+1])!==JSON.stringify(was)){next[own.at+1]=was;changed=true}
  }
  if(changed)try{turn=review(next,[...kept,...rows],stance)}catch{/* the second answer stands on its own */}
  for(const u of unsure){
   const at=turn.given.find(g=>g.wish.quote===u.quote||sameWords(g.wish.quote,u.quote))?.at
   turn.unmet=[...turn.unmet.filter(x=>!sameWords(x.quote,u.quote)),{quote:u.quote,why:'unsure',steps:at===undefined?[]:[at]}]
  }
  return {...turn,unsure}
 }
 // What the person reads: the talk of the model as far as it may speak, then the
 // facts of the application.
 function finish({value,reply,wishes,stance,unmet=[],extras=[],doubts=[],missed=[],unsure=[]}){
  const bad=new Set([...unmet.flatMap(u=>u.steps),...extras]),open=unmet.filter(u=>u.why!=='unsure')
  const names=[...open.map(u=>u.quote),...missed.filter(m=>!unmet.some(u=>u.quote.includes(m)))]
  if(bad.size){
   // An action that does not match its wish is not offered. Neither is an entry
   // whose hour was counted from it.
   const actions=value.slice(1)
   actions.forEach((a,n)=>{if(bad.has(n-1)&&a.includes('after')&&!bad.has(n)){bad.add(n);if(typeof a[1]==='string')names.push(a[1])}})
   const rest=actions.filter((a,n)=>!bad.has(n))
   try{reply=decode([value[0],...rest])}catch{reply={said:'',notes:[],views:[],topics:[],about:[],memo:''}}
  }
  const {said,line}=speak({text:String(value[0]||'').trim(),reply,stance,wishes,request:body.prompt,...setting(),pl})
  const late=names.length?t('Tego jeszcze nie ująłem: ','Not covered yet: ')+[...new Set(names)].map(m=>'„'+m+'”').join(', ')+'.':''
  // Only the person can choose between two readings of the same words.
  const choice=unsure.map(u=>'„'+u.quote+'”: '+t('chodzi o ','do you mean ')+reading(u.from,pl)+t(' czy ',' or ')+reading(u.to,pl)+'?').join('\n')
  const spare=extras.length?t('Pominąłem zmianę, o którą nie było prośby.','I left out a change that was not asked for.'):''
  const look=doubts.length&&reply.change?t('Sprawdź, czy o to chodzi: ','Check that this is what you mean: ')+doubts.map(x=>'„'+x+'”').join(', ')+'.':''
  const {trace,notes=[],...shown}=reply
  // Without a list the kind of a single wish is unproven, so the draft already
  // says that an hour alone does not ring.
  const fresh=(reply.change?.items||[]).filter(i=>['Task','Event','Study'].includes(i.kind)&&i.time&&![...p.items,...pending.items].some(x=>x.id===i.id))
  const silent=!wishes.length&&fresh.length>0&&fresh.every(i=>!i.remind)?fresh.length>1?t('Bez przypomnień.','No reminders are set.'):t('Bez przypomnienia.','No reminder is set.'):''
  // An answer built on saved data leaves the history sooner than small talk.
  const used={finance:data?.finance||data?.goals||data?.draft?.budgetGBP,entries:data?.schedule||data?.projects||data?.groups||data?.draft,notes:data?.notes?.length||input.notes.length}
  const subjects={finance:'money',entries:'the calendar',notes:'a saved fact'}
  for(const [topic,found] of Object.entries(used))if(found&&!shown.topics.includes(topic)){shown.topics.push(topic);shown.about.push(subjects[topic])}
  return {reply:{...shown,said,text:[said,(late||choice)&&line&&!reply.change&&!shown.views?.length?'':line,...notes,silent,look,late,spare,choice].filter(Boolean).join('\n'),...late||choice?{missed:[...new Set([...names,...unsure.map(u=>u.quote)])]}:{}},tokens}
 }
 for(;;){
  const result=await adapter.ask(config,{guide:guide+extra,input:data?{...input,data}:input,left:adapter.requests-requests})
  tokens+=result.tokens;requests+=result.requests
  try{
   const {wishes,stance,answer}=adapter.answer(result,{draft:pending.items.length>0,retried})
   // A refused answer still tells what the model understood.
   if(!retried&&!readRequests(answer).length)first={wishes,given:[],unmet:[],missed:[]}
   const wanted=readRequests(answer)
   if(wanted.length&&(!data||answer.length===wanted.length+1)){
    // Other actions of an unfinished answer never run. The next answer repeats them.
    const found=data?undefined:readData(wanted,p,body,now,related)
    if(!found)throw new TurnError(data?'reread':'read')
    data=found
    extra=adapter.read
    continue
   }
   // The data has arrived, so a repeated read beside complete actions is spare.
   const value=answer.filter(a=>!wanted.includes(a))
   const turn=retried?repair(value,wishes,stance):review(value,wishes,stance)
   if(retried)return finish(first?.reply&&turn.unmet.length>first.unmet.length&&!turn.unsure?.length?first:turn)
   const speech=speak({text:String(value[0]||'').trim(),reply:turn.reply,stance,wishes,request:body.prompt,...setting(),pl})
   if(turn.unmet.length||turn.missed.length){first=turn;throw new TurnError('missed',[explain(turn.unmet),...turn.missed].filter(Boolean).join('; '))}
   if(speech.retry){first=turn;throw new TurnError('promise')}
   return finish(turn)
  }catch(error){
   const known=error instanceof TurnError
   // Only the person can choose between matching entries. Do not pay for a retry.
   // The options may include bills or notes, so they are shown but not remembered.
   if(known&&error.reason==='ambiguous')return {reply:{text:error.question(pl),local:error.detail,views:[],topics:[],about:[],memo:'Several entries match, the app asked which one.'},tokens}
   if(known&&error.reason==='elsewhere')return {reply:{text:error.hint(pl),views:[],topics:[],about:[],memo:'The entry is on another day, the app asked about it.'},tokens}
   if(retried||requests>=adapter.requests){
    if(first?.reply)return finish(first)
    // Twice a report without an action. The application says what is true.
    if(known&&error.reason==='claim')return {reply:{text:t('Nie przygotowałem jeszcze szkicu tej zmiany.','I have not drafted this change yet.'),said:'',views:[],topics:[],about:[],memo:'Nothing was drafted.'},tokens}
    hint=known&&error.hint(pl)||hint
    return {reply:{invalid:true,...hint?{hint}:{}},tokens}
   }
   retried=true
   hint=known&&error.hint(pl)||''
   extra='\nYour last answer was refused and nothing ran. '+(known?error.retry:'It could not be read.')+adapter.retry
  }
 }
}
