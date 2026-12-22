import React,{useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Activity,AlarmClock,ArrowDownRight,ArrowRight,ArrowUpRight,Bell,BookOpen,CalendarDays,CalendarPlus,Check,CheckCircle2,ChevronLeft,ChevronRight,Circle,Clock3,Download,Flag,Folder,GraduationCap,House,Inbox,ListChecks,LockKeyhole,LogOut,Menu,MessagesSquare,Minus,Monitor,MoreHorizontal,PanelLeft,Pause,Pill,Play,Plus,RotateCcw,Search,Settings,ShoppingBag,ShoppingCart,SlidersHorizontal,Sparkles,Sun,Target,Timer,Trash2,UserRound,Wallet,Watch,X,type LucideIcon} from 'lucide-react'
import {blank,calendarItems,clock,dateKey,done,empty,formatDay,gbp,Item,Kind,minutes,monday,nextAlerts,occurs,onDay,Plan,planSchema,rank,report,sample,scheduled,shift} from '../shared/planner'
import {merge} from '../shared/tasky'
import {Assistant,Orb,Ribbon} from './assistant'
import {Amount,Dialog,Editor} from './editor'
import {api,calendar,disablePush,download,enablePush,install,native,refresh,sendDevice,standalone,prepareBrowserAI} from './device'
import './styles.css'
const nav:[string,LucideIcon][]=[['Today',House],['Calendar',CalendarDays],['Tasks',ListChecks],['Study',GraduationCap],['Finance',Wallet],['Shopping',ShoppingBag],['Goals',Target],['Routines',Activity]]
const symbols:Record<Kind,LucideIcon>={Task:ListChecks,Event:CalendarDays,Study:BookOpen,Medication:Pill,Alarm:AlarmClock,Shopping:ShoppingCart,Expense:Wallet,Goal:Target,Habit:Activity}
const colours=['#a6bde2','#c0aee1','#dbb38e','#9ac4b2','#c8c8cd','#c8909e']
const greeting=()=>new Date().getHours()<12?'Good morning':new Date().getHours()<18?'Good afternoon':'Good evening'
const when=()=>new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})
const getGuest=():Plan=>{try{return planSchema.parse(JSON.parse(localStorage.guest))}catch{return localStorage.started?empty():sample()}}
type Session={email?:string;admin?:boolean;pub?:string;rev?:number;ai?:boolean;plan?:Plan}
const homeDay=(d:string)=>formatDay(d,{weekday:'long',day:'numeric',month:'long'})
export function App(){
 const [p,load]=useState(getGuest),[user,setUser]=useState<Session>({}),[ready,setReady]=useState(standalone)
 const [demo,demoMode]=useState(!localStorage.started),[tab,show]=useState('Today'),[group,filter]=useState(''),[side,expand]=useState(false)
 const [today,setToday]=useState(dateKey()),[day,choose]=useState(dateKey()),[view,mode]=useState('Week'),[now,tick]=useState(when())
 const [popup,open]=useState(''),[edit,setEdit]=useState<Item>(),[chat,talk]=useState(false),[search,query]=useState(''),[alert,notify]=useState('')
 const [settings,rerender]=useState(0),[saving,busy]=useState(false),[list,scope]=useState('Open'),[accountMode,signup]=useState(false),[accessError,fail]=useState(''),[users,admin]=useState<any[]>([])
 const [focus,focusFor]=useState(0),[remain,left]=useState(1500),[custom,rename]=useState(localStorage.person||'')
 const revision=useRef(0),writing=useRef(false),to=useRef(0),current=useRef(p)
 const signed=!!user.email,name=signed?user.email!.split('@')[0].split(/[._-]/)[0]:custom|| (demo?'Andrew':'there')
 const first=name.charAt(0).toUpperCase()+name.slice(1)
 const items=p.items,allToday=onDay(p,today),timeline=allToday.filter(i=>i.time),todayTasks=allToday.filter(i=>!i.time).sort((a,b)=>Number(done(a,today))-Number(done(b,today))||rank(a)-rank(b))
 const stats=report(p,today),incomplete=allToday.filter(i=>!done(i,today)).length
 const tasks=items.filter(i=>scheduled(i)&&(!group||i.group===group)).sort((a,b)=>a.date.localeCompare(b.date)||rank(a)-rank(b))
 const groupColour=(g:string)=>colours[Math.max(0,p.groups.indexOf(g))%colours.length]
 function flash(msg:string){clearTimeout(to.current);notify(msg);to.current=window.setTimeout(()=>notify(''),5500)}
 function close(){open('');setEdit(undefined);fail('');query('')}
 function go(section:string,g=''){close();expand(false);filter(g);scope('Open');show(section);window.scrollTo(0,0)}
 function account(s:Session){
  setUser(s);revision.current=s.rev||0;const state=s.plan||getGuest();current.current=state;load(state);setReady(true);demoMode(!s.email&&!localStorage.started)
  if(s.email){refresh(state,true).catch(()=>{});api('activity',{}).catch(()=>{})}
 }
 useEffect(()=>{
  if(native)void refresh(current.current,false)
  if(!standalone)api('me').then(account).catch(()=>setReady(true))
  const handle=(e:KeyboardEvent)=>{
   if(e.key==='Escape'){close();talk(false);expand(false)}
   if(e.key.toLowerCase()==='k'&&(e.ctrlKey||e.metaKey)){e.preventDefault();talk(false);setEdit(undefined);open('Search')}
  }
  const msg=(e:Event)=>flash((e as CustomEvent).detail)
  window.addEventListener('keydown',handle);window.addEventListener('taskify',msg)
  const syncOnResume=()=>{if(native&&!document.hidden)void refresh(current.current,false)}
  document.addEventListener('visibilitychange',syncOnResume)
  const timer=setInterval(()=>{
   setToday(dateKey());tick(when())
   const last=Number(sessionStorage.lastCheck)||Date.now()-10000,time=Date.now();sessionStorage.lastCheck=String(time)
   const upcoming=nextAlerts(current.current,Math.max(time-65000,last),10).filter(i=>i.at<=time)
   if(upcoming.length)for(const a of upcoming){
    flash(a.title)
    if(!standalone&&!localStorage.pushOn&&localStorage.foreground&&'Notification' in window&&Notification.permission==='granted')navigator.serviceWorker.ready.then(r=>r.showNotification('Taskify',{body:a.title,icon:'/icon192.png',tag:a.id}))
   }
  },12000)
  return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',syncOnResume);window.removeEventListener('keydown',handle);window.removeEventListener('taskify',msg)}
 },[])
 useEffect(()=>{
  if(!focus)return
  const t=setInterval(()=>{
   const sec=Math.max(0,Math.ceil((focus-Date.now())/1000));left(sec)
   if(sec===0){focusFor(0);left(1500);flash('Focus complete · 25 minutes logged.');void change({...current.current,focus:{...current.current.focus,[today]:(current.current.focus[today]||0)+25}})}
  },500)
  return ()=>clearInterval(t)
 },[focus])
 async function change(next:Plan){
  if(writing.current){flash('Finishing the previous change. Try again.');return false}
  writing.current=true;busy(true)
  try{
   if(!planSchema.safeParse(next).success)throw Error('Check the dates, times and amounts in this change.')
   if(signed){const out=await api('state',{plan:next,rev:revision.current});revision.current=out.rev}
   else localStorage.guest=JSON.stringify(next)
   current.current=next;load(next)
   void refresh(next,signed).catch(()=>flash('Saved. Push sync is pending. Check Settings.'))
   return true
  }catch(e){flash((e as Error).message);return false}finally{writing.current=false;busy(false)}
 }
 function create(kind:Kind='Task',d=tab==='Calendar'?day:today){
  close();expand(false)
  const i=blank(kind,d,group||(kind==='Study'?'University':kind==='Shopping'?'Home':'Personal'))
  if(kind==='Alarm'||kind==='Medication'){i.remind=true;i.time='07:00';i.duration=1}
  if(kind==='Event')i.time='10:00'
  setEdit(i)
 }
 async function save(i:Item){const ok=await change(merge(p,{items:[i]}));if(ok)flash(i.remind?'Saved. Check reminder permissions in Settings.':'Saved in Taskify');return ok}
 async function remove(i:Item){
  if(confirm('Delete “'+i.title+'”'+(i.repeat!=='Once'?' and its entire series':'')+'?')&&await change({...p,items:items.filter(x=>x.id!==i.id)})){flash('Deleted');close()}
 }
 async function toggle(i:Item,d:string){
  const k=i.repeat==='Once'?i.date:d
  if(i.repeat!=='Once'&&!occurs(i,d)){flash('Choose a scheduled day in Calendar.');return}
  const exists=i.checks.includes(k)
  if(i.kind==='Medication'&&!exists&&!confirm('Mark this reminder as taken? This records your confirmation only.'))return
  const next=merge(p,{items:[{...i,checks:exists?i.checks.filter(x=>x!==k):[...i.checks,k]}]})
  if(i.kind==='Shopping'&&!exists&&i.value&&confirm('Add '+gbp(i.value)+' to your expenses?'))next.items.push({...blank('Expense',today,i.group),title:i.title,value:i.value})
  await change(next)
 }
 function addGroup(){
  const g=prompt('Name your group')?.trim()
  if(!g)return
  if(g.length>42||p.groups.some(n=>n.toLowerCase()===g.toLowerCase()))return flash('Use a unique name up to 42 characters.')
  change({...p,groups:[...p.groups,g]}).then(ok=>{if(ok)go('Tasks',g)})
 }
 async function manageGroup(del=false){
  const g=del?'Personal':prompt('New group name',group)?.trim()
  if(!g||g===group||(!del&&p.groups.includes(g)))return
  if(del&&!confirm('Move these items to Personal and remove this group?'))return
  if(await change({...p,items:items.map(i=>i.group===group?{...i,group:g}:i),groups:del?p.groups.filter(n=>n!==group):p.groups.map(n=>n===group?g:n)}))go('Tasks',g)
 }
 function row(i:Item,d=today,scheduledRow=false){
  const Icon=symbols[i.kind],checked=done(i,d),canCheck=!['Goal','Expense'].includes(i.kind)
  const money=['Expense','Goal','Shopping'].includes(i.kind)
  const timed=scheduledRow&&i.time
  const active=timed&&d===today&&!checked&&now>=i.time&&minutes(now)<minutes(i.time)+i.duration
  return <div key={i.id+d} className={'row '+(checked?'checked ':'')+(active?'current ':'')+(timed?'timed':'')} draggable={i.repeat==='Once'} onDragStart={e=>e.dataTransfer.setData('text/plain',i.id)}>
   {timed&&<div className="time">{i.time}<small>{clock(minutes(i.time)+i.duration)}</small></div>}
   {timed&&<button className="tile" onClick={()=>setEdit(i)} aria-label={'Edit '+i.title}><Icon/></button>}
   {canCheck&&!timed&&<button aria-label={(checked?'Reopen ':'Complete ')+i.title} className="check" onClick={()=>toggle(i,d)}>{checked?<CheckCircle2/>:<Circle/>}</button>}
   {!canCheck&&<span className="tile"><Icon/></span>}
   <button className="rowBody" onClick={()=>{close();setEdit(i)}}><strong>{i.title}</strong><span className="meta"><i style={{background:groupColour(i.group)}}/>{i.group}{!timed&&!money&&tab!=='Today'&&<> · {formatDay(i.date)} {i.time}</>}{timed&&<> · {i.duration} min</>}{i.kind==='Expense'&&<> · {formatDay(i.date)}</>}{i.repeat!=='Once'&&<> · {i.repeat}</>}{i.remind&&<Bell/>}</span>
   {i.kind==='Goal'&&<span className="track"><i style={{width:Math.min(100,i.saved/Math.max(i.value,1)*100)+'%'}}/></span>}</button>
   {active&&<small className="smallTag">Now</small>}{money?(i.value>0&&<b className="price">{i.kind==='Goal'?gbp(i.saved)+' / ':''}{gbp(i.value)}</b>):timed?<button aria-label={(checked?'Reopen ':'Complete ')+i.title} className="check" onClick={()=>toggle(i,d)}>{checked?<CheckCircle2/>:<Circle/>}</button>:<button aria-label={i.priority+' priority'} className={'priority '+i.priority} onClick={()=>setEdit(i)}><Flag/>{i.priority}</button>}
  </div>
 }
 function header(label:string,num?:number,action?:()=>void,actionText='View all'){
  return <div className="head"><h2>{label}</h2>{num!==undefined&&<span className="count">{num}</span>}<div className="grow"/>{action&&<button className="link" onClick={action}>{actionText}<ArrowRight/></button>}</div>
 }
 function noItems(kind:Kind='Task',text='Nothing planned yet'){
  return <button className="empty" onClick={()=>create(kind)}><Plus/> {text} · Add {kind.toLowerCase()}</button>
 }
 const addType:Kind=tab==='Study'?'Study':tab==='Finance'?'Expense':tab==='Shopping'?'Shopping':tab==='Goals'?'Goal':tab==='Routines'?'Habit':tab==='Calendar'?'Event':'Task'
 const due=nextAlerts(p).slice(0,12)
 const [amounts,setAmounts]=useState({income:0,costs:0,reserve:0,estimate:0})
 function budget(){setAmounts({income:p.income,costs:p.costs,reserve:p.reserve,estimate:p.estimate||0});open('Monthly budget')}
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
  return <section className="panel full"><div className="line wrap"><div className="segment">{['Day','Week','Month'].map(t=><button key={t} className={view===t?'chosen':''} onClick={()=>mode(t)}>{t}</button>)}</div><span className="grow"/><button className="soft" onClick={()=>choose(today)}>Today</button><button className="icon" aria-label="Previous" onClick={()=>moveDay(-1)}><ChevronLeft/></button><strong>{formatDay(day,{month:'long',year:'numeric'})}</strong><button className="icon" aria-label="Next" onClick={()=>moveDay(1)}><ChevronRight/></button></div>
  {view!=='Day'&&<div className={'gridDates '+view}>{cells.map((k,j)=>{
   const list=onDay(p,k).filter(i=>!calFilter||i.group===calFilter)
   return <button key={k} className={(day===k?'selected ':'')+(today===k?'today ':'')+(view==='Month'&&k.slice(5,7)!==day.slice(5,7)?'outside':'')} onClick={()=>choose(k)} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const found=items.find(i=>i.id===e.dataTransfer.getData('text/plain'));if(found?.repeat==='Once'){void save({...found,date:k});choose(k)}}}>{j<7&&<small>{formatDay(k,{weekday:'short'})}</small>}<b>{Number(k.slice(-2))}</b><span>{list.slice(0,4).map(i=><i key={i.id} style={{background:groupColour(i.group)}}/>)}</span></button>
  })}</div>}
  <div className="head"><h2>{homeDay(day)}</h2><span className="grow"/><select aria-label="Filter calendar" className="mini" value={calFilter} onChange={e=>calScope(e.target.value)}><option value="">All groups</option>{p.groups.map(g=><option key={g}>{g}</option>)}</select></div>
  {dayItems.length?dayItems.map(i=>row(i,day,true)):noItems('Event')}
  </section>
 }
 function content(){
  if(tab==='Today')return <div className="columns"><section className="panel">{header('Schedule',timeline.length,()=>{choose(today);go('Calendar')},'Calendar')}{timeline.length?timeline.map(i=>row(i,today,true)):noItems('Event','Your schedule is clear')}</section>
  <div className="stack"><section className="panel">{header('Priority tasks',todayTasks.filter(i=>!done(i,today)).length,()=>go('Tasks'))}{todayTasks.length?todayTasks.slice(0,5).map(i=>row(i)):noItems()}</section><button className="panel progress" onClick={()=>go('Tasks')}>{ring()}<div><h2>Daily progress</h2><small>{total-incomplete} of {total} activities complete</small></div><ChevronRight/></button></div></div>
  if(tab==='Calendar')return calendarBoard()
  let rows=tasks
  if(tab==='Tasks'){
   rows=(group?items.filter(i=>i.group===group):tasks).filter(i=>list==='All'||(list==='Done')===done(i,today)).sort((a,b)=>rank(a)-rank(b))
   return <section className="panel full"><div className="line wrap"><div className="segment">{['Open','Done','All'].map(k=><button key={k} className={k===list?'chosen':''} onClick={()=>scope(k)}>{k}</button>)}</div><div className="grow"/>{group&&group!=='Personal'&&<><button className="soft" onClick={()=>manageGroup()}>Rename</button><button className="icon" aria-label="Remove group" onClick={()=>manageGroup(true)}><Trash2/></button></>}<button className="soft" onClick={addGroup}><Plus/>Group</button></div>{rows.length?rows.map(i=>row(i)):noItems()}</section>
  }
  const selections:Record<string,string[]>={Study:['Study'],Finance:['Expense'],Goals:['Goal'],Shopping:['Shopping'],Routines:['Habit','Alarm','Medication']}
  rows=items.filter(i=>selections[tab].includes(i.kind)).sort((a,b)=>b.date.localeCompare(a.date))
  const sum=rows.filter(i=>!done(i,today)).reduce((acc,i)=>acc+i.value,0)
  return <div className="stack">
  {tab==='Study'&&<section className="panel clockface"><Ribbon/><div><small>Focus session · {p.focus[today]||0} min logged today</small><h1>{Math.floor(remain/60)}:{String(remain%60).padStart(2,'0')}</h1></div><button className="white" onClick={()=>focusFor(focus?0:Date.now()+remain*1000)}>{focus?<Pause/>:<Play/>}{focus?'Pause':'Focus'}</button><button className="icon" aria-label="Reset timer" onClick={()=>{left(1500);focusFor(0)}}><RotateCcw/></button></section>}
  {tab==='Finance'&&<section className="panel full"><div className="head"><h2>{formatDay(today,{month:'long',year:'numeric'})}</h2><button className="soft" onClick={budget}>Edit budget</button></div><div className="numbers">{[['Income',p.income],['Outgoings + reserve',stats.outgoings+p.reserve],['Logged spending',stats.spent],['Remaining',stats.free]].map(([k,v])=><div key={k}><small>{k}</small><b>{gbp(Number(v))}</b></div>)}</div></section>}
  {tab==='Shopping'&&<section className="panel full"><small>Estimated amount left to buy</small><h1>{gbp(sum)}</h1></section>}
  {tab==='Routines'&&<div className="line wrap">{(['Alarm','Medication','Habit'] as Kind[]).map(k=><button key={k} className="soft" onClick={()=>create(k)}><Plus/>{k}</button>)}<button className="link" onClick={()=>open('Settings')}>Permissions <ArrowRight/></button></div>}
  <section className="panel full">{header(({Finance:'All expenses',Study:'Study sessions',Shopping:'Shopping list',Goals:'Savings goals',Routines:'Habits & alerts'} as Record<string,string>)[tab],rows.length)}{rows.length?rows.map(i=>row(i)):noItems(addType)}</section></div>
 }
 async function auth(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget))
  try{const s=await api(accountMode?'register':'login',data);account(s);go('Today');flash('Signed in on this computer.')}catch(e){fail((e as Error).message)}
 }
 async function signout(remove=false){
  if(remove&&prompt('Delete all account data permanently? Type your email to confirm.')!==user.email)return
  await api(remove?'delete':'logout',remove?{confirm:user.email}:{})
  localStorage.removeItem('pushOn');localStorage.removeItem('useAI');location.reload()
 }
 const switchLine=(text:string,checked:boolean,action:()=>void)=><label className="switch">{text}<input type="checkbox" checked={checked} onChange={action}/></label>
 async function act(fn:()=>Promise<any>){try{const result=await fn();if(typeof result==='string')flash(result);rerender(v=>v+1)}catch(e){flash((e as Error).message)}}
 function settingsPanel(){
  return <div className="stack">
   <div className="line"><span className="avatar">{first[0]}</span><div className="grow"><b>{user.email||'On this device'}</b><small>{signed?'Private account · local server':demo?'Explore with sample data':'Browser storage only'}</small></div>
    {!standalone&&<button className="soft" onClick={()=>signed?act(()=>signout()):open('Account')}>{signed?'Sign out':'Sign in'}</button>}
   </div>
   {!signed&&<div className="line wrap"><button className="soft" onClick={()=>{const val=prompt('First name',custom)?.trim().slice(0,30);if(val){localStorage.person=val;rename(val)}}}>Change name</button>{demo&&<button className="soft" onClick={newPlanner}>Start empty</button>}</div>}
   {user.admin&&<button className="soft" onClick={()=>act(async()=>{admin(await api('admin'));open('Usage')})}>Owner dashboard</button>}
   <hr/><b>Device & reminders</b>
   {standalone&&!native?<small>Open Launch-Taskify.cmd for device notifications, installation and account access.</small>:<div className="line wrap"><button className="soft" onClick={()=>act(()=>enablePush(signed?user.pub||'':'',true,p))}><Bell/> Enable alerts</button><button className="soft" onClick={()=>act(async()=>{await disablePush(signed);return 'Alerts disabled here.'})}>Disable</button>
   {native?<button className="soft" onClick={()=>sendDevice('alarms')}>Alarm permission</button>:<button className="soft" onClick={()=>act(async()=>{if(!await install())open('Install Taskify')})}><Download/> Install Taskify</button>}</div>}
   <div className="hint">{native?'Enable alerts and allow alarms to ring. Open Taskify regularly to refresh the next 60 alerts within 90 days. Check your system Clock for important alarms.':localStorage.pushOn?'Push subscription saved on this browser.':localStorage.foreground?'Foreground notifications only.':'In-app reminders only. Sign in for background push. On iPhone install Taskify first.'}</div>
   {native&&<><b>Phone calendar</b><div className="hint">One-way updates for timed tasks, events, study and habits. Edits and deletions in Taskify update those calendar copies. Your calendar provider may sync these titles to its cloud. Alarms and private reminders are excluded.</div><div className="line wrap">
    <button className="soft" onClick={()=>{if(demo)return flash('Start an empty planner first to avoid copying demo data.');if(confirm('Allow calendar access to keep timed entries updated? New entries will also sync.'))sendDevice('link',calendarItems(p))}}>Link calendar</button>
    <button className="soft" onClick={()=>sendDevice('unlink')}>Stop updates</button>
   </div></>}
   {switchLine('Private medication reminders',p.health,async()=>{
    if(p.health&&items.some(i=>i.kind==='Medication')){if(!confirm('Revoke consent and remove all medication reminders?'))return}
    if(!p.health&&!confirm('I explicitly agree to Taskify storing my private reminder schedule here. Guest data is unencrypted. I can withdraw this in Settings. Do not enter prescriptions in chat. Continue?'))return
    await change({...p,health:!p.health,items:p.health?items.filter(i=>i.kind!=='Medication'):items})
   })}
   <hr/><b>Tasky · Intelligence</b>
   <div className="hint">Local commands are always available. Cloud reasoning requires a configured server and an account. No ChatGPT subscription is used. Do not send sensitive details to a model.</div>
   {!standalone&&<><button className="soft" onClick={()=>act(async()=>{
     if(localStorage.ollama){localStorage.removeItem('ollama');return 'Local model off.'}
     const result=await api('model',{})
     if(!result.name)return 'No local Qwen model. Run Prepare-Local-AI.cmd first.'
     localStorage.ollama=result.name
     return 'Local AI ready · '+result.name
   })}>{localStorage.ollama?'Disconnect '+localStorage.ollama:'Connect local AI · Ollama'}</button>
   <small>Windows setup · Install Ollama, then run Prepare-Local-AI.cmd. A local model keeps your prompts on this computer.</small></>}
   {!native&&<button className="soft" onClick={()=>act(async()=>{
    if(localStorage.builtinAI){localStorage.removeItem('builtinAI');return 'Browser AI off.'}
    return prepareBrowserAI()
   })}>{localStorage.builtinAI?'Disable browser AI':'Set up browser AI · English'}</button>}
   {signed&&user.ai&&switchLine('Cloudflare GPT-OSS · optional',!!localStorage.useAI,()=>{if(localStorage.useAI)localStorage.removeItem('useAI');else if(confirm('Allow sending your prompt, recent chat excerpts, group names, saved preferences and non-medication schedule to Cloudflare for planning?'))localStorage.useAI='yes';rerender(settings+1)})}
   {p.memory.map((m,i)=><div className="line" key={i}><span className="grow">{m}</span><button aria-label="Forget" className="icon" onClick={()=>change({...p,memory:p.memory.filter((_,k)=>k!==i)})}><Trash2/></button></div>)}
   <hr/><button className="link" onClick={()=>open('Privacy')}>Privacy & storage <ArrowRight/></button>
   {!native&&<button className="soft" onClick={()=>{if(confirm('Export your entire plan as a readable, unencrypted file?'))download('taskify-'+today+'.json','application/json',JSON.stringify(p,null,2))}}>Export my plan</button>}
   {signed&&<button className="link danger" onClick={()=>act(()=>signout(true))}>Delete account</button>}
  </div>
 }
 function newPlanner(){
  if(!confirm('Start an empty planner? This removes the example plan and all changes to it from this device.'))return
  localStorage.started='yes';demoMode(false);void change(empty());go('Today')
 }
 function dialogs(){
  if(edit)return <Editor initial={edit} p={p} close={close} save={save} remove={()=>remove(edit)} notify={flash} settings={()=>{close();open('Settings')}}/>
  if(!popup)return null
  return <Dialog title={popup} close={close}>
   {popup==='Search'&&<><input aria-label="Search your planner" autoFocus placeholder="Search tasks, groups and notes" value={search} onChange={e=>query(e.target.value)}/>{items.filter(i=>(i.title+' '+i.group+' '+i.notes).toLowerCase().includes(search.toLowerCase())).map(i=>row(i))}</>}
   {popup==='Reminders'&&<div className="stack"><div className="line"><button className="soft" onClick={()=>create('Alarm')}><Plus/> Alarm</button><button className="soft" onClick={()=>create('Medication')}><Plus/> Medication</button></div>{due.length?due.map(x=><div key={x.id}>{x.title}<small>{new Date(x.at).toLocaleString('en-GB')}</small></div>):<p className="hint">No reminders scheduled for the next 90 days.</p>}<button className="link" onClick={()=>open('Settings')}>Permissions & notifications <ArrowRight/></button></div>}
   {popup==='Settings'&&settingsPanel()}
   {popup==='Privacy'&&<div className="hint">This local preview stores guest data in this browser without encryption. Account plans are encrypted in a local database with the key on this computer. The operator can see activity dates, session and message counts and token use. Chats are kept in this tab. The public metrics endpoint exposes two totals only. Remove saved memories or withdraw medication consent in Settings. Disable device alerts before sharing a device. External calendar copies must be removed separately. This app cannot verify medicine intake or replace a reliable alarm.</div>}
   {popup==='Install Taskify'&&<div className="stack"><b>iPhone · Safari</b><p>Share → Add to Home Screen → Open as Web App → Add.</p><b>Android · Chrome</b><p>Menu → Add to Home screen → Install.</p><b>Desktop</b><p>Choose Install in your browser’s address bar or app menu.</p><small>Use a secure address or localhost. This computer’s local address cannot be reached from a phone.</small></div>}
   {popup==='Account'&&<form className="stack" onSubmit={auth}><h3>{accountMode?'Create a local account':'Welcome back'}</h3><label>Email<input type="email" autoComplete="email" name="email" required/></label><label>Password<input type="password" autoComplete={accountMode?'new-password':'current-password'} minLength={12} maxLength={150} placeholder="At least 12 characters" name="password" required/></label><small>Local server only. Guest data stays separate. Usage counts are recorded without message text.</small>{accessError&&<span className="warn">{accessError}</span>}<button className="white">{accountMode?'Create account':'Sign in'}</button><button type="button" className="link" onClick={()=>{signup(!accountMode);fail('')}}>{accountMode?'Use an existing account':'Create account'}</button></form>}
   {popup==='Usage'&&<div className="stack">{users.length===0&&'No other accounts.'}{users.map(x=><div className="panel" key={x.id}><b>Account {x.id}</b><p>{x.days} active days · {x.logins} logins · {x.messages} messages · {x.replies} replies · {x.tokens} tokens</p><small>Last active {new Date(x.last).toLocaleString()}</small><button className="soft" onClick={()=>act(async()=>admin(await api('admin',{id:x.id,locked:!x.locked})))}>{x.locked?'Unlock':'Suspend'}</button></div>)}</div>}
   {popup==='Monthly budget'&&<form className="stack" onSubmit={async e=>{e.preventDefault();if(await change({...p,...amounts}))close()}}><p className="hint">Enter bills you do not log separately. Expected spending includes bills and purchases. We use the higher of your estimate and recorded outgoings.</p>{(['income','costs','estimate','reserve'] as const).map(k=><Amount key={k} label={{income:'Take-home income',costs:'Fixed bills',estimate:'Expected spending (total)',reserve:'Reserve'}[k]} v={amounts[k]} set={v=>setAmounts(a=>({...a,[k]:v}))}/>)}<button className="white">Save budget</button></form>}
  </Dialog>
 }
 if(!ready)return <div className="loading"><Orb/> Opening Taskify</div>
 return <>{side&&<div className="scrim" onClick={()=>expand(false)}/>}<aside className={side?'visible':''}>
 <div className="brand"><img src={native?'mark.svg':'/mark.svg'}/>Taskify<button className="icon mobile" aria-label="Close menu" onClick={()=>expand(false)}><X/></button></div>
 <button className="search" onClick={()=>{expand(false);open('Search')}}><Search/> Search <kbd>Ctrl K</kbd></button>
 <nav>{nav.map(([title,Icon])=><button key={title} className={tab===title&&!group?'active':''} onClick={()=>go(title)}><Icon/>{title}{title==='Today'&&<span>{incomplete}</span>}</button>)}</nav>
 <div className="caption">Groups<button className="icon" title="Add group" aria-label="Add group" onClick={addGroup}><Plus/></button></div><nav className="groups">{p.groups.map(g=><button key={g} className={group===g?'active':''} onClick={()=>go('Tasks',g)}><i style={{background:groupColour(g)}}/>{g}<span>{items.filter(i=>i.group===g&&!done(i,today)).length||''}</span></button>)}</nav>
 <div className="foot"><button onClick={()=>{expand(false);open('Settings')}}><span className="avatar">{first==='there'?<UserRound/>:first[0]}</span><div><b>{signed?first:demo?'Andrew Dul':custom||'My planner'}</b><small>{signed?'Local account':demo?'Demo workspace':'On this device'}</small></div><Settings/></button></div>
 </aside>
 <main><div className="canvas">
 <div className="toolbar"><button className="icon mobile" onClick={()=>expand(true)} aria-label="Menu"><Menu/></button><div className="crumb"><span className="desk">Workspace</span><ChevronRight className="desk"/>{group||tab}</div><div className="grow"/>{demo&&<button className="demo" onClick={newPlanner}>Demo · Start empty</button>}<button className="icon bell" aria-label="Reminders" onClick={()=>open('Reminders')}><Bell/>{!!due.length&&<i/>}</button><button aria-label="Settings" className="icon" onClick={()=>open('Settings')}><Settings/></button></div>
 <div className="title"><div><p>{homeDay(today)}</p><h1>{tab==='Today'?greeting()+', '+first:group||tab}</h1></div><button className="white add" onClick={()=>create(addType)}><Plus/><span>New {addType.toLowerCase()}</span></button></div>
 <div className={tab!=='Today'&&!chat?'hide':''}><Assistant key={user.email||String(demo)} p={p} change={change} notify={flash} signed={signed} cloud={!!user.ai} open={chat} setOpen={talk}/></div>
 {content()}
 {tab!=='Today'&&<button className="floatAI desk" onClick={()=>talk(true)}><Orb/>Ask Tasky</button>}
 <footer>Taskify <span>·</span> {saving?'Saving…':signed?'Saved on local server':'Stored on this device'}</footer>
 </div></main>
 <div className="mobile dock">{[...nav.slice(0,2),['Tasky',Sparkles] as [string,LucideIcon],nav[2],['More',Menu] as [string,LucideIcon]].map(([k,Icon])=><button key={k} onClick={()=>k==='Tasky'?talk(true):k==='More'?expand(true):go(k)} className={k===tab?'active':''}>{k==='Tasky'?<Orb/>:<Icon/>}{k}</button>)}</div>
 {dialogs()}{alert&&<button className="toast" role="status" onClick={()=>notify('')}>{alert}<X/></button>}</>
}
if(!standalone&&'serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{})
if(typeof document!=='undefined')createRoot(document.getElementById('root')!).render(<App/>)
