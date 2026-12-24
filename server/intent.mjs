import {budgetAt,dateKey,minutes,occurs,scheduled,shift} from '../shared/planner.ts'
import {alike,kin,wordsOf} from '../shared/words.ts'
import {valuesIn,sameClock} from './values.mjs'
import {differentTarget,namesIn} from './catalogue.mjs'
import {effectOf,operations} from './intents.mjs'

// Compares each wish with what its action really did. The wish and its tool come
// from the model, the effect comes from the checked draft. A wish counts only if
// the right kind of thing changed, on the right entry, with the values that the
// person gave for it. The message of the model is never used as evidence.
const planned=['Task','Event','Study']
const kinds={Task:[...planned,'Shopping','Habit'],Event:planned,Study:planned,Habit:['Habit',...planned],Goal:['Goal'],Expense:['Expense'],Bill:['Bill'],Shopping:['Shopping'],Alarm:['Alarm'],Medication:['Medication']}
const creates=[...Object.keys(kinds),'remind']
const ending=i=>{const n=(minutes(i.time)+i.duration)%1440;return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')}
const kindOf=i=>i.bill?'Bill':i.kind
const amounts=['budget','reserve','costs','estimate']
const bulk=['shift','replan','removeDay']
const significant=text=>wordsOf(text).filter(w=>w.length>=3)
const mentions=(quote,title)=>{const words=wordsOf(quote),own=significant(title);return own.length>0&&own.every(w=>words.some(v=>kin(v,w)))}
const overlap=(quote,titles)=>{const words=significant(quote);return Math.max(0,...titles.map(title=>{const own=significant(title);return own.length?own.filter(w=>words.some(v=>kin(v,w))).length/own.length:0}))}
// Two lists can cut the same words a little differently.
export function sameWords(a,b){
 const x=wordsOf(a),y=wordsOf(b),both=(p,q)=>p.filter(w=>q.some(v=>w===v||kin(w,v))).length
 return x.length>0&&y.length>0&&both(x,y)*5>=x.length*3&&both(y,x)*5>=y.length*3
}
// A wish has to come from the message, so an invented one changes nothing.
export function spoken(quote,request){
 const words=wordsOf(quote),own=wordsOf(request)
 return words.length>0&&words.filter(w=>own.some(v=>kin(w,v))).length*2>=words.length
}

const digits=text=>new Set([...text.matchAll(/\d+/g)].map(m=>Number(m[0])).filter(n=>n>0))
function foreign(quote,request,wishes){
 const asked=digits(request),quoted=new Set(wishes.flatMap(w=>[...digits(w.quote)]))
 return [...digits(quote)].some(n=>!asked.has(n))&&[...asked].some(n=>!quoted.has(n))
}
export const changesData=op=>!['view',undefined].includes(effectOf(op))
const isData=s=>changesData(s.op)
export function reviewIntent({wishes,stance,strict=false,reply,request,plan,pending=[],budget={},history=[],now=new Date()}){
 const today=dateKey(now),final=new Map((reply.change?.items||[]).map(i=>[i.id,i])),earlier=new Map([...plan.items,...pending].map(i=>[i.id,i]))
 const steps=(reply.trace||[]).map(s=>({...s,items:[...s.ids].map(id=>final.get(id)).filter(Boolean)}))
 const subjects=s=>[...s.items,...s.removed,...s.same?[s.same]:[]]
 const titles=s=>[...subjects(s).map(i=>i.title),...typeof s.cmd[1]==='string'?[s.cmd[1]]:[]]
 const changed=i=>{const old=earlier.get(i.id);return !old||JSON.stringify(old)!==JSON.stringify(i)}
 const moved=i=>{const old=earlier.get(i.id);return !old||old.date!==i.date||old.time!==i.time}

 // Did this action produce the kind of effect that the wish names?
 function effect(by,s){
  // An action that was left out explains itself in a note of the application.
  if(s.skipped)return true
  const all=[...s.items,...s.same?[s.same]:[]]
  if(by==='remind')return all.length>0&&all.every(i=>i.remind&&!!i.time)
  if(kinds[by]){
   if(s.op==='sessions')return ['Study','Task','Event'].includes(by)&&all.length>0
   return all.length>0&&all.every(i=>kinds[by].includes(kindOf(i))&&(by!=='Habit'||i.kind==='Habit'||i.repeat!=='Once'))
  }
  if(by==='move')return s.items.length>0&&s.items.some(moved)
  if(by==='edit')return s.items.length>0&&s.items.some(changed)
  if(['remove','removeDay'].includes(by))return s.removed.length>0||s.op!=='remove'
  if(amounts.includes(by))return s.field===(by==='budget'?'income':by)
  return true
 }
 // Fields that the model itself lists for a wish have to be set by the action.
 function fields(names,s){
  return names.every(name=>s.items.every(i=>{
   const old=earlier.get(i.id),was=key=>!old||JSON.stringify(old[key])!==JSON.stringify(i[key])
   if(name==='repeat')return i.repeat!=='Once'||!!old&&was('repeat')
   if(name==='priority')return i.priority!=='Medium'||!!old&&was('priority')||kinds[s.op]&&s.cmd[8]!=null||s.op==='edit'&&!!s.cmd[2]?.priority
   if(name==='alert')return i.remind
   if(name==='time')return !!i.time
   if(name==='group')return !old?i.group!=='Personal'||s.cmd[5]!=null:was('group')||s.op==='edit'&&s.cmd[2]?.group!=null
   if(name==='after')return !!i.after||s.cmd.includes('after')
   if(name==='until')return !!i.end
   if(name==='notes')return !!i.notes
   return true
  }))
 }
 // The wish names one entry, the action touched another one.
 function wrongEntry(quote,s){
  const own=subjects(s)
  if(!own.length||s.op==='shift'||s.op==='replan'||s.op==='removeDay'||own.some(i=>mentions(quote,i.title)))return false
  const known=[...new Map([...plan.items,...pending].map(i=>[i.id,i])).values()].filter(i=>!i.private&&i.kind!=='Medication'&&!own.some(o=>o.id===i.id||o.title===i.title))
  const touches=own.some(i=>earlier.has(i.id))
  return touches&&known.some(i=>mentions(quote,i.title)&&(s.op!=='deposit'&&s.op!=='withdraw'||i.kind==='Goal'))
 }
 // A view, a theme or a language has to be the one that was named.
 function target(quote,s,wished){
  const real=s.op==='open'&&s.cmd[1]==='Chat'?undefined:s.cmd[1]
  if(wished&&typeof real==='string'&&s.op!=='list'&&wished.toLowerCase()!==real.toLowerCase())return 'view'
  return typeof real==='string'&&differentTarget(s.op,quote,real)?'view':''
 }
 // Notes and groups are chosen by their words, like entries by their titles.
 function textTarget(quote,s){
  if(['forget','replace'].includes(s.op)){
   const old=reply.change?.forget
   if(old&&!overlap(quote,[old])&&(s.op==='replace'?!overlap(String(s.cmd[2]),[old]):plan.memory.some(n=>n!==old&&overlap(quote,[n])>0)))return 'entry'
  }
  if(s.op==='remember'&&!wordsOf(quote).some(w=>w.length>=4&&wordsOf(String(s.cmd[1])).some(v=>kin(v,w))))return 'entry'
  if(['rename','moveGroup','removeGroup','groupType'].includes(s.op)){
   const wanted=plan.groups.filter(g=>mentions(quote,g))
   if(wanted.length&&!wanted.some(g=>alike(String(s.cmd[1]),g)))return 'entry'
  }
  return ''
 }
 // Compare the values of one quote with the fields of one action.
 function clash(quote,s){
  if(!isData(s))return target(quote,s)
  if(s.skipped||s.same&&!s.items.length)return ''
  // A whole day cannot follow from words that name one of its entries.
  if(bulk.includes(s.op)){
   const left=(s.cmd[3]?.except||[]).map(String),hit=s.op==='removeDay'?plan.items.filter(i=>reply.change?.removeDay?.ids.includes(i.id)):s.items
   if(hit.length>1&&hit.some(i=>mentions(quote,i.title)&&!left.some(t=>alike(t,i.title))))return 'scope'
  }
  const about=textTarget(quote,s)
  if(about)return about
  const v=valuesIn(quote,today),items=s.items,args=JSON.stringify(s.cmd.slice(1)),entry=creates.includes(s.op)||['edit','move','remind'].includes(s.op)
  const olds=items.map(i=>earlier.get(i.id)).filter(Boolean)
  const clocks=[...args.matchAll(/\b([01]\d|2[0-3]):[0-5]\d\b/g)].map(m=>m[0]),days=[...args.matchAll(/\b\d{4}-\d{2}-\d{2}\b/g)].map(m=>m[0])
  const timed=items.filter(i=>scheduled(i)||i.remind)
  if(entry&&timed.length&&!v.relative&&!s.cmd.includes('after')){
   const starts=timed.map(i=>i.time),ends=timed.filter(i=>i.time).map(i=>(minutes(i.time)+i.duration)%1440).map(n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0'))
   const before=olds.map(i=>i.time)
   const open=v.times.filter(x=>!x.refused&&!x.limit)
   // An hour that the person ruled out may not be the result.
   if(v.times.some(x=>x.refused&&starts.some(time=>sameClock(x,time)))&&!open.some(x=>starts.some(time=>sameClock(x,time))))return 'time'
   for(const x of open)if(!(x.end?[...starts,...ends]:starts).some(time=>sameClock(x,time))&&!before.some(time=>sameClock(x,time))&&!items.some(i=>i.title.includes(x.time)))return 'time'
   // The earlier hour explains itself, but then the new one has to be there too.
   if(open.length&&!open.some(x=>[...starts,...ends].some(time=>sameClock(x,time))))return 'time'
   if(open.length>1&&olds.length&&open.some(x=>before.some(time=>sameClock(x,time)))&&!open.some(x=>starts.some(time=>sameClock(x,time)&&!before.includes(time))))return 'time'
  }
  const wantedDays=v.dates.filter(d=>!d.refused)
  if(wantedDays.length&&(items.length||days.length)&&!['done','reopen','order'].includes(s.op)){
   const real=items.flatMap(i=>[i.date,i.end,...i.time&&i.time<'06:00'?[shift(i.date,-1)]:[]]).filter(Boolean),before=olds.flatMap(i=>[i.date,i.end])
   const fits=d=>real.includes(d)||days.includes(d)||s.field&&reply.change?.budgetDate?.slice(0,7)===d.slice(0,7)||items.some(i=>i.repeat!=='Once'&&occurs(i,d))
   // A last day leaves room before it, except for the due date of a goal.
   const kept=d=>fits(d.date)||d.limit&&items.length>0&&items.every(i=>i.kind!=='Goal'&&i.date<=d.date)
   if(wantedDays.some(d=>!kept(d)&&!before.includes(d.date))||!wantedDays.some(kept))return 'date'
  }
  if(v.dates.some(d=>d.refused&&items.some(i=>i.date===d.date&&(creates.includes(s.op)||moved(i)))))return 'date'
  if(entry&&items.length===1&&scheduled(items[0])&&!wantedDays.length){
   const [i]=items,week=(new Date(i.date+'T12:00').getDay()+6)%7,wanted=v.weekdays.filter(d=>!d.refused&&!d.limit&&!wordsOf(i.title).some(w=>kin(w,d.text)))
   if(wanted.length&&!['Daily','Weekdays'].includes(i.repeat)&&!wanted.some(d=>d.day===week))return 'date'
  }
  if(entry&&items.length===1&&v.lengths.length){
   const [i]=items,old=olds[0],at=i.time?minutes(i.time):0,start=(new Date(i.date+'T'+(i.time||'00:00'))-now)/6e4
   const known=[i.duration,...old?[Math.abs(i.duration-old.duration),old.duration,...old.time&&i.time?[Math.abs(at-minutes(old.time))]:[]]:[]]
   if(scheduled(i)&&i.kind!=='Alarm'&&!v.relative&&!v.lengths.some(n=>i.title.includes(String(n))||i.title.includes(String(n/60)))&&!v.lengths.some(n=>known.includes(n)||Math.abs(start-n)<=5))return 'length'
  }
  // A removed or finished entry keeps its own day and hour. They have to agree
  // with the words, but agreeing alone gives no permission.
  if(['remove','done','reopen'].includes(s.op)){
   const own=[...s.removed,...items],days=v.dates.filter(d=>!d.refused&&!d.limit),clocks=v.times.filter(x=>!x.refused&&!x.limit)
   if(days.length&&own.length&&!own.every(i=>days.some(d=>i.date===d.date||i.repeat!=='Once'&&occurs(i,d.date))))return 'date'
   if(clocks.length&&own.some(i=>i.time)&&!own.every(i=>!i.time||clocks.some(x=>sameClock(x,i.time))))return 'time'
  }
  const amount=s.pennies??(['Expense','Bill','Goal','Shopping'].includes(s.op)&&items[0]?.value?items[0].value:s.op==='edit'&&s.cmd[2]?.GBP!=null?items[0]?.value:s.op==='editBill'&&s.cmd[4]?.GBP!=null?Math.round(Number(s.cmd[4].GBP)*100):undefined)
  if(amount!==undefined){
   if(v.foreign)return 'currency'
   // "100 more" is measured from the earlier amount.
   const old=s.field?budget[s.field]??budgetAt(plan,reply.change?.budgetDate||today)[s.field]:olds[0]?.value,given=v.amounts.filter(a=>!a.refused)
   // An amount without any digit in the words is taken only as the single wish.
   if(!given.length&&effectOf(s.op)==='money'&&steps.filter(isData).length>1)return 'amount'
   if(given.length&&!quote.includes('%')&&!given.some(a=>a.value===amount||old!==undefined&&a.value===Math.abs(amount-old)))return 'amount'
   if(v.amounts.some(a=>a.refused&&a.value===amount))return 'amount'
  }
  if(s.field){
   // The names of the four amounts are known to the application.
   const named=namesIn('money',quote)
   if(named.length===1&&named[0]!==s.field)return 'target'
  }
  // One of the person's own groups is named beside another group.
  if(creates.includes(s.op)&&items.length===1){
   const own=plan.groups.filter(g=>!['Personal','University','Work','Health','Home'].includes(g)&&mentions(quote,g)&&!alike(g,items[0].title))
   if(own.length===1&&items[0].group!==own[0])return 'group'
  }
  return ''
 }

 // Does a text name what this change touches? A title, a note, a group or the
 // name of an amount. A day, an hour or a sum is never a name.
 function names(text,s){
  const op=s.op
  if(amounts.includes(op))return namesIn('money',text).includes(s.field)
  if(op==='remember'||op==='replace')return overlap(text,[String(s.cmd.at(-1))])>=.6
  if(op==='forget')return overlap(text,[reply.change?.forget||String(s.cmd[1])])>=.3
  if(op==='setting')return typeof s.cmd[2]==='number'&&digits(text).has(s.cmd[2])
  if(['group','rename','moveGroup','removeGroup','groupType','section','area'].includes(op))return s.cmd.slice(1).some(x=>typeof x==='string'&&(overlap(text,[x])>=.5||namesIn('open',text).includes(x)))
  if(op==='removeDay')return false
  const share=overlap(text,titles(s))
  return /^last:|^#\d/.test(String(s.cmd[1]))||share>=.5&&!(share===.5&&astray(text,s))
 }
 // Half a title can match by chance, "add" and "additional" for example. A new
 // entry then also needs an hour that was given, or a place next to another entry.
 function astray(text,s){
  const i=s.items[0]
  if(!plain(s)||s.items.length!==1||!i.time||earlier.has(i.id)||s.cmd.includes('after')||valuesIn(text,today).times.some(x=>sameClock(x,i.time)))return false
  // A journey, a break or a preparation stands right before or after something.
  const gap=(a,b)=>Math.abs(minutes(b.time)-minutes(a.time)-a.duration)<=30
  return !steps.some(o=>o!==s&&o.items.some(j=>j.time&&j.date===i.date&&(gap(i,j)||gap(j,i))))
 }
 // The sum of money that an action sets or moves, if it does.
 const sumOf=s=>s.pennies??(['Expense','Bill','Goal','Shopping'].includes(s.op)&&typeof s.cmd[6]==='number'&&s.cmd[6]?Math.round(s.cmd[6]*100):typeof s.cmd[4]?.GBP==='number'?Math.round(s.cmd[4].GBP*100):undefined)
 function given(text,s){
  const sum=sumOf(s),old=s.field?budget[s.field]??budgetAt(plan,reply.change?.budgetDate||today)[s.field]:earlier.get([...s.ids][0])?.value
  return sum===undefined||text.includes('%')||valuesIn(text,today).amounts.some(a=>!a.refused&&(a.value===sum||old!==undefined&&a.value===Math.abs(sum-old)))
 }
 // One piece of the message justifies one change. What the accepted actions have
 // already explained cannot support another one.
 function supported(text,candidates,accepted){
  const v=valuesIn(text,today),kept=[...accepted],found=[],money=[]
  const spent=(sum,s)=>money.some(m=>m.sum===sum&&(names(text,s)?m.s.field?m.s.field===s.field:overlap(titles(s).join(' '),titles(m.s))>=.5:true))
  for(const s of accepted)if(sumOf(s)!==undefined)money.push({s,sum:sumOf(s)})
  // The clearest ones first: what is named, then income before other amounts.
  const order=[...candidates].sort((a,b)=>names(text,b)-names(text,a)||(b.field==='income')-(a.field==='income')||a.at-b.at)
  const free=()=>{
   // Eight in the evening does not use up eight in the morning.
   const waiting=candidates.filter(s=>!kept.includes(s)).flatMap(s=>s.items.map(i=>i.time)),items=kept.flatMap(s=>s.items),clocks=items.filter(i=>i.time).flatMap(i=>[i.time,ending(i)]),lengths=items.map(i=>i.duration)
   return {times:v.times.filter(x=>!x.refused&&!clocks.includes(x.time)&&(waiting.includes(x.time)||!clocks.some(c=>sameClock(x,c)))),lengths:v.lengths.filter(n=>!lengths.includes(n))}
  }
  for(const s of order){
   const sum=sumOf(s),word=names(text,s)
   if(sum!==undefined){
    if(!given(text,s)||spent(sum,s)||!word&&!s.field)continue
    money.push({s,sum});kept.push(s);found.push(s);continue
   }
   if(!word){
    if(!plain(s)&&!['Alarm','Medication'].includes(s.op))continue
    const rest=free(),i=s.items[0]
    if(!i||!rest.times.some(x=>sameClock(x,i.time))&&!(s.cmd[4]!=null&&rest.lengths.includes(i.duration)))continue
   }
   kept.push(s);found.push(s)
  }
  return new Set(found)
 }
 const plain=s=>[...planned,'Habit','Shopping','remind','sessions'].includes(s.op)
 const past=history.join('\n')+'\n'+pending.map(i=>i.title).join('\n')

 const unmet=[],doubts=[]
 const fail=(quote,why,bad)=>unmet.push({quote,why,steps:bad.map(s=>s.at)})
 const fits=(by,s)=>(operations[by]?.can||[by]).includes(s.op)
 const own=wishes.filter(w=>spoken(w.quote,request)&&!w.never)
 // Give each action to the wish it matches best, starting with the clearest pair.
 // Otherwise an earlier wish could take the action of a later one.
 const pairs=own.flatMap((w,k)=>steps.filter(s=>fits(w.by,s)).map(s=>({w,s,score:1+2*overlap(w.quote,titles(s))+(effect(w.by,s)?1:0)-(clash(w.quote,s)||target(w.quote,s,w.target)?.5:0)-(wrongEntry(w.quote,s)?.5:0)-Math.abs(k/own.length-steps.indexOf(s)/steps.length)/10}))).sort((a,b)=>b.score-a.score)
 const served=new Map(),taken=new Set()
 // A class with its journey: the length of the journey belongs to another entry
 // of the same wish. An hour may move there only if the wish needs several.
 function clashOf(w,s){
  const why=clash(w.quote,s)
  if(why!=='length'&&!(why==='time'&&w.many&&valuesIn(w.quote,today).times.some(x=>s.items.some(i=>sameClock(x,i.time)))))return why
  const others=steps.filter(o=>o!==s&&!taken.has(o)&&plain(o))
  return others.length?clash(w.quote,{...s,items:[...s.items,...others.flatMap(o=>o.items)]})||(why==='length'&&!valuesIn(w.quote,today).lengths.every(n=>[...s.items,...others.flatMap(o=>o.items)].some(i=>i.duration===n))?why:''):why
 }
 for(const {w,s} of pairs)if(!served.has(w)&&!taken.has(s)){served.set(w,s);taken.add(s)}
 for(const w of own){
  const {quote,by,names:wanted}=w,s=served.get(w)
  // An hour that only the model wrote into the quote proves nothing.
  if(foreign(quote,request,wishes)){fail(quote,'quote',s?[s]:[]);continue}
  if(!s){
   // One action may serve two wishes about the same entry.
   const again=steps.find(s=>fits(by,s)&&!creates.includes(s.op)&&effect(by,s)&&!wrongEntry(quote,s)&&!clash(quote,s)&&fields(wanted,s))
   // Something of another kind that carries the name of this wish is a mistake.
   const instead=steps.filter(s=>!taken.has(s)&&overlap(quote,titles(s))>=.5)
   if(!again)fail(quote,'missing',instead)
   continue
  }
  // An erasure that is wished for but named in other words is pointed out to the
  // person. The same words cannot order a second kind of change on their own.
  if(effectOf(s.op)==='erase'&&!names(quote+'\n'+past,s))doubts.push(reply.change?.forget&&s.op==='forget'?reply.change.forget:titles(s)[0])
  const blind=isData(s)&&own.some(x=>x!==w&&x.by!==by&&sameWords(x.quote,quote))&&!names(quote,s)
  const why=blind?'entry':!effect(by,s)?'kind':wrongEntry(quote,s)?'entry':clashOf(w,s)||(isData(s)?'':target(quote,s,w.target))||(fields(wanted,s)?'':'field')
  if(why)fail(quote,why,[s])
 }
 for(const {quote,by} of wishes.filter(w=>w.never&&spoken(w.quote,request))){
  const bad=steps.filter(s=>fits(by,s)&&(!subjects(s).length||subjects(s).some(i=>mentions(quote,i.title))||!plan.items.some(i=>mentions(quote,i.title))))
  if(bad.length)fail(quote,'never',bad)
 }
 // Every other change of data needs a reason of its own. The rest of the message
 // can give one for an entry or an amount, but never for an erasure.
 const claimed=[...served.values()],bad=()=>new Set(unmet.flatMap(u=>u.steps)),extras=[]
 if(own.length){
  let rest=request
  for(const w of own){
   if(rest.includes(w.quote))rest=rest.replace(w.quote,' ')
   else{const used=w.quote.toLowerCase().split(/\s+/);rest=rest.split(/\s+/).filter(x=>!used.includes(x.toLowerCase())).join(' ')}
  }
  const makes=own.some(w=>w.many&&['create','bulk'].includes(effectOf(w.by))||w.by==='project')
  const open=steps.filter(s=>isData(s)&&!taken.has(s)&&!bad().has(s.at)&&!(s.skipped===undefined&&s.same)),sound=claimed.filter(s=>!bad().has(s.at))
  // An entry that the person did not ask for may not stand in the way of one
  // that was asked for.
  const collides=s=>s.items.some(i=>i.time&&sound.some(c=>c.items.some(o=>o.id!==i.id&&o.date===i.date&&o.time&&minutes(i.time)<minutes(o.time)+o.duration&&minutes(o.time)<minutes(i.time)+i.duration)))
  const derived=supported(request,open.filter(plain),sound)
  for(const s of open){
   const erases=effectOf(s.op)?.startsWith('erase'),kin=(a,b)=>a===b||planned.includes(a)&&planned.includes(b)
   // "Remove A and B" is one wish with two names, so each name has to be there.
   const together=own.some(w=>served.has(w)&&kin(served.get(w).op,s.op)&&!bulk.includes(s.op)&&names(w.quote,s)&&given(w.quote,s)&&!clash(w.quote,s))
   const joined=s.op==='group'&&claimed.some(c=>c.items.some(i=>i.group===s.cmd[1]))&&mentions(request,String(s.cmd[1]))
   const named=names(rest,s)&&given(rest,s)&&(!planned.includes(s.op)||!clash(rest,s))
   // Making a plan leaves room for good ideas. One that neither the words nor the
   // rest of the plan explain is pointed out, so it cannot slip in unnoticed.
   if(makes&&plain(s)&&!derived.has(s)&&!names(request,s)&&(astray(request,s)||!s.items[0]?.time)&&titles(s)[0])doubts.push(titles(s)[0])
   if(together||joined||plain(s)&&!collides(s)&&(makes||derived.has(s))||!erases&&!bulk.includes(s.op)&&named)continue
   // Named in the rest of the message, so the list may be incomplete. Ask again.
   if(erases&&s.op!=='removeDay'&&named)fail(titles(s)[0]||s.op,'extra',[s])
   else extras.push(s.at)
  }
 }
 // Without a list, one action can still be compared with the whole message.
 const data=steps.filter(s=>s.items.length||s.removed.length||s.pennies!==undefined)
 // A wish that the person never wrote is no wish.
 const bare=!own.length,invented=bare&&wishes.length>0
 if(bare&&data.length===1&&steps.filter(isData).length===1&&!request.includes('\n')){
  const why=wrongEntry(request,data[0])?'entry':clash(request,data[0])
  if(why)fail(request.slice(0,160),why,data)
 }else if(bare&&data.length>1){
  // Two entries that carry each other's hour or amount.
  const parts=request.split(/[,;.\n]+(?:\s+|$)|\s+(?:i|oraz|a|and|then|potem)\s+/i).filter(Boolean).map(text=>({text,s:data.filter(s=>s.items.length===1&&overlap(text,titles(s))>=.6)})).filter(x=>x.s.length===1).map(x=>({text:x.text,s:x.s[0]}))
  for(const a of parts)for(const b of parts){
   if(a.s.at>=b.s.at||!clash(a.text,a.s)||!clash(b.text,b.s)||clash(a.text,a.s)!==clash(b.text,b.s))continue
   const x=valuesIn(a.text,today),y=valuesIn(b.text,today),[i]=a.s.items,[j]=b.s.items
   if(x.times.length===1&&y.times.length===1&&sameClock(x.times[0],j.time)&&sameClock(y.times[0],i.time)||x.amounts.some(m=>m.value===j.value&&j.value)&&y.amounts.some(m=>m.value===i.value&&i.value))fail((a.text+', '+b.text).trim(),'exchange',[a.s,b.s])
  }
 }
 // Without a list, several changes are held against the whole message.
 if(bare){
  const all=steps.filter(s=>isData(s)&&!(s.skipped===undefined&&s.same&&!s.items.length))
  if(all.length>1){
   const backed=supported(request,all,[]),some=backed.size>0,bulky=s=>bulk.includes(s.op)&&s.op!=='removeDay'
   // "Done today, and longer from now on" names nothing. One entry or one kind of
   // change is then a single subject. An erasure or a sum of money never is.
   const ids=new Set(all.flatMap(s=>subjects(s).map(i=>i.id))),single=!some&&!all.some(s=>effectOf(s.op)?.startsWith('erase')||sumOf(s)!==undefined)&&(ids.size===1||new Set(all.map(s=>s.op)).size===1)
   for(const s of all)if(!unmet.some(u=>u.steps.includes(s.at))&&!s.skipped&&!backed.has(s)&&!single&&!(bulky(s)&&all.every(x=>x.op===s.op))&&(some||!plain(s))&&!(s.op==='group'&&all.some(x=>x!==s&&x.items.some(i=>i.group===s.cmd[1]))))extras.push(s.at)
  }
  // The model says itself that this was only talk or a question, or left out the
  // wish that it was asked for. Then the message has to show the reason.
  if((stance||strict||invented)&&all.length){
   const backed=supported(request,all,[])
   for(const s of all)if(!s.skipped&&!extras.includes(s.at)&&!unmet.some(u=>u.steps.includes(s.at))){
    if(!backed.has(s))extras.push(s.at)
    // Asking about an entry names it as well, so a name alone orders neither an
    // erasure nor, next to plain talk, any other change of it.
    else if(effectOf(s.op)?.startsWith('erase')||bulk.includes(s.op)||['talk','no'].includes(stance)&&!plain(s))fail(request.slice(0,160),'unlisted',[s])
   }
  }
  // One change alone may refer to what was said before. Money and erasures still
  // need a trace in the conversation, or the model has to name the wish.
  if(all.length===1&&!all[0].skipped&&/^(?:money|erase)/.test(effectOf(all[0].op)||'')&&!unmet.length&&!(all[0].field?given(request+'\n'+past,all[0]):sumOf(all[0])!==undefined?given(request+'\n'+past,all[0])&&names(request+'\n'+past,all[0]):names(request+'\n'+past,all[0])))fail(request.slice(0,160),'unlisted',all)
  if(steps.every(s=>!isData(s)))for(const s of steps)if(target(request,s))fail(request.slice(0,160),'view',[s])
 }
 return {unmet,extras,doubts,given:own.map(w=>({wish:w,at:served.get(w)?.at}))}
}
const reasons={
 extra:'this erasure has no wish in the list',scope:'the action reaches further than one entry',view:'another view, theme or language was named',unsure:'read in two ways',unlisted:'nothing in the message leads to this change, name the wish in "wants"',quote:'the quote changes a number of the request',kind:'the action does not have this effect',missing:'no action, question or explanation',entry:'the action changes another entry',time:'the hour of the entry differs from the request',date:'the day differs from the request',
 length:'the length differs from the request',amount:'the amount differs from the request',currency:'only pounds are supported, ask for the amount in GBP',target:'another amount of the budget was changed',group:'the group differs from the request',
 field:'a named detail is not set',never:'the user does not want this',exchange:'two entries have each other\'s values'
}
export const explain=unmet=>unmet.map(u=>'"'+u.quote+'" ('+reasons[u.why]+')').join('; ')
