import {tr} from './i18n'
import {deviceAlerts} from '../shared/reminders'
import {confirmAction} from './questions'
import {calendarItems,eventData,ics,nextAlerts,type Item,type Plan} from '../shared/planner'
import {decode,instructions,modelInput} from '../shared/tasky'
import {PlanConflict} from './guest'
declare global {
 interface Window {
  TaskifyBridge?:{send:(s:string)=>void}
  webkit?:{messageHandlers?:{taskify?:{postMessage:(s:string)=>void}}}
  LanguageModel?:any
  SpeechRecognition?:any
  webkitSpeechRecognition?:any
 }
}
export const native=window.TaskifyBridge?'Android':window.webkit?.messageHandlers?.taskify?'iOS':''
export const standalone=!!native||location.protocol==='file:'
export function sendDevice(action:string,value:unknown={}){
 const data=JSON.stringify({action,value})
 if(window.TaskifyBridge)window.TaskifyBridge.send(data)
 else window.webkit?.messageHandlers?.taskify?.postMessage(data)
}
// Only bind on initial load. Sign-in and sign-out start a new document so a
// delayed callback from the previous workspace cannot adopt a new identity.
let session='guest'
export function bindSession(value:string){session=value}
// A previous opt-in covered only selected prompts. All-message mode needs fresh consent.
const scope=()=>session==='guest'?sessionStorage:localStorage
// The second version adds monthly totals. Earlier consent does not cover them,
// so it is asked again. An earlier refusal still counts.
const modeKey=()=>'taskify.chat.all.v2.'+session
const refused=()=>scope().getItem('taskify.chat.all.v1.'+session)==='off'
export const cloudEnabled=()=>scope().getItem(modeKey())==='on'
export const cloudPending=()=>scope().getItem(modeKey())===null&&!refused()
export function disconnectChat(){scope().setItem(modeKey(),'off')}
export async function enableChat(pl:boolean){
 const initial=session
 const ok=await confirmAction(pl?
  'Wysyłać każdą wiadomość czatu do GPT-OSS 120B przez Cloudflare, także wiadomości o zdrowiu i finansach? Dołączę fragmenty rozmowy, szkic, wybrane wspomnienia, grupy i wpisy poza prywatnymi przypomnieniami. Gdy pytanie tego wymaga, wyślę też kwoty celów i sumy miesiąca: dochód, koszty, rezerwę, wydatki, rachunki, oszczędności i dostępne środki. Lista pojedynczych wydatków i rachunków zostaje w Taskify. Nie wpisuj haseł ani kluczy. Możesz wyłączyć to w Ustawieniach.':
  'Send every chat message to GPT-OSS 120B via Cloudflare, including health and financial messages? Includes recent conversation excerpts, draft, selected memories, groups and entries except private reminders. When a question needs them, also goal amounts and totals of a month: income, costs, reserve, spending, bills, savings and money left. The list of single expenses and bills stays in Taskify. Do not type passwords or keys. Turn off in Settings.',
  pl?'Zezwól':'Allow',pl?'Anuluj':'Cancel')
 if(!ok||session!==initial)return false
 scope().setItem(modeKey(),'on')
 return true
}
export const pushEnabled=()=>session!=='guest'&&localStorage.pushOn===session
// The request may have worked although no usable answer came back.
export class NoAnswer extends Error{
 constructor(){super(tr('The save could not be confirmed. Reload to check your plan.'))}
}
export async function api(route:string,body?:unknown){
 const headers={'Content-Type':'application/json','X-Taskify-Session':session}
 const lost=(error:unknown):never=>{throw route==='state'?new NoAnswer():error}
 const r=await fetch('/api/'+route,body===undefined?{cache:'no-store',headers}:{method:'POST',headers,body:JSON.stringify(body)}).catch(lost)
 const value=await r.json().catch(lost)
 if(value.code==='UNCONFIRMED')throw new NoAnswer()
 if(value.code==='SESSION_CHANGED'||r.status===401&&session!=='guest'){
  window.dispatchEvent(new Event('taskify-session-changed'))
  throw Error(tr('Your session has changed. Reload Taskify.'))
 }
 if(value.code==='STALE_PLAN')throw new PlanConflict()
 if(!r.ok)throw Error(tr(value.error||'Try again later.'))
 return value
}
export async function recallSimilar(query:string):Promise<string[]>{
 if(standalone||session==='guest')return []
 try{return (await api('recall',{query})).matches||[]}catch{return []}
}
export function download(file:string,type:string,text:string){
 const url=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a')
 a.href=url;a.download=file;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)
}
export function calendar(i:Item,mode:string){
 const data=eventData(i)
 if(native)return sendDevice('calendar',data)
 if(mode==='ics')return download('taskify.ics','text/calendar;charset=utf-8',ics(i))
 const u=new URL('https://calendar.google.com/calendar/render')
 u.searchParams.set('action','TEMPLATE');u.searchParams.set('text',data.title)
 u.searchParams.set('dates',(data.start+'/'+data.stop).replace(/[-:]/g,''))
 u.searchParams.set('ctz',Intl.DateTimeFormat().resolvedOptions().timeZone)
 if(data.rrule)u.searchParams.set('recur',data.rrule)
 window.open(u,'_blank','noopener,noreferrer')
}
let installEvent:any
window.addEventListener('beforeinstallprompt',(e)=>{e.preventDefault();installEvent=e})
export async function install(){
 if(!installEvent)return false
 await installEvent.prompt();await installEvent.userChoice;installEvent=null;return true
}
export async function enablePush(pub:string,test:boolean,p:Plan){
 if(native){sendDevice('enable',deviceAlerts(p));return tr('Follow the permission prompt on your phone.')}
 if(standalone)throw Error(tr('Open the Windows launcher to enable notifications.'))
 if(!('Notification' in window)||!('serviceWorker' in navigator))throw Error(tr('Install Taskify on your Home Screen, then open it to enable alerts.'))
 if(await Notification.requestPermission()!=='granted')throw Error(tr('Permission not granted. Reminders stay in Taskify.'))
 const reg=await Promise.race([navigator.serviceWorker.ready,new Promise<never>((_,reject)=>setTimeout(()=>reject(Error(tr('Service worker unavailable. Reopen Taskify.'))),7000))])
 if(!pub||!('PushManager' in window)){
  localStorage.foreground='yes'
  await reg.showNotification('Taskify',{body:tr('Foreground alerts are on. Keep this page open.'),icon:'/icon192.png'})
  return tr('While open only. Sign in for background push.')
 }
 const sub=(await reg.pushManager.getSubscription())||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:pub})
 await api('push',{endpoint:sub.endpoint,due:nextAlerts(p)[0]?.at,test})
 localStorage.pushOn=session
 return tr('Push subscription saved. Keep the local server running.')
}
export async function disablePush(signed:boolean){
 if(native){sendDevice('disable');return}
 localStorage.removeItem('pushOn');localStorage.removeItem('foreground')
 if(signed)await api('push',{})
 if(!standalone&&'serviceWorker' in navigator)await (await (await navigator.serviceWorker.getRegistration())?.pushManager?.getSubscription())?.unsubscribe()
}
export async function refresh(p:Plan,signed:boolean){
 if(native){sendDevice('sync',deviceAlerts(p));sendDevice('mirror',calendarItems(p));return}
 if(!signed||!pushEnabled()||!('serviceWorker' in navigator))return
 const sub=await (await navigator.serviceWorker.ready).pushManager.getSubscription()
 if(sub)await api('push',{endpoint:sub.endpoint,due:nextAlerts(p)[0]?.at})
}
export async function prepareBrowserAI(){
 const model=window.LanguageModel
 if(!model||await model.availability()==='unavailable')throw Error(tr('Device AI unavailable. Use the local model on Windows.'))
 if(!await confirmAction(tr('Set up the browser model for English? This can download several GB.'),tr('Set up model')))return
 const session=await model.create()
 session.destroy()
 localStorage.builtinAI='yes'
 window.dispatchEvent(new Event('modelchange'))
 return tr('Device AI is ready.')
}
export async function localAI(p:Plan,prompt:string,history:string[]){
 const model=window.LanguageModel
 if(!model||await model.availability()!=='available')return null
 const session=await model.create({initialPrompts:[{role:'system',content:instructions}]})
 try{return decode(await session.prompt(modelInput(p,prompt,history)),prompt,p)}finally{session.destroy()}
}
