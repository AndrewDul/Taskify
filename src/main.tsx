import React,{useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Activity,AlarmClock,ArrowDownRight,ArrowRight,ArrowUpRight,Bell,BookOpen,CalendarDays,CalendarPlus,Check,CheckCircle2,ChevronDown,ChevronUp,ChevronLeft,ChevronRight,Circle,Clock3,Download,Flag,Folder,GraduationCap,House,Inbox,ListChecks,LockKeyhole,LogOut,Menu,MessagesSquare,Minus,Monitor,MoreHorizontal,PanelLeftClose,PanelLeftOpen,Pause,Pill,Play,Plus,RotateCcw,Search,Settings,ShoppingBag,ShoppingCart,SlidersHorizontal,Sun,Target,Timer,Trash2,UserRound,Wallet,Watch,X,type LucideIcon} from 'lucide-react'
import {blank,calendarItems,correctDate,listDate,dateKey,done,empty,finishAt,formatDay,gbp,Item,Kind,minutes,monday,nextAlerts,occurs,onDay,Plan,planSchema,rank,sample,scheduled,shift} from '../shared/planner'
import type {Action} from '../shared/control'
import {GoalProgress} from './goals'
import {billDraft,editBill,type BillScope} from '../shared/finance'
import {budgetAt,setBudget,carried,removeItem} from '../shared/planner'
import {formatDuration} from './duration'
import {conflictCount,horizon,planIssue,sameSchedule} from '../shared/schedule'
import {merge} from '../shared/tasky'
import {PlannerRows} from './planner-rows'
import {clean,profileName,observeChanges} from '../shared/memory'
import {MemoryPanel,ProjectList} from './memory'
import {foregroundAlerts} from '../shared/reminders'
import {promptLine} from '../shared/guidance'
import {reviewable} from '../shared/coach'
import {dueCheck} from '../shared/wellbeing'
import {Insights} from './insights'
import {WorkspaceEditor} from './workspace'
import {areaOf,areaKind,defaultAreas,layoutOf,colours} from '../shared/workspace'
import {Finance} from './finance'
import {Assistant,Ribbon} from './assistant'
import {Startup,Conflict,type Workspace} from './startup'
import {readGuest,saveGuest,PlanConflict} from './guest'
import {Amount,Dialog,Editor} from './editor'
import {askText,confirmAction} from './questions'
import {api,cloudEnabled,pushEnabled,calendar,disablePush,download,enablePush,install,native,refresh,sendDevice,standalone,prepareBrowserAI} from './device'
import './styles.css'
import './glass.css'
import './workspace.css'
import './mascot.css'
import './personal.css'
const nav:[string,LucideIcon][]=[['Today',House],['Calendar',CalendarDays],['Tasks',ListChecks],['Study',GraduationCap],['Finance',Wallet],['Shopping',ShoppingBag],['Goals',Target],['Routines',Activity],['Insights',Timer]]
const symbols:Record<Kind,LucideIcon>={Task:ListChecks,Event:CalendarDays,Study:BookOpen,Medication:Pill,Alarm:AlarmClock,Shopping:ShoppingCart,Expense:Wallet,Goal:Target,Habit:Activity}

const greeting=()=>new Date().getHours()<12?'Good morning':new Date().getHours()<18?'Good afternoon':'Good evening'
const when=()=>new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})
const homeDay=(d:string)=>formatDay(d,{weekday:'long',day:'numeric',month:'long'})
export function App(){return <Startup planner={Planner}/>}
function Planner({user,guest,initial}:Workspace){
 const [p,load]=useState(initial),guestSnapshot=useRef(guest)
 const [conflict,setConflict]=useState<Plan>()
 const [cheer,celebrate]=useState(0)
 useEffect(()=>{
  if(!cheer)return
  const timer=window.setTimeout(()=>celebrate(0),1900)
  return ()=>clearTimeout(timer)
 },[cheer])
 const [demo,demoMode]=useState(guest?.demo??false),[tab,show]=useState('Today'),[group,filter]=useState(''),[side,expand]=useState(localStorage.mobileSidebar==='open')
 const [today,setToday]=useState(dateKey()),[day,choose]=useState(dateKey()),[view,mode]=useState('Week'),[now,tick]=useState(when())
 const [popup,open]=useState(''),[edit,setEdit]=useState<Item>(),[dayOpen,setDayOpen]=useState(false),[search,query]=useState(''),[alert,notify]=useState('')
 const [emailOn,setEmailOn]=useState(!!user.mailEnabled)
 const [settings,rerender]=useState(0),[saving,busy]=useState(false),[list,scope]=useState('Open'),[accountMode,signup]=useState(false),[accessError,fail]=useState(''),[users,admin]=useState<any[]>([])
 const [focus,focusFor]=useState(0),[remain,left]=useState(1500),[custom,rename]=useState(localStorage.person||'')
 const [focusLength,setLength]=useState(25),[focusItem,setFocusItem]=useState<string>()
 function startFocus(n:number,item?:Item){
  if(!focus&&remain===focusLength*60){
   setLength(n);left(n*60);setFocusItem(item?.id);focusFor(Date.now()+n*60000)
  }
  open('Focus')
 }
 const menu=useRef<HTMLElement>(null),menuTrigger=useRef<HTMLButtonElement>(null)
 useEffect(()=>{
  const nav=menu.current
  if(!nav)return
  function resizing(e:TransitionEvent){
   if(e.target===nav&&e.propertyName==='width')nav?.classList.toggle('resizing',e.type==='transitionrun')
  }
  const events=['transitionrun','transitioncancel','transitionend'] as const
  for(const event of events)nav.addEventListener(event,resizing)
  return ()=>{
   for(const event of events)nav.removeEventListener(event,resizing)
   nav.classList.remove('resizing')
  }
 },[])
 useEffect(()=>{
  localStorage.mobileSidebar=side?'open':'closed'
  if(side&&window.matchMedia?.('(max-width: 940px)').matches){
   menu.current?.querySelector<HTMLButtonElement>('[aria-label="Close menu"]')?.focus({preventScroll:true})
  }
 },[side])
 function closeMenu(){
  expand(false)
  menuTrigger.current?.focus({preventScroll:true})
 }
 const revision=useRef(user.rev??0),writing=useRef(false),to=useRef(0),current=useRef(p)
 const signed=!!user.email,name=profileName(p.memory)||(signed?user.email!.split('@')[0].split(/[._-]/)[0]:custom|| (demo?'Andrew':'there'))
 const first=name.charAt(0).toUpperCase()+name.slice(1)
 const matches=React.useMemo(()=>{
  if(popup!=='Search')return []
  const term=clean(search.trim())
  return term?p.items.filter(i=>clean(i.title+' '+i.group+' '+i.notes).includes(term)):p.items
 },[p.items,search,popup])
 const items=p.items,allToday=onDay(p,today),timeline=allToday.filter(i=>i.time),todayTasks=allToday.filter(i=>!i.time).sort((a,b)=>Number(done(a,today))-Number(done(b,today))||rank(a)-rank(b))
 const overnight=carried(p,today)
 const [financeMonth,selectMonth]=useState('')
 const incomplete=allToday.filter(i=>!done(i,today)).length
 const tasks=items.filter(i=>scheduled(i)&&(!group||i.group===group)).sort((a,b)=>a.date.localeCompare(b.date)||rank(a)-rank(b))
 const layout=React.useMemo(()=>layoutOf(p),[p])
 const areas=(layout.areas||defaultAreas()).filter(a=>!nav.some(([key])=>key===a.key)||layout.sections.some(k=>k===a.key))
 const area=areas.find(a=>a.key===tab)
 const childrenOf=(key:string)=>layout.spaces.filter(s=>s.visible&&areaOf(s)===key)
 const [more,showMore]=useState(localStorage.areas!=='short')
 const groupColour=(g:string)=>colours[layout.spaces.find(s=>s.name===g)?.colour??0]
 const [compact,collapseNav]=useState(localStorage.compactNav==='yes')
 const [pearl,theme]=useState(localStorage.appearance==='pearl')
 const [undo,setUndo]=useState<{prev:Plan,after:Plan}>()
 useEffect(()=>{
  document.documentElement.classList.toggle('pearl',pearl)
  document.documentElement.classList.toggle('miniNav',compact)
  localStorage.appearance=pearl?'pearl':'dark'
  localStorage.compactNav=compact?'yes':'no'
 },[pearl,compact])
 function control({mode,target}:Action){
  if(mode==='mail')void act(()=>emailAlerts(target==='enable'))
  if(mode==='theme')theme(target==='pearl')
  if(mode==='page')go(target)
  if(mode==='group')go('Tasks',target)
  if(mode==='panel'){
   if(target==='Monthly budget')budget()
   else open(target)
  }
  if(mode==='form'){
   if(target==='Bill')setEdit({...blank('Expense',today,'Home'),bill:true,repeat:'Monthly',remind:true,time:'09:00'})
   else create(target as Kind)
  }
  if(mode==='menu'){
   if(window.matchMedia('(max-width: 940px)').matches)expand(target==='open')
   else collapseNav(target==='close')
  }
 }
 function customise(){open('Customise workspace')}
 async function undoChange(){
  if(!undo||current.current!==undo.after||writing.current)return
  if(await change(undo.prev,undo.after,true)){setUndo(undefined);go('Tasky');flash('Last change undone.')}
 }
 function flash(msg:string){clearTimeout(to.current);notify(msg);to.current=window.setTimeout(()=>notify(''),5500)}
 const [billing,billScope]=useState<{original:Item,when:string,scope?:BillScope}>()
 function selectBill(i:Item,date?:string){
  if(i.bill&&i.repeat!=='Once'&&date){billScope({original:i,when:date});open('Edit bill schedule')}
  else setEdit(i)
 }
 function close(){billScope(undefined);open('');setEdit(undefined);fail('');query('')}
 const notice=React.useMemo(()=>promptLine(p,new Date(),false),[p,today,now])
 const [advice,askAdvice]=useState(0)
 const [feedback,requestFeedback]=useState<Item>()
 const [answered,setAnswered]=useState('')
 const invite=dueCheck(p,today)&&answered!==today
 const [checkRequest,requestCheck]=useState(0)
 function check(){go('Tasky');requestCheck(n=>n+1)}
 function go(section:string,g=''){
  close();filter(g);scope('Open')
  setDayOpen(section==='Today')
  show(section==='Tasky'?'Today':section)
  window.scrollTo(0,0)
 }
 // Only replace an idle view. Drafts retain their original revision for conflict checks.
 const paused=useRef(false)
 paused.current=!!(popup||edit||conflict||focus||saving||billing)
 useEffect(()=>{
  let live=true
  const idle=()=>live&&!paused.current&&!writing.current&&!document.hidden&&
   !document.querySelector('.shade,dialog[open],[data-tasky-pending="true"]')
  const check=async()=>{
   if(!idle())return
   const base=current.current
   try{
    let next:Plan
    if(signed){
     const result=await api('snapshot',{rev:revision.current})
     if(!idle()||base!==current.current||!Number.isSafeInteger(result.rev)||result.rev<=revision.current)return
     next=planSchema.parse(result.plan)
     revision.current=result.rev
    }else{
     if(localStorage.getItem('guest')===guestSnapshot.current?.raw)return
     const latest=readGuest(localStorage)
     if(!latest.raw)return
     guestSnapshot.current=latest
     demoMode(latest.demo)
     next=latest.plan
    }
    setUndo(undefined)
    current.current=next
    load(next)
   }catch{if(idle())flash('Could not refresh your plan. Your current view is unchanged.')}
  }
  const update=(event:StorageEvent)=>{
   if(event.key===(signed?'taskify-refresh':'guest'))void check()
  }
  window.addEventListener('storage',update)
  document.addEventListener('visibilitychange',check)
  window.addEventListener('pageshow',check)
  return ()=>{live=false;window.removeEventListener('storage',update);document.removeEventListener('visibilitychange',check);window.removeEventListener('pageshow',check)}
 },[signed])
 useEffect(()=>{
  if(native)void refresh(current.current,false)
  if(signed){refresh(initial,true).catch(()=>{});api('activity',{}).catch(()=>{})}
  const handle=(e:KeyboardEvent)=>{
   if(document.querySelector('dialog.question[open]'))return
   if(e.key==='Escape'){
    const dialogs=document.querySelectorAll<HTMLButtonElement>('.shade .popupTitle button[aria-label="Close"]')
    if(dialogs.length){e.preventDefault();dialogs[dialogs.length-1].click();return}
    if(window.matchMedia('(max-width: 940px)').matches&&menu.current?.classList.contains('visible')){closeMenu();return}
    setDayOpen(false)
   }
   if(e.key.toLowerCase()==='k'&&(e.ctrlKey||e.metaKey)){e.preventDefault();if(!document.querySelector('.shade'))open('Search')}
  }
  const msg=(e:Event)=>flash((e as CustomEvent).detail)
  window.addEventListener('keydown',handle);window.addEventListener('taskify',msg)
  const dueSince=foregroundAlerts()
  let disposed=false
  const checkAlerts=()=>{
   setToday(dateKey());tick(when())
   const upcoming=dueSince(current.current)
   if(upcoming.length)flash(upcoming.map(a=>a.title).join(' · '))
   for(const a of upcoming){
    if(!standalone&&!pushEnabled()&&localStorage.foreground&&'Notification' in window&&Notification.permission==='granted')navigator.serviceWorker.ready.then(r=>{if(!disposed)return r.showNotification('Taskify',{body:a.title,icon:'/icon192.png',tag:a.id})}).catch(()=>{})
   }
  }
  const syncOnResume=()=>{
   if(document.hidden)return
   checkAlerts()
   if(native)void refresh(current.current,false).catch(()=>flash('Device reminders need a refresh.'))
  }
  document.addEventListener('visibilitychange',syncOnResume)
  const timer=setInterval(checkAlerts,12000)
  return ()=>{disposed=true;clearInterval(timer);document.removeEventListener('visibilitychange',syncOnResume);window.removeEventListener('keydown',handle);window.removeEventListener('taskify',msg)}
 },[])
 useEffect(()=>{
  if(!focus)return
  const t=setInterval(()=>{
   const sec=Math.max(0,Math.ceil((focus-Date.now())/1000));left(sec)
   if(sec===0){
    focusFor(0);left(focusLength*60)
    const base=current.current,key=dateKey()
    void change({...base,focus:{...base.focus,[key]:(base.focus[key]||0)+focusLength}},base).then(ok=>{if(ok)flash('Focus complete · '+focusLength+' minutes logged.')})
   }
  },500)
  return ()=>clearInterval(t)
 },[focus,focusLength])
 async function change(next:Plan,base=p,undoing=false,startEmpty=false){
  if(base!==current.current){flash('Your plan changed. Please review it and try again.');return false}
  if(writing.current){flash('Finishing the previous change. Try again.');return false}
  writing.current=true;busy(true)
  try{
   if(!undoing)next=observeChanges(current.current,next)
   const valid=planSchema.safeParse(next)
   if(!valid.success)throw Error('Check the dates, times and amounts in this change.')
   next=valid.data
   const problem=planIssue(base,next)
   if(problem)throw Error(problem)
   if(signed){const out=await api('state',{plan:next,rev:revision.current});revision.current=out.rev}
   else {
    const snapshot=guestSnapshot.current!
    guestSnapshot.current=await saveGuest(localStorage,{...snapshot,demo:!startEmpty&&snapshot.demo},next)
   }
   const reversible=!undoing&&base.health===next.health&&base.learnPatterns===next.learnPatterns&&
    JSON.stringify([base.checkins,base.outreach,base.past,base.memory,base.memoryDates,base.openTopics])===JSON.stringify([next.checkins,next.outreach,next.past,next.memory,next.memoryDates,next.openTopics])
   setUndo(reversible?{prev:base,after:next}:undefined)
   current.current=next;load(next)
   if(signed){
    // A storage signal carries no account or plan data.
    try{localStorage.setItem('taskify-refresh',crypto.randomUUID())}catch{/* also checked on resume */}
   }
   void refresh(next,signed).catch(()=>flash('Saved. Push sync is pending. Check Settings.'))
   return true
  }catch(e){
   if(e instanceof PlanConflict)setConflict(next)
   else flash((e as Error).message)
   return false
  }finally{writing.current=false;busy(false)}
 }
 function create(kind:Kind='Task',d=tab==='Calendar'?day:today){
  close()
  if(tab==='Finance'&&kind==='Expense'&&financeMonth&&financeMonth.slice(0,7)!==today.slice(0,7))d=financeMonth.slice(0,8)+'01'
  const i=blank(kind,d,group||(area&&!nav.some(([key])=>key===area.key)?childrenOf(tab)[0]?.name:'')||(kind==='Study'?'University':kind==='Shopping'?'Home':'Personal'))
  if(kind==='Alarm'||kind==='Medication'){i.remind=true;i.time='07:00';i.duration=1}
  if(kind==='Event')i.time='10:00'
  setEdit(i)
 }
 async function save(i:Item){
  if(billing?.scope){
   const {original,when,scope}=billing
   if(done(original,when)&&!await confirmAction('Keep the payment on '+i.date+' for '+gbp(i.value)+'?','Update paid bill'))return false
   try{return await change(editBill(p,original,when,scope,i))}catch(e){flash((e as Error).message);return false}
  }
  const old=p.items.find(x=>x.id===i.id)
  i=correctDate(old,i)
  const next=merge(p,{items:[i]})
  const issue=planIssue(p,next)
  if(issue){flash(issue);return false}
  if(old?.bill&&old.repeat==='Once'&&done(old,old.date)&&(old.date!==i.date||old.value!==i.value)&&
     !await confirmAction('Update this paid bill to '+gbp(i.value)+' on '+i.date+' and keep it marked as paid?','Update paid bill'))return false
  if(!old||!sameSchedule(old,i)||old.duration!==i.duration){
   const count=conflictCount(p,[i])
   if(count&&!await confirmAction('Overlapping appointments: '+count+'. Repeating schedules are checked for '+horizon+' days. Save anyway?','Save anyway'))return false
  }
  const ok=await change(next)
  if(ok)flash(i.remind?'Saved. Check reminder permissions in Settings.':'Saved in Taskify')
  return ok
 }
 async function remove(i:Item){
  if(billing?.scope){
   const {original,when,scope}=billing
   if(!await confirmAction(scope==='once'?'Remove this bill and its payment on '+when+'?':'End the schedule before '+when+'?','Remove'))return
   try{if(await change(editBill(p,original,when,scope)))close()}catch(e){flash((e as Error).message)}
   return
  }
  if(await confirmAction('Delete “'+i.title+'”'+(i.repeat!=='Once'?' and its entire series':'')+'?'+(i.deposits?.length?' This removes its transfer history and changes past monthly balances.':''),'Delete')&&await change(removeItem(p,i.id))){flash('Deleted');close()}
 }
 async function toggle(i:Item,d:string){
  const k=i.repeat==='Once'?i.date:d
  if(i.repeat!=='Once'&&!occurs(i,d)){flash('Choose a scheduled day in Calendar.');return}
  const exists=i.checks.includes(k)
  if(i.kind==='Medication'&&!exists&&!await confirmAction('Mark this reminder as taken? This records your confirmation only.','Mark as taken'))return
  const next=merge(p,{items:[{...i,checks:exists?i.checks.filter(x=>x!==k):[...i.checks,k]}]})
  if(i.kind==='Shopping'&&!exists&&i.value&&!items.some(n=>n.purchase===i.id)&&await confirmAction('Add '+gbp(i.value)+' to your expenses?','Add expense'))next.items.push({...blank('Expense',today,i.group),title:i.title,value:i.value,purchase:i.id})
  const ok=await change(next)
  if(ok&&!exists&&i.kind!=='Medication'&&!i.bill)celebrate(t=>t+1)
  return ok
 }
 async function addGroup(parent=''){
  const g=(await askText('Name your group','','Create group'))?.trim()
  if(!g)return
  if(g.length>42||p.groups.some(n=>n.toLowerCase()===g.toLowerCase()))return flash('Use a unique name up to 42 characters.')
  const space={name:g,kind:areaKind(parent),colour:layout.spaces.length%6,visible:true,area:parent}
  change({...p,groups:[...p.groups,g],layout:{...layout,spaces:[...layout.spaces,space]}}).then(ok=>{if(ok)go('Tasks',g)})
 }
 async function manageGroup(del=false){
  const g=del?'Personal':(await askText('New group name',group,'Rename'))?.trim()
  if(!g||g===group)return
  if(!del&&(g.length>42||p.groups.some(n=>n!==group&&n.toLowerCase()===g.toLowerCase())))return flash('Use a unique name up to 42 characters.')
  if(del&&!await confirmAction('Move these items to Personal and remove this group?','Remove group'))return
  const spaces=layout.spaces.filter(s=>!del||s.name!==group).map(s=>s.name===group?{...s,name:g,area:areaOf(s)}:s)
  if(await change({...p,layout:{...layout,spaces},items:items.map(i=>i.group===group?{...i,group:g}:i),groups:del?p.groups.filter(n=>n!==group):p.groups.map(n=>n===group?g:n)})){calScope('');go('Tasks',g)}
 }
 function row(i:Item,d=listDate(i,today),scheduledRow=false,continuation=false){
  const Icon=symbols[i.kind],checked=done(i,d),canCheck=!!d&&(!!i.objective||!['Goal','Expense'].includes(i.kind))
  const money=!i.objective&&['Expense','Goal','Shopping'].includes(i.kind)
  const timed=scheduledRow&&i.time
  const active=timed&&!checked&&(continuation?shift(d,1)===today&&now<finishAt(d,i.time,i.duration).time:d===today&&now>=i.time&&minutes(now)<minutes(i.time)+i.duration)
  return <div key={i.id+d} className={'row '+(checked?'checked ':'')+(active?'current ':'')+(timed?'timed':'')} draggable={i.repeat==='Once'} onDragStart={e=>e.dataTransfer.setData('text/plain',i.id)}>
   {timed&&<div className="time">{continuation?'00:00':i.time}<small>{finishAt(d,i.time,i.duration).time}</small></div>}
   {timed&&<button className="tile" onClick={()=>setEdit(i)} aria-label={'Edit '+i.title}><Icon/></button>}
   {canCheck&&!timed&&<button aria-label={(checked?'Reopen ':'Complete ')+i.title} className="check" onClick={()=>toggle(i,d)}>{checked?<CheckCircle2/>:<Circle/>}</button>}
   {!canCheck&&<span className="tile"><Icon/></span>}
   <button className="rowBody" onClick={()=>{close();setEdit(i)}}><strong>{i.title}</strong><span className="meta"><i style={{background:groupColour(i.group)}}/>{i.group}{continuation&&' · From '+formatDay(d)+' '+i.time}{!timed&&!money&&!i.objective&&tab!=='Today'&&<> · {d?formatDay(d):'Ended'} {i.time}</>}{(timed||i.kind==='Study')&&<> · {formatDuration(i.duration)}</>}{i.kind==='Expense'&&<> · {formatDay(i.date)}</>}{i.kind==='Goal'&&<> · {formatDay(i.date,{day:'numeric',month:'short',year:'numeric'})}</>}{i.repeat!=='Once'&&<> · {i.repeat}</>}{i.remind&&<Bell/>}</span>
   {i.kind==='Goal'&&!i.objective&&<span className="track"><i style={{width:Math.min(100,i.saved/Math.max(i.value,1)*100)+'%'}}/></span>}</button>
   {!timed&&reviewable(i)&&<button className="link" aria-label={'Feedback for '+i.title} onClick={()=>{go('Tasky');requestFeedback({...i})}}>Feedback</button>}
   {active&&<small className="smallTag">Now</small>}{money?(i.value>0&&<b className="price">{i.kind==='Goal'?gbp(i.saved)+' / ':''}{gbp(i.value)}</b>):timed?<button aria-label={(checked?'Reopen ':'Complete ')+i.title} className="check" onClick={()=>toggle(i,d)}>{checked?<CheckCircle2/>:<Circle/>}</button>:<button aria-label={i.priority+' priority'} className={'priority '+i.priority} onClick={()=>setEdit(i)}><Flag/>{i.priority}</button>}
  </div>
 }
 function header(label:string,num?:number,action?:()=>void,actionText='View all'){
  return <div className="head"><h2>{label}</h2>{num!==undefined&&<span className="count">{num}</span>}<div className="grow"/>{action&&<button className="link" onClick={action}>{actionText}<ArrowRight/></button>}</div>
 }
 function noItems(kind:Kind='Task',text='Nothing planned yet'){
  return <button className="empty" onClick={()=>create(kind)}><Plus/> {text} · Add {kind.toLowerCase()}</button>
 }
 const addType:Kind=group?layout.spaces.find(s=>s.name===group)?.kind||'Task':tab==='Study'?'Study':tab==='Finance'?'Expense':tab==='Shopping'?'Shopping':tab==='Goals'?'Goal':tab==='Routines'?'Habit':tab==='Calendar'?'Event':'Task'
 const due=nextAlerts(p)
 const [amounts,setAmounts]=useState({income:0,costs:0,reserve:0,estimate:0})
 function budget(){setAmounts(budgetAt(p,financeMonth||today));open('Monthly budget')}
 const total=allToday.length,percent=total?Math.round((total-incomplete)/total*100):0
 function ring(){return <span className="ring" style={{background:'conic-gradient(#f4f4f6 '+percent+'%,#393b41 0)'}}><b>{percent}%</b></span>}
 const [calFilter,calScope]=useState('')
 function moveDay(step:number){
  if(view==='Month'){const dt=new Date(day+'T12:00');dt.setDate(1);dt.setMonth(dt.getMonth()+step);choose(dateKey(dt))}
  else choose(shift(day,step*(view==='Day'?1:7)))
 }
 function calendarBoard(){
  const firstDay=view==='Month'?monday(day.slice(0,8)+'01'):monday(day)
  const cells=Array.from({length:view==='Month'?42:7},(_,i)=>shift(firstDay,i))
  const dayItems=onDay(p,day).filter(i=>!calFilter||i.group===calFilter)
  const overnight=carried(p,day).filter(i=>!calFilter||i.group===calFilter)
  return <section className="panel full"><div className="line wrap"><div className="segment">{['Day','Week','Month'].map(t=><button key={t} className={view===t?'chosen':''} onClick={()=>mode(t)}>{t}</button>)}</div><span className="grow"/><button className="soft" onClick={()=>choose(today)}>Today</button><button className="icon" aria-label="Previous" onClick={()=>moveDay(-1)}><ChevronLeft/></button><strong>{formatDay(day,{month:'long',year:'numeric'})}</strong><button className="icon" aria-label="Next" onClick={()=>moveDay(1)}><ChevronRight/></button></div>
  {view!=='Day'&&<div className={'gridDates '+view}>{cells.map((k,j)=>{
   const list=[...carried(p,k),...onDay(p,k)].filter(i=>!calFilter||i.group===calFilter)
   return <button key={k} className={(day===k?'selected ':'')+(today===k?'today ':'')+(view==='Month'&&k.slice(5,7)!==day.slice(5,7)?'outside':'')} onClick={()=>choose(k)} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const found=items.find(i=>i.id===e.dataTransfer.getData('text/plain'));if(found?.repeat==='Once'){void save({...found,date:k}).then(ok=>{if(ok)choose(k)})}}}>{j<7&&<small>{formatDay(k,{weekday:'short'})}</small>}<b>{Number(k.slice(-2))}</b><span>{list.slice(0,4).map((i,index)=><i key={i.id+index} style={{background:groupColour(i.group)}}/>)}</span></button>
  })}</div>}
  <div className="head"><h2>{homeDay(day)}</h2><span className="grow"/><select aria-label="Filter calendar" className="mini" value={calFilter} onChange={e=>calScope(e.target.value)}><option value="">All groups</option>{p.groups.map(g=><option key={g}>{g}</option>)}</select></div>
  {overnight.map(i=>row(i,shift(day,-1),true,true))}
  {dayItems.length?dayItems.map(i=>row(i,day,true)):!overnight.length&&noItems('Event')}
  </section>
 }
 function content(){
  if(tab==='Today')return <div className="columns"><section className="panel">{header('Schedule',timeline.length+overnight.length,()=>{choose(today);go('Calendar')},'Calendar')}{overnight.map(i=>row(i,shift(today,-1),true,true))}{timeline.length?timeline.map(i=>row(i,today,true)):!overnight.length&&noItems('Event','Your schedule is clear')}</section>
  <div className="stack"><section className="panel">{header('Priority tasks',todayTasks.filter(i=>!done(i,today)).length,()=>go('Tasks'))}{todayTasks.length?todayTasks.slice(0,5).map(i=>row(i)):noItems()}</section><button className="panel progress" onClick={()=>go('Tasks')}>{ring()}<div><h2>Daily progress</h2><small>{total-incomplete} of {total} activities complete</small></div><ChevronRight/></button></div></div>
  if(area&&!nav.some(([key])=>key===tab)){
   const names=childrenOf(tab).map(s=>s.name)
   const entries=items.filter(i=>names.includes(i.group)).sort((a,b)=>a.date.localeCompare(b.date))
   return <section className="panel full">{header('Tasks & goals',entries.length)}
    {entries.length?entries.map(i=>row(i)):<p className="hint">Add a group for your first task or goal.</p>}
   </section>
  }
  if(tab==='Insights')return <Insights p={p} today={today} change={change} check={check}/>
  if(tab==='Calendar')return calendarBoard()
  if(tab==='Finance')return <Finance p={p} today={today} month={financeMonth||today} select={selectMonth} budget={budget} edit={selectBill} toggle={toggle} row={i=>row(i)}
   create={bill=>{
    const d=financeMonth&&financeMonth.slice(0,7)!==today.slice(0,7)?financeMonth.slice(0,8)+'01':today
    setEdit({...blank('Expense',d),...(bill?{bill:true as const,repeat:'Monthly' as const,remind:true,time:'09:00'}:{})})
   }}/>
  let rows=tasks
  if(tab==='Tasks'){
   rows=(group?items.filter(i=>i.group===group):tasks).filter(i=>list==='All'||!!listDate(i,today)&&(list==='Done')===done(i,listDate(i,today))).sort((a,b)=>rank(a)-rank(b))
   return <section className="panel full"><div className="line wrap"><div className="segment">{['Open','Done','All'].map(k=><button key={k} className={k===list?'chosen':''} onClick={()=>scope(k)}>{k}</button>)}</div><div className="grow"/>{group&&group!=='Personal'&&<><button className="soft" onClick={()=>manageGroup()}>Rename</button><button className="icon" aria-label="Remove group" onClick={()=>manageGroup(true)}><Trash2/></button></>}<button className="soft" onClick={()=>addGroup()}><Plus/>Group</button></div>{rows.length?<PlannerRows key={JSON.stringify([list,group])} items={rows} row={row}/>:noItems(addType)}</section>
  }
  const selections:Record<string,string[]>={Study:['Study'],Finance:['Expense'],Goals:['Goal'],Shopping:['Shopping'],Routines:['Habit','Alarm','Medication']}
  rows=items.filter(i=>selections[tab].includes(i.kind)).sort((a,b)=>b.date.localeCompare(a.date))
  const sum=rows.filter(i=>!done(i,today)).reduce((acc,i)=>acc+i.value,0)
  return <div className="stack">
  {tab==='Goals'&&!!p.projects?.length&&<section className="panel full"><div className="head"><h2>Goals & trips</h2>
   <button className="soft" onClick={()=>open('Tasky memory')}>Manage</button></div>
   <ProjectList p={p} openGroup={g=>go('Tasks',g)}/>
  </section>}
  {tab==='Study'&&<section className="panel clockface"><Ribbon/><div><small>Focus session · {p.focus[today]||0} min logged today</small><h1>{Math.floor(remain/60)}:{String(remain%60).padStart(2,'0')}</h1></div><button className="white" onClick={()=>focusFor(focus?0:Date.now()+remain*1000)}>{focus?<Pause/>:<Play/>}{focus?'Pause':'Focus'}</button><button className="icon" aria-label="Reset timer" onClick={()=>{left(focusLength*60);focusFor(0);setFocusItem(undefined)}}><RotateCcw/></button></section>}

  {tab==='Shopping'&&<section className="panel full"><small>Estimated amount left to buy</small><h1>{gbp(sum)}</h1></section>}
  {tab==='Routines'&&<div className="line wrap">{(['Alarm','Medication','Habit'] as Kind[]).map(k=><button key={k} className="soft" onClick={()=>create(k)}><Plus/>{k}</button>)}<button className="link" onClick={()=>open('Settings')}>Permissions <ArrowRight/></button></div>}
  <section className="panel full">{header(({Finance:'All expenses',Study:'Study sessions',Shopping:'Shopping list',Goals:rows.some(i=>i.objective)?'Goals':'Savings goals',Routines:'Habits & alerts'} as Record<string,string>)[tab],rows.length)}{rows.length?rows.map(i=><React.Fragment key={i.id}>{row(i)}{i.kind==='Goal'&&<GoalProgress p={p} goal={i} save={save} open={setEdit} notify={flash}/>}</React.Fragment>):noItems(addType)}</section></div>
 }
 async function auth(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget))
  try{await api(accountMode?'register':'login',data);sessionChanged()}catch(e){fail((e as Error).message)}
 }
 function sessionChanged(){
  try{localStorage.setItem('taskify-session',String(Date.now()))}finally{location.reload()}
 }
 async function signout(remove=false){
  if(remove&&await askText('Delete all account data permanently? Type your email to confirm.','','Delete account')!==user.email)return
  await api(remove?'delete':'logout',remove?{confirm:user.email}:{})
  localStorage.removeItem('pushOn');localStorage.removeItem('useAI');sessionChanged()
 }
 const switchLine=(text:string,checked:boolean,action:()=>void)=><label className="switch">{text}<input type="checkbox" checked={checked} onChange={action}/></label>
 async function act(fn:()=>Promise<any>){try{const result=await fn();if(typeof result==='string')flash(result);rerender(v=>v+1)}catch(e){flash((e as Error).message)}}
 async function emailAlerts(enable:boolean){
  if(!signed||!user.mailConfigured&&!emailOn){open('Settings');return 'Sign in and configure SMTP on the local server.'}
  if(emailOn===enable)return enable?'Email reminders already enabled.':'Email reminders already disabled.'
  if(!enable){
   if(await confirmAction('Stop reminder emails for this account?','Stop emails')){
    await api('email',{action:'disable'});setEmailOn(false);return 'Email reminders disabled.'
   }
   return
  }
  if(!await confirmAction('Send a code to your account email? After verification, Taskify will send generic reminders even when signed out. The server must stay on.','Send code'))return
  await api('email',{action:'request',consent:true})
  const code=await askText('Enter the six-digit code from your email within ten minutes.','','Enable emails')
  if(!code)return
  await api('email',{action:'verify',code:code.trim()});setEmailOn(true)
  return 'Email reminders enabled.'
 }
 function settingsPanel(){
  return <div className="stack">
   <div className="line"><span className="avatar">{first[0]}</span><div className="grow"><b>{user.email||'On this device'}</b><small>{signed?'Private account · local server':demo?'Explore with sample data':'Browser storage only'}</small></div>
    {!standalone&&<button className="soft" onClick={()=>signed?act(()=>signout()):open('Account')}>{signed?'Sign out':'Sign in'}</button>}
   </div>
   {!signed&&<div className="line wrap"><button className="soft" onClick={async()=>{const val=(await askText('First name',custom))?.trim().slice(0,30);if(val){localStorage.person=val;rename(val)}}}>Change name</button>{demo&&<button className="soft" onClick={newPlanner}>Start empty</button>}</div>}
   {user.admin&&<button className="soft" onClick={()=>act(async()=>{admin(await api('admin'));open('Usage')})}>Owner dashboard</button>}
   <div className="line wrap"><button className="soft" onClick={customise}><SlidersHorizontal/>Customise workspace</button><button className="soft" onClick={()=>theme(!pearl)}>{pearl?'Dark theme':'Pearl theme'}</button></div>
   <hr/><b>Device & reminders</b>
   {standalone&&!native?<small>Open Launch-Taskify.cmd for device notifications, installation and account access.</small>:<div className="line wrap"><button className="soft" onClick={()=>act(()=>enablePush(signed?user.pub||'':'',true,p))}><Bell/> Enable alerts</button><button className="soft" onClick={()=>act(async()=>{await disablePush(signed);return 'Alerts disabled here.'})}>Disable</button>
   {native?<button className="soft" onClick={()=>sendDevice('alarms')}>Alarm permission</button>:<button className="soft" onClick={()=>act(async()=>{if(!await install())open('Install Taskify')})}><Download/> Install Taskify</button>}</div>}
   <div className="hint">{native?'Enable alerts and allow alarms to ring. Open Taskify regularly to refresh the next 60 alerts within 90 days. Check your system Clock for important alarms.':pushEnabled()?'Push subscription saved on this browser.':localStorage.foreground?'Foreground notifications only.':'In-app reminders only. Sign in for background push. On iPhone install Taskify first.'}</div>
   {native&&<><b>Phone calendar</b><div className="hint">One-way updates for timed tasks, events, study and habits. Edits and deletions in Taskify update those calendar copies. Your calendar provider may sync these titles to its cloud. Alarms and private reminders are excluded.</div><div className="line wrap">
    <button className="soft" onClick={async()=>{if(demo)return flash('Start an empty planner first to avoid copying demo data.');if(await confirmAction('Allow calendar access to keep timed entries updated? New entries will also sync.','Link calendar'))sendDevice('link',calendarItems(p))}}>Link calendar</button>
    <button className="soft" onClick={()=>sendDevice('unlink')}>Stop updates</button>
   </div></>}
   {signed&&(user.mailConfigured||emailOn)&&switchLine('Email reminders',emailOn,()=>void act(()=>emailAlerts(!emailOn)))}
   {switchLine('Private medication reminders',p.health,async()=>{
    if(p.health&&items.some(i=>i.kind==='Medication')){if(!await confirmAction('Revoke consent and remove all medication reminders?','Remove reminders'))return}
    if(!p.health&&!await confirmAction('I explicitly agree to Taskify storing my private reminder schedule here. Guest data is unencrypted. I can withdraw this in Settings. Do not enter prescriptions in chat. Continue?','I agree'))return
    await change({...p,health:!p.health,items:p.health?items.filter(i=>i.kind!=='Medication'):items})
   })}
   <hr/><b>Tasky · Intelligence</b>
   <div className="hint">{standalone?'The standalone version runs local commands. Launch the Taskify server to use Workers AI.':
    user.ai?signed?'GPT-OSS 120B is available. Enable it below for more flexible conversations.':'GPT-OSS 120B is connected. Sign in to Taskify to enable cloud planning.':
    'Local commands are available. If you just connected Workers AI, restart Taskify to load the new profile.'} Keep sensitive details out of AI requests.</div>
   {!signed&&user.ai&&<button className="soft" onClick={()=>open('Account')}>Sign in to use Tasky AI</button>}
   {!standalone&&<><button className="soft" onClick={()=>act(async()=>{
     if(localStorage.ollama){localStorage.removeItem('ollama');return 'Local model off.'}
     const result=await api('model',{})
     if(!result.name)return 'No local Qwen model. Run Prepare-Local-AI.cmd first.'
     localStorage.ollama=result.name
     return 'Local AI ready · '+result.name
   })}>{localStorage.ollama?'Disconnect '+localStorage.ollama:'Connect local AI · Ollama'}</button>
   <small>Windows · Connect to the portable or installed Ollama. Prompts stay on this computer.</small></>}
   {!native&&<button className="soft" onClick={()=>act(async()=>{
    if(localStorage.builtinAI){localStorage.removeItem('builtinAI');return 'Browser AI off.'}
    return prepareBrowserAI()
   })}>{localStorage.builtinAI?'Disable browser AI':'Set up browser AI · English'}</button>}
   {signed&&user.ai&&switchLine('Cloudflare GPT-OSS 120B · optional',cloudEnabled(),async()=>{if(cloudEnabled())localStorage.removeItem('useAI');else if(await confirmAction('Allow sending your prompt, up to twelve recent message excerpts, group names, relevant preferences, goals and non-private schedule to Cloudflare for planning?','Allow'))localStorage.useAI=user.session;rerender(settings+1)})}
   <button className="link" onClick={()=>open('Tasky memory')}>Tasky memory <ArrowRight/></button>
   <hr/><button className="link" onClick={()=>open('Privacy')}>Privacy & storage <ArrowRight/></button>
   {!native&&<button className="soft" onClick={async()=>{if(await confirmAction('Export your entire plan as a readable, unencrypted file?','Export plan'))download('taskify-'+today+'.json','application/json',JSON.stringify(p,null,2))}}>Export my plan</button>}
   {signed&&<button className="link danger" onClick={()=>act(()=>signout(true))}>Delete account</button>}
  </div>
 }
 async function newPlanner(){
  if(!await confirmAction('Start an empty planner? This removes the example plan and all changes to it from this device.','Start empty'))return
  if(await change(empty(),p,false,true)){setUndo(undefined);focusFor(0);setLength(25);left(1500);setFocusItem(undefined);demoMode(false);go('Tasky')}
 }
 function dialogs(){
  if(!popup)return null
  return <Dialog title={popup} close={()=>{if(edit)open('');else close()}}>
   {popup==='Edit bill schedule'&&billing&&<div className="stack">
    <p>{billing.original.title} · {billing.when}. Earlier dates keep their prices.</p>
    {(['once','future'] as const).map(scope=><button key={scope} className="soft" disabled={scope==='future'&&billing.original.checks.some(day=>day>=billing.when)} onClick={()=>{
     setEdit(billDraft(billing.original,billing.when,scope));billScope({...billing,scope});open('')
    }}>{scope==='once'?'Only this date':'This and future dates'}</button>)}
    <button className="link" onClick={()=>{setEdit(billing.original);billScope(undefined);open('')}}>Edit entire series</button>
    <small>Future changes are available after the last paid date. A separate single bill keeps its own payment.</small>
   </div>}
   {popup==='Focus'&&<div className="focusPanel stack">
    <small>{focus?'Focus in progress':remain===focusLength*60?'Ready':'Paused'}</small>
    <h3>{focusTask?.title||'One thing at a time'}</h3>
    {focusTask&&!done(focusTask,focusTask.date)&&<button className="link" disabled={saving} onClick={async()=>{
     if(await toggle(focusTask,focusTask.date)){focusFor(0);left(focusLength*60);setFocusItem(undefined);close()}
    }}><CheckCircle2/>Mark task complete</button>}
    <div className="focusDial" style={{background:'conic-gradient(#88aac8 '+(1-remain/(60*focusLength))*100+'%,#8d98b530 0)'}}><strong>{Math.floor(remain/60)}:{String(remain%60).padStart(2,'0')}</strong></div>
    <div className="line wrap">{[10,15,25,45].map(n=><button key={n} className="soft" disabled={!!focus} onClick={()=>{setLength(n);left(n*60)}}>{n} min</button>)}</div>
    <div className="line"><button className="white" onClick={()=>focusFor(focus?0:Date.now()+remain*1000)}>{focus?<Pause/>:<Play/>}{focus?'Pause':'Start'}</button>
     <button className="soft" onClick={()=>{focusFor(0);left(focusLength*60);setFocusItem(undefined)}}>Reset</button></div>
    <small>Close to keep the timer running in this tab. Only completed sessions are logged.</small>
   </div>}
   {popup==='Search'&&<><input aria-label="Search your planner" autoFocus placeholder="Search tasks, groups and notes" value={search} onChange={e=>query(e.target.value)}/><PlannerRows key={search} items={matches} row={row}/></>}
   {popup==='Reminders'&&<div className="stack">{notice&&<button className="link" onClick={()=>{go('Tasky');askAdvice(n=>n+1)}}>{notice}</button>}{invite&&<button className="soft" onClick={check}>How are you feeling today?</button>}<div className="line"><button className="soft" onClick={()=>create('Alarm')}><Plus/> Alarm</button><button className="soft" onClick={()=>create('Medication')}><Plus/> Medication</button></div>{due.length?due.map(x=><div key={x.id}>{x.kind==='Medication'?p.items.find(i=>i.id===x.id.slice(0,36))?.title||x.title:x.title}<small>{new Date(x.at).toLocaleString('en-GB')}</small></div>):<p className="hint">No reminders scheduled for the next 90 days.</p>}<button className="link" onClick={()=>open('Settings')}>Permissions & notifications <ArrowRight/></button></div>}
   {popup==='Settings'&&settingsPanel()}
   {popup==='Customise workspace'&&<WorkspaceEditor p={p} change={change} close={()=>{close();go('Tasky')}}/>}
   {popup==='Tasky memory'&&<MemoryPanel p={p} signed={signed} change={change} openGroup={g=>go('Tasks',g)}/>}
   {popup==='Privacy'&&<div className="hint">This local preview stores guest data in this browser without encryption. Account plans are encrypted in a local database with the key on this computer. The operator can see activity dates, session and message counts and token use. The transcript and unfinished suggestions stay in this tab. Clearing chat leaves approved memory and plans in place. Optional AI can process recent messages and relevant planner details. The public metrics endpoint exposes two totals only. Remove saved memories or withdraw medication consent in Settings. Disable device alerts before sharing a device. External calendar copies must be removed separately. This app cannot verify medicine intake or replace a reliable alarm.</div>}
   {popup==='Install Taskify'&&<div className="stack"><b>iPhone · Safari</b><p>Share → Add to Home Screen → Open as Web App → Add.</p><b>Android · Chrome</b><p>Menu → Add to Home screen → Install.</p><b>Desktop</b><p>Choose Install in your browser’s address bar or app menu.</p><small>Use a secure address or localhost. This computer’s local address cannot be reached from a phone.</small></div>}
   {popup==='Account'&&<form className="stack" onSubmit={auth}><h3>{accountMode?'Create a local account':'Welcome back'}</h3><label>Email<input type="email" autoComplete="email" name="email" required/></label><label>Password<input type="password" autoComplete={accountMode?'new-password':'current-password'} minLength={12} maxLength={150} placeholder="At least 12 characters" name="password" required/></label><small>Local server only. Guest data stays separate. Usage counts are recorded without message text.</small>{accessError&&<span className="warn">{accessError}</span>}<button className="white">{accountMode?'Create account':'Sign in'}</button><button type="button" className="link" onClick={()=>{signup(!accountMode);fail('')}}>{accountMode?'Use an existing account':'Create account'}</button></form>}
   {popup==='Usage'&&<div className="stack">{users.length===0&&'No other accounts.'}{users.map(x=><div className="panel" key={x.id}><b>Account {x.id}</b><p>{x.days} active days · {x.logins} logins · {x.messages} messages · {x.replies} replies · {x.tokens} tokens</p><small>Last active {new Date(x.last).toLocaleString()}</small><button className="soft" onClick={()=>act(async()=>admin(await api('admin',{id:x.id,locked:!x.locked})))}>{x.locked?'Unlock':'Suspend'}</button></div>)}</div>}
   {popup==='Monthly budget'&&<form className="stack" onSubmit={async e=>{e.preventDefault();if(await change(setBudget(p,financeMonth||today,amounts)))close()}}><p className="hint">Exclude named bills from other fixed costs. Applies from {(financeMonth||today).slice(0,7)} until the next budget change. Expected spending is a minimum for total costs.</p>{(['income','costs','estimate','reserve'] as const).map(k=><Amount key={k} label={{income:'Take-home income',costs:'Other fixed costs',estimate:'Expected spending (total)',reserve:'Reserve'}[k]} v={amounts[k]} set={v=>setAmounts(a=>({...a,[k]:v}))}/>)}<button className="white">Save budget</button></form>}
  </Dialog>
 }
 const focusTask=items.find(i=>i.id===focusItem)
 const home=tab==='Today'
 const ordered=layout.sections.flatMap(section=>nav.filter(([title])=>title===section&&['Today','Calendar','Tasks'].includes(title)))
 const topGroups=layout.spaces.filter(s=>s.visible&&!areas.some(a=>a.key===areaOf(s)))
 const areaTitle=area?.name||tab
 const currentTab=home&&!dayOpen?'Tasky':tab
 const newItemButton=<button className="white add" aria-label={'New '+addType.toLowerCase()} onClick={()=>create(addType)}><Plus/><span>New {addType.toLowerCase()}</span></button>
 return <><aside id="plannerMenu" ref={menu} aria-label="Planner navigation" className={side?'visible':''}>
 <div className="brand"><img src={native?'mark.svg':'/mark.svg'}/><span>Taskify</span><button className="icon desk foldNav" aria-label={compact?'Expand sidebar':'Collapse sidebar'} title={compact?'Expand sidebar':'Collapse sidebar'} aria-expanded={!compact} aria-controls="plannerMenu" onClick={()=>collapseNav(!compact)}>{compact?<PanelLeftOpen/>:<PanelLeftClose/>}</button><button className="icon mobile" aria-label="Close menu" title="Collapse sidebar" onClick={closeMenu}><PanelLeftClose/></button></div>
 <button aria-label="Search" className="search" onClick={()=>open('Search')}><Search/> <span>Search</span> <kbd>Ctrl K</kbd></button>
 <nav><button aria-label="Tasky" title="Tasky" className={currentTab==='Tasky'?'active':''} onClick={()=>go('Tasky')}><MessagesSquare/><b>Tasky</b></button></nav>
 <nav>{ordered.map(([title,Icon])=><button key={title} title={title} aria-label={title} className={currentTab===title&&!group?'active':''} onClick={()=>go(title)}><Icon/><b>{title}</b>{title==='Today'&&<span>{incomplete}</span>}</button>)}</nav>
 <nav aria-label="Areas">{areas.slice(0,more?areas.length:5).map(a=>{
  const Icon=nav.find(([key])=>key===a.key)?.[1]||Folder
  return <button key={a.key} title={a.name} aria-label={a.name} className={currentTab===a.key&&!group?'active':''} onClick={()=>go(a.key)}><Icon/><b>{a.name}</b></button>
 })}
 {areas.length>5&&<button aria-label={more?'Show less':'Show more'} aria-expanded={more} onClick={()=>{localStorage.areas=more?'short':'all';showMore(!more)}}>{more?<ChevronUp/>:<ChevronDown/>}<b>{more?'Show less':'Show more'}</b></button>}
 </nav>
 {layout.sections.includes('Insights')&&<nav><button aria-label="Insights" title="Insights" className={tab==='Insights'?'active':''} onClick={()=>go('Insights')}><Activity/><b>Insights</b></button></nav>}
 <div className="caption"><span>Groups</span><button className="icon" title="Add group" aria-label="Add group" onClick={()=>addGroup()}><Plus/></button></div><nav className="groups">{topGroups.map(({name:g})=><button key={g} title={g} aria-label={g} className={group===g?'active':''} onClick={()=>go('Tasks',g)}><i style={{background:groupColour(g)}}/><b>{g}</b><span>{items.filter(i=>i.group===g&&!!listDate(i,today)&&!done(i,listDate(i,today))).length||''}</span></button>)}</nav>
 <button className="link customiseButton" title="Customise workspace" aria-label="Customise workspace" onClick={customise}><SlidersHorizontal/><span>Customise</span></button>
 <div className="foot"><button onClick={()=>open('Settings')}><span className="avatar">{first==='there'?<UserRound/>:first[0]}</span><div><b>{signed?first:demo?'Andrew Dul':custom||'My planner'}</b><small>{signed?'Local account':demo?'Demo workspace':'On this device'}</small></div><Settings/></button></div>
 </aside>
 <main className={home?'home':''}><div className="canvas">
 <div className="toolbar">
  <button ref={menuTrigger} className="icon mobile openMenu" onClick={()=>side?closeMenu():expand(true)} aria-label="Menu" title={side?'Collapse sidebar':'Expand sidebar'} aria-expanded={side} aria-controls="plannerMenu"><Menu/></button>
  <div className="crumb"><span className="desk">Workspace</span><ChevronRight className="desk"/>{group||area?.name||currentTab}</div><div className="grow"/>{demo&&<button className="demo" onClick={newPlanner}>Demo · Start empty</button>}{(!!focus||remain<focusLength*60)&&<button className="icon timerReturn" aria-label="Open focus timer" onClick={()=>open('Focus')}><Timer/></button>}{undo&&<button className="icon undo" title="Undo last change" aria-label="Undo last change" disabled={saving} onClick={undoChange}><RotateCcw/></button>}<button className="icon bell" aria-label="Reminders" onClick={()=>open('Reminders')}><Bell/>{(!!due.length||invite||notice)&&<i/>}</button><button aria-label="Settings" className="icon" onClick={()=>open('Settings')}><Settings/></button>{home&&newItemButton}
  {!home&&<button className="floatAI desk" onClick={()=>go('Tasky')}><MessagesSquare/>Ask Tasky</button>}
 </div>
 <Assistant interrupted={!!(popup||edit||focus||saving)} revision={revision.current} emailStatus={signed&&user.mailConfigured?(emailOn?'enabled':'available'):'off'} editItem={setEdit} advice={advice} onSessionResponse={setAnswered} feedback={feedback} checkRequest={checkRequest} control={control} focus={startFocus} customise={customise} key={user.email||String(demo)} p={p} change={change} notify={flash} signed={signed} cheering={!!cheer}
  cloud={!!user.ai} openMemory={()=>open('Tasky memory')} openGroup={g=>go('Tasks',g)} active={home} dayOpen={dayOpen} setDayOpen={setDayOpen}
  greeting={greeting()+', '+first} date={homeDay(today)}>
  {home&&content()}
 </Assistant>
 {!!cheer&&(!home||dayOpen)&&<div className="taskyCheer" key={cheer} role="status"><CheckCircle2/> Task complete</div>}
 {!home&&<>
  <div className="title"><div><p>{homeDay(today)}</p><h1>{group||areaTitle}</h1></div>{area&&!nav.some(([key])=>key===tab)&&!childrenOf(tab).length?<button className="white" onClick={()=>addGroup(tab)}>New group</button>:newItemButton}</div>
  {area&&<div className="line wrap">{childrenOf(area.key).map(s=><button className="soft" key={s.name} aria-label={'Open group '+s.name} onClick={()=>go('Tasks',s.name)}><Folder/>{s.name}</button>)}<button className="link" onClick={()=>addGroup(tab)}><Plus/>Add subgroup</button></div>}
  {content()}
  <footer>Taskify by DevDul <span>·</span> {saving?'Saving…':signed?'Saved on local server':'Stored on this device'}</footer>
 </>}
 </div></main>
 {edit&&<div hidden={!!popup}><Editor occurrence={!!billing?.scope} initial={edit} p={p} close={close} save={save} remove={()=>remove(edit)} notify={flash} settings={()=>open('Settings')}/></div>}
 {dialogs()}{conflict&&<Conflict plan={conflict} close={()=>setConflict(undefined)}/>}{alert&&<button className="toast" role="status" onClick={()=>notify('')}>{alert}<X/></button>}</>
}
if(!standalone&&'serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{})
if(typeof document!=='undefined')createRoot(document.getElementById('root')!).render(<App/>)
