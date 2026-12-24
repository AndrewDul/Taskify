import pl from './locales/pl.ts'
import de from './locales/de.ts'
import es from './locales/es.ts'
import fr from './locales/fr.ts'
import it from './locales/it.ts'
import ro from './locales/ro.ts'
import cs from './locales/cs.ts'
import ru from './locales/ru.ts'
import bg from './locales/bg.ts'
import lt from './locales/lt.ts'
import zh from './locales/zh.ts'
import ja from './locales/ja.ts'
import ko from './locales/ko.ts'
import hi from './locales/hi.ts'

// Keep all saved values and chat commands independent of display text.
export const interfaceNames:Record<string,string>={
 pl:'Polski',en:'English',hi:'हिन्दी',ro:'Română',cs:'Čeština',ru:'Русский',de:'Deutsch',
 bg:'Български',lt:'Lietuvių','zh-CN':'简体中文',fr:'Français',es:'Español',it:'Italiano',ko:'한국어',ja:'日本語'
}
const tables:Record<string,Record<string,string>>={pl,hi,ro,cs,ru,de,bg,lt,'zh-CN':zh,fr,es,it,ko,ja}
const known=(code:string)=>Object.hasOwn(interfaceNames,code)
function initial(){
 try{
  const pref=localStorage.taskifyUI
  if(known(pref))return pref as string
 }catch{/* Recovery can run without storage. */}
 const language=typeof navigator==='undefined'?'en':navigator.language.split('-')[0]
 return language==='zh'?'zh-CN':known(language)?language:'en'
}
export let uiLanguage=initial()
export const uiLocale=()=>uiLanguage==='en'?'en-GB':uiLanguage
export function tr(text:string){
 const key=text.trim(),table=tables[uiLanguage]
 return table&&Object.hasOwn(table,key)?text.replace(key,()=>table[key]):text
}
export const localLabel=(text:string,en:string)=>uiLanguage==='pl'||uiLanguage==='en'?text:tr(en)
// Notes written by the app arrive one per line. Translate only known sentences.
export const localLines=(text:string)=>uiLanguage==='pl'||uiLanguage==='en'?text:text.split('\n').map(tr).join('\n')
function display(){
 if(typeof document==='undefined')return
 document.documentElement.lang=uiLanguage
 document.title='Taskify · '+tr('Your day')
 document.querySelector('meta[name="description"]')?.setAttribute('content',tr('Chat with Tasky. Turn everyday plans into tasks, reminders and routines.'))
}
display()
export function setUI(next:string){
 if(!known(next))return
 try{localStorage.taskifyUI=next}catch{/* The selection can still apply in this tab. */}
 uiLanguage=next
 display()
}
export const groupLabel=(name:string)=>['Home','Personal','Work','University','Health'].includes(name)?tr(name):name
export const areaLabel=(area:{name:string,key:string})=>area.name===area.key?tr(area.name):area.name
