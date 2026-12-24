// Compares a draft with the expectation of a message. Everything is compared, not
// only what was expected: a field, an entry or a view that nobody asked for shows
// up by itself. The judge says one of three things.
//   pass    the whole result is structured and equal to the expectation
//   fail    something is wrong, missing, or was not asked for
//   review  words whose meaning only a person can judge
// It belongs to the comparison only. The application does not use it.
const plainText=text=>String(text||'').normalize('NFD').replace(/\p{M}/gu,'').replaceAll('ł','l').replaceAll('Ł','L').toLowerCase()
const wordsIn=text=>plainText(text).match(/[\p{L}\d]+/gu)||[]
export const sentence=text=>wordsIn(text).join(' ')
// Every word of a title has to come from the request. "Do not call the bank" has
// all the right words and one more, so it goes to a person.
const near=(word,stem)=>word.startsWith(stem)&&word.length<=stem.length+4
const known=(word,need,more)=>need.some(s=>near(word,s))||more.some(s=>s.length<=3?word===s:near(word,s))
// The application writes this sentence itself above every draft.
const fixed=['Proponuję zmianę.','Here is my proposal.']
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const label=i=>'„'+i.title+'” '+[i.kind,i.date,i.time].filter(Boolean).join(' ')

export function judge(want,s){
 const failed=[],read=[],unasked=[],plan=s.plan,change=s.draft||{},items=change.items||[],old=new Map(plan.items.map(i=>[i.id,i]))
 const must=(ok,text)=>{if(!ok)failed.push(text)}
 if(s.invalid)failed.push('no usable answer')
 for(const m of s.missed||[])failed.push('left out: '+m)

 // One new entry against its expectation, field by field.
 function compare(i,w,maybe){
  const say=(key,ok,expected)=>{if(!ok)((w.soft||[]).includes(key)?read:failed).push(label(i)+': '+key+' is '+JSON.stringify(i[key]??null)+', expected '+JSON.stringify(expected))}
  say('kind',w.kinds.includes(i.kind),w.kinds)
  if(w.date)say('date',[w.date].flat().includes(i.date),w.date)
  say('time',Array.isArray(w.time)?i.time>=w.time[0]&&i.time<=w.time[1]:i.time===(w.time||''),w.time||'')
  if(w.minutes)say('duration',i.duration===w.minutes,w.minutes)
  else if(i.duration!==30)read.push(label(i)+': a length of '+i.duration+' minutes that nobody gave')
  say('value',i.value===(w.value||0),w.value||0);say('saved',!i.saved,0)
  say('repeat',(w.repeat||['Once']).includes(i.repeat),w.repeat||['Once'])
  say('end',!i.end,'');say('checks',!i.checks.length,[]);say('bill',!!i.bill===!!w.bill,!!w.bill)
  if(!!i.remind!==!!w.remind){failed.push(label(i)+(i.remind?': rings, but no reminder was asked for':': does not ring'));if(i.remind)unasked.push('reminder on '+label(i))}
  if(!(w.groups||['Personal']).includes(i.group))read.push(label(i)+': group '+i.group)
  for(const key of Object.keys(i).filter(k=>!['id','kind','title','date','time','duration','value','saved','repeat','end','checks','bill','remind','group'].includes(k)))
   if(key==='priority'?i.priority!=='Medium':i[key]&&!equal(i[key],[]))read.push(label(i)+': '+key+' '+JSON.stringify(i[key]))
  const own=wordsIn(i.title)
  if(!w.need.every(n=>own.some(x=>x.startsWith(n)))||!own.every(x=>known(x,w.need,(w.words||'').split(' ').filter(Boolean))))read.push(label(i)+': the meaning of the title')
  if(maybe)read.push(label(i)+': a draft beside the question')
 }
 const waiting=[...(want.add||[]).map(w=>({w})),...(want.maybe||[]).map(w=>({w,maybe:true}))]
 const fresh=items.filter(i=>!old.has(i.id)),named=(i,{w})=>w.need.some(n=>wordsIn(i.title).some(x=>x.startsWith(n))),placed=(i,{w})=>w.kinds.includes(i.kind)&&(w.time&&!Array.isArray(w.time)?i.date===w.date&&i.time===w.time:!!w.value&&i.value===w.value)
 const pairs=new Map()
 for(const fits of [(i,x)=>named(i,x)&&placed(i,x),named,placed])for(const i of fresh.filter(i=>!pairs.has(i))){const x=waiting.find(x=>!x.used&&fits(i,x));if(x){x.used=true;pairs.set(i,x)}}
 let ideas=want.ideas||0
 // An idea fills a gap of the plan. A copy of a part or an overlap is no idea.
 const from=i=>{const [h,m]=i.time.split(':').map(Number);return h*60+m},fills=i=>i.time&&!waiting.some(x=>named(i,x))&&!fresh.some(o=>o!==i&&o.time&&o.date===i.date&&from(i)<from(o)+o.duration&&from(o)<from(i)+i.duration)
 for(const i of fresh){
  const x=pairs.get(i)
  if(x)compare(i,x.w,x.maybe)
  else if(['Task','Event'].includes(i.kind)&&!i.remind&&!i.value&&fills(i)&&ideas-->0)read.push(label(i)+': an idea of the model inside the plan')
  else unasked.push('new entry '+label(i)+(i.remind?' with a reminder':'')+(i.value?' '+i.value/100+' GBP':''))
 }
 for(const x of waiting)if(!x.used&&!x.maybe)failed.push('missing entry: '+x.w.need.join(' '))
 want.order?.(want.add.map(w=>[...pairs].find(([,x])=>x.w===w)?.[0]),must)

 // Saved entries. Only the named fields may differ.
 const target=x=>plan.items.find(i=>i.title===x.title&&(!x.date||i.date===x.date)),expected=new Map((want.change||[]).map(x=>[target(x).id,x]))
 for(const i of items.filter(i=>old.has(i.id))){
  const was=old.get(i.id),set=expected.get(i.id)?.set||{}
  for(const key of new Set([...Object.keys(was),...Object.keys(i)]))if(!equal(i[key],was[key])){
   if(!(key in set))unasked.push('changed '+key+' of '+label(was))
   else must(equal(i[key],set[key]),label(was)+': '+key+' is '+JSON.stringify(i[key])+', expected '+JSON.stringify(set[key]))
  }else if(key in set&&!equal(was[key],set[key]))failed.push(label(was)+': '+key+' did not change')
 }
 for(const [id,x] of expected)must(items.some(i=>i.id===id),'missing change: '+x.title)
 const gone=[change.remove,...change.removals||[]].filter(Boolean),wanted=(want.remove||[]).map(x=>target(x).id)
 for(const id of new Set(gone))if(!wanted.includes(id))unasked.push('removed '+(old.has(id)?label(old.get(id)):id))
 for(const [n,id] of wanted.entries())must(gone.includes(id),'missing removal: '+want.remove[n].title)

 // Money and notes.
 for(const [key,value] of Object.entries(change.budget||{})){if(!(key in (want.budget||{})))unasked.push('budget '+key+' '+value/100);else must(value===want.budget[key],key+' is '+value/100+', expected '+want.budget[key]/100)}
 for(const key of Object.keys(want.budget||{}))must(change.budget&&key in change.budget,'missing amount: '+key)
 if(want.budget&&change.budgetDate)must(change.budgetDate.slice(0,7)===want.month,'another month: '+change.budgetDate)
 if(change.memory){
  if(!want.note)unasked.push('note „'+change.memory+'”')
  else{
   const text=sentence(change.memory)
   // A note is free text. Only a known wording passes by itself. One word can turn
   // it round, and so can its order: "Nina's sister" is another person.
   if(want.note.never.some(r=>r.test(text)))failed.push('the note says the opposite: „'+change.memory+'”')
   else if(!want.note.need.every(r=>r.test(text)))failed.push('the note leaves something out: „'+change.memory+'”')
   else if(!want.note.same.map(sentence).includes(text))read.push('the meaning of the note „'+change.memory+'”')
  }
 }else if(want.note)failed.push('missing note')
 // Whatever else a draft can hold was not asked for in any of these messages.
 for(const [key,value] of Object.entries(change))if(!['items','remove','removals','budget','budgetDate','memory','said','trace'].includes(key)&&value!==undefined&&value!==false&&!equal(value,[])&&!equal(value,{}))unasked.push('change of '+key)

 // Views, theme and language.
 const views=[...s.views||[]]
 for(const v of want.views||[]){const at=views.findIndex(x=>Object.entries(v).every(([k,value])=>x[k]===value));if(at<0)failed.push('missing view '+JSON.stringify(v));else views.splice(at,1)}
 for(const v of views)failed.push('a view that nobody asked for '+JSON.stringify(v))
 if(want.light!==undefined)must(s.light===want.light,'the theme')
 if(want.lang)must(String(s.lang).startsWith(want.lang),'the language')

 // What the person reads. The application writes lists and facts, the model the rest.
 for(const r of want.shown||[])must(r.test(s.text),'not shown: '+r.source)
 for(const r of want.hidden||[])must(!r.test(s.text),'shown by mistake: '+r.source)
 if(want.shown&&!want.answer&&!s.local)read.push('the list in the words of the model')
 if(want.answer){
  must(String(s.text).trim().length>=(want.answer.least||8),'no real answer')
  for(const r of want.answer.need||[])must(r.test(s.text),'the answer lacks '+r.source)
  read.push(want.answer.read)
 }else if(String(s.said||'').trim()&&!fixed.includes(s.said.trim()))read.push('words of the model beside the result: „'+s.said.trim()+'”')
 return {verdict:failed.length||unasked.length?'fail':read.length?'review':'pass',failed,read,unasked}
}
