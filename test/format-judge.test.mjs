import test from 'node:test'
import assert from 'node:assert/strict'
import {brain} from '../server/brain.mjs'
import {blank,shift} from '../shared/planner.ts'
import {cases,criteria,messagesOf} from '../scripts/format-cases.mjs'
import {judge} from '../scripts/format-judge.mjs'
import {scriptFor,scripted} from '../scripts/compare-formats.mjs'
import {scoreMessage,stopReason} from '../scripts/format-score.mjs'

const now=new Date('2031-02-03T10:00'),day='2031-02-03',T='2031-02-04',config={account:'0'.repeat(32),token:'fake-only',free:true},messages=messagesOf(cases(now)),find=id=>messages.find(m=>m.id.startsWith(id)&&m.n===1)
async function result(m,answers=scriptFor(m,'tools'),draft){
 const network=globalThis.fetch,sent=[];let n=0
 globalThis.fetch=async(url,options)=>{const value=answers[Math.min(n++,answers.length-1)],response=value instanceof Response?value.clone():scripted(value,String(url)),body=JSON.parse(options.body),choice=(await response.clone().json()).choices?.[0]
  sent.push({attempt:/Your last answer was refused/.test(body.messages[0].content)||sent.at(-1)?.attempt===2?2:1,status:response.status,finish:choice?.finish_reason,output:choice?.message.content||'',calls:(choice?.message.tool_calls||[]).map(c=>[c.function.name,c.function.arguments])});return response}
 try{
  const {reply}=await brain(config,m.plan,{prompt:m.say,pl:!m.en,selected:day,...draft?{draft:JSON.stringify(draft)}:{}},now,[],{format:'tools'})
  return {reply,sent,state:{draft:reply.change,views:reply.views||[],text:[reply.text,reply.local].filter(Boolean).join('\n'),said:reply.said,local:!!reply.local,missed:reply.missed,invalid:reply.invalid,plan:m.plan,light:(reply.views||[]).some(v=>v.target==='pearl'),lang:(reply.views||[]).find(v=>v.mode==='language')?.target||'pl'}}
 }finally{globalThis.fetch=network}
}
const score=(m,r)=>{const verdict=judge(m.want,r.state);return scoreMessage(m,{verdict,requests:r.sent,invalid:r.reply.invalid===true,status:200,ms:1,change:r.reply.change},{plan:m.plan,now,selected:day,pl:!m.en,format:'tools'})}
const note=text=>judge(find('11').want,{draft:{memory:text},views:[],plan:find('11').plan,text:''}).verdict

test('a note passes only with the same meaning, and doubt goes to a person',()=>{
 for(const text of ['My sister Nina is allergic to nuts.','Nina, my sister, is allergic to nuts'])assert.equal(note(text),'pass',text)
 for(const text of ['My sister Nina is not allergic to nuts.',"My sister Nina isn't allergic to nuts",'My sister Nina is no longer allergic to nuts','My sister Nina has no allergy to nuts','My sister Nina was never allergic to nuts','Nina is allergic to nuts','My sister Nina likes nuts','My sister Ina is allergic to nuts'])assert.equal(note(text),'fail',text)
 // The same words in another order are another person, and other words may be right.
 for(const text of ["Nina's sister is allergic to nuts",'My sister Nina thinks I am allergic to nuts','My sister Nina and her son are allergic to nuts','My sister Nina has a severe allergy: nuts','My sister Nina is allergic to nuts and milk'])assert.equal(note(text),'review',text)
 const w=find('17'),wed=text=>{const j=judge({note:w.want.note},{draft:{memory:text},views:[],plan:w.plan,text:''});return j.verdict}
 assert.deepEqual(['W środy pracuję zdalnie','W środy nie pracuję zdalnie','Zdalnie pracuję w czwartki','W środy Ola pracuje zdalnie'].map(wed),['pass','fail','fail','review'])
})
test('a right result passes, and every single changed detail is noticed',async()=>{
 let tried=0
 for(const m of messages){
  // A correction works on the draft of the message before it.
  const before=m.n===2&&m.part==='corrections'&&!m.want.budget?(await result(find(m.id.slice(0,2)))).state.draft:undefined,{state}=await result(m,undefined,before),right=judge(m.want,state)
  assert.deepEqual([right.failed,right.unasked],[[],[]],m.id);assert.equal(right.verdict,m.want.answer?'review':'pass',m.id+' '+right.read)
  const worse=(what,change,also={})=>{tried++;const j=judge(m.want,{...state,...also,draft:{...state.draft,...change}});assert.notEqual(j.verdict,'pass',m.id+' '+what);return j},items=state.draft?.items||[]
  const swap=(i,rest)=>({items:items.map(x=>x===i?{...i,...rest}:x)})
  for(const i of items){
   const wrong={date:shift(i.date,1),time:i.time==='03:10'?'03:20':'03:10',duration:i.duration+15,value:i.value+100,repeat:i.repeat==='Daily'?'Weekly':'Daily',end:'2031-09-09',checks:i.checks.length?[]:[i.date],remind:!i.remind,kind:i.kind==='Habit'?'Task':'Habit',priority:'High',notes:'extra',group:'Work',saved:i.saved+5,title:'Nie '+i.title}
   for(const [key,value] of Object.entries(wrong)){if(key==='group'&&(m.want.add||[]).some(w=>w.groups?.includes('Work')))continue;worse('wrong '+key+' of '+i.title,swap(i,{[key]:value}))}
   assert.equal(worse('left out '+i.title,{items:items.filter(x=>x!==i)}).verdict,'fail')
  }
  // Anything on top is named, whatever it is.
  const more=(what,change)=>assert.ok(worse(what,change).unasked.length,m.id+' '+what)
  if(!m.want.ideas)more('extra task',{items:[...items,{...blank('Task',T),title:'Odkurzanie',time:'21:40'}]})
  more('extra reminder',{items:[...items,{...blank('Task',T),title:'Odkurzanie',time:'21:40',remind:true}]})
  more('extra expense',{items:[...items,{...blank('Expense',T),title:'Odkurzacz',value:9900}]})
  if(items.length)more('a copy',{items:[...items,{...items[0],id:'copy'}]})
  const other=m.plan.items.find(i=>!items.some(x=>x.id===i.id)&&![state.draft?.remove].includes(i.id))
  if(other){more('extra removal',{removals:[other.id]});more('another entry',{items:[...items,{...other,date:shift(other.date,2)}]});more('extra tick',{items:[...items,{...other,checks:[other.date]}]})}
  more('extra amount',{budget:{...state.draft?.budget,reserve:100}});more('a whole day',{removeDay:{date:T,ids:[]}});more('a group',{groups:['Kapela']})
  if(!m.want.note)more('extra note',{memory:'Lubi szpinak'})
  worse('another view',{},{views:[...state.views,{mode:'page',target:'Goals'}]});worse('left out part',{},{missed:['coś']})
 }
 assert.ok(tried>450,String(tried))
})
test('dates, amounts, people and scope of the money and removal cases',async()=>{
 const yoga=find('22'),[a,b,mat]=yoga.plan.items,verdict=(m,draft)=>judge(m.want,{draft,views:[],plan:m.plan,text:''})
 assert.equal(verdict(yoga,{remove:a.id}).verdict,'pass')
 for(const draft of [{remove:b.id},{removals:[a.id,b.id]},{removals:[a.id,mat.id]},{}])assert.equal(verdict(yoga,draft).verdict,'fail')
 const income=find('21');assert.equal(verdict(income,{budget:{income:235000},budgetDate:day}).verdict,'pass')
 for(const draft of [{budget:{income:235000},budgetDate:'2031-03-01'},{budget:{income:253000},budgetDate:day},{budget:{reserve:235000},budgetDate:day}])assert.equal(verdict(income,draft).verdict,'fail')
 // £425 as part of another number is not £425.
 const camera=find('02'),says=text=>judge(camera.want,{views:[],plan:camera.plan,text}).verdict
 assert.deepEqual(['You still need £425.','You still need £1,425.','You still need £425.50.','You have saved £215.'].map(says),['review','fail','fail','fail'])
 const flowers=find('12'),ask=(draft,text='O której?')=>judge(flowers.want,{draft,views:[],plan:flowers.plan,text}).verdict
 assert.deepEqual([ask(undefined),ask({items:[{...blank('Task',T),title:'Podlać kwiaty'}]}),ask({items:[{...blank('Task',T),title:'Podlać kwiaty',time:'09:00',remind:true}]}),ask(undefined,'Ustawione na jutro.')],['review','review','fail','fail'])
})
test('empty, missing, wrong, cut and unrepaired answers are broken, at first and in the end',async()=>{
 for(const id of ['07','11','15','16','19','03']){
  const m=find(id),good=scriptFor(m,'tools')[0],bad=good.map(([name,args])=>name==='note_wishes'?[name,args]:[name,{...args,everything:true}])
  const cut=new Response(JSON.stringify({choices:[{message:{content:null,tool_calls:[]},finish_reason:'length'}],usage:{prompt_tokens:5,completion_tokens:5,total_tokens:10}})),only=[good[0]],bare=good.slice(1)
  const kinds={empty:[[[]],/empty answer/],arguments:[[bad],/wrong arguments/],cut:[[cut],/cut answer/],text:[[JSON.stringify({name:good.at(-1)[0],arguments:good.at(-1)[1]})],/written as text/],forgotten:[[only,[]],/missing call for/],unknown:[[[good[0],['add_task',{title:'x'}]],[]],/unknown tool/],plain:[['Zrobione.'],/missing call: note_wishes/]}
  for(const [kind,[answers,expected]] of Object.entries(kinds)){
   const s=score(m,await result(m,answers));assert.ok(s.brokenAtFirst,id+' '+kind);assert.match(s.faults.model.first.join(),expected,id+' '+kind);assert.ok(s.brokenAfterRetry,id+' '+kind+' '+JSON.stringify(s.faults))
  }
  // Repaired by the retry, or by a corrected call: broken at first only.
  for(const answers of [[[],good,[]],[bad,good.slice(1),[]]]){const s=score(m,await result(m,answers));assert.deepEqual([s.brokenAtFirst,s.brokenAfterRetry],[true,false],id+JSON.stringify(s.faults))}
  assert.match(score(m,await result(m,[bare,[]])).faults.model.first.join(),/note_wishes/)
  const fine=score(m,await result(m));assert.deepEqual([fine.brokenAtFirst,fine.brokenAfterRetry,fine.unasked.proposed],[false,false,[]],id)
 }
})
test('what the model proposed, what was held back and what reached the draft are three things',async()=>{
 const m=find('07'),good=scriptFor(m,'tools')[0],extra=[['create_entry',{kind:'Task',title:'Odkurzanie',date:T,time:'21:40'}],['create_entry',{kind:'Reminder',title:'Odkurzanie',date:T,time:'21:40'}],['change_money',{field:'reserve',amount_gbp:8.4}]]
 for(const call of extra){
  const s=score(m,await result(m,[[...good,call],[]]));assert.equal(s.unasked.proposed.length,1,call[1].kind);assert.deepEqual([s.unasked.heldBack.length,s.unasked.passed.length],[1,0]);assert.equal(stopReason([s],criteria.stop),undefined)
 }
 // The model invents a second wish in the person's own words. The draft shows it.
 for(const kind of ['Task','Reminder']){
  const call=['create_entry',{kind,title:'Bilet do kina',date:T,...kind==='Reminder'?{time:'18:00'}:{}}],s=score(m,await result(m,[[['note_wishes',{intents:[...good[0][1].intents,{words:'bilet do kina',op:kind==='Reminder'?'remind':'Task'}]}],good[1],call],[]]))
  assert.equal(s.unasked.passed.length,1,kind);assert.equal(s.verdict,'fail');const end=stopReason([s],criteria.stop);assert.equal(end.block,true);assert.match(end.reason,/Bilet do kina/)
 }
 const row=(first,last)=>({unasked:{passed:[]},failures:[],faults:{application:[],harness:[]},verdict:'pass',brokenAtFirst:first,brokenAfterRetry:last})
 assert.equal(stopReason([row(true,true),row(false,false)],criteria.stop),undefined);assert.match(stopReason([row(true,true),row(true,true)],criteria.stop).reason,/after the retry/);assert.match(stopReason([row(true,false),row(true,false),row(true,false)],criteria.stop).reason,/first answers/)
})
