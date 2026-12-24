import pl from '../src/locales/pl.ts'
import bg from '../src/locales/bg.ts'
import cs from '../src/locales/cs.ts'
import de from '../src/locales/de.ts'
import es from '../src/locales/es.ts'
import fr from '../src/locales/fr.ts'
import hi from '../src/locales/hi.ts'
import it from '../src/locales/it.ts'
import ja from '../src/locales/ja.ts'
import ko from '../src/locales/ko.ts'
import lt from '../src/locales/lt.ts'
import ro from '../src/locales/ro.ts'
import ru from '../src/locales/ru.ts'
import zh from '../src/locales/zh.ts'
import {interfaceCodes} from '../shared/control.ts'
import {kin,wordsOf} from '../shared/words.ts'

// The names that Taskify itself uses for its views, themes and languages, in
// every interface language. They come from the translations and from the
// platform, so there is no separate list of commands here.
// Named imports keep the tables inside a packaged server.
const tables=[pl,bg,cs,de,es,fr,hi,it,ja,ko,lt,ro,ru,zh]
const words=text=>wordsOf(text).filter(w=>w.length>=3)
const named=key=>[key,...tables.map(t=>t[key]).filter(Boolean)]
const viewKeys={Memory:'Tasky memory',Workspace:'Customise workspace',Budget:'Monthly budget',Install:'Install Taskify'}
const views=['Today','Calendar','Tasks','Study','Shopping','Goals','Finance','Routines','Insights','Health','Work','Settings','Reminders','Search','Memory','Privacy','Workspace','Focus','Budget','Account','Install']
 .map(name=>({name,labels:named(viewKeys[name]||name).map(words).filter(l=>l.length)}))
const light=named('Switching to the light theme.').map(words),dark=named('Switching to the dark theme.').map(words)
// What differs between the two sentences of one language is the name of the theme.
const themes=[['light',light.flatMap((l,n)=>l.filter(w=>!dark[n].includes(w)))],['dark',dark.flatMap((l,n)=>l.filter(w=>!light[n].includes(w)))]].map(([name,list])=>({name,labels:list.map(w=>[w])}))
const languages=interfaceCodes.map(code=>({name:code,labels:interfaceCodes.flatMap(ui=>{try{return [new Intl.DisplayNames([ui],{type:'language'}).of(code)]}catch{return []}}).map(words).filter(l=>l.length)}))
// Any longer word of its name tells an amount of the budget apart.
const money=[['income','Income'],['costs','Fixed costs'],['reserve','Reserve'],['estimate','Estimated spending']].map(([name,key])=>({name,labels:named(key).flatMap(words).filter(w=>w.length>=4||/[^a-z]/.test(w)).map(w=>[w])}))
const catalogue={open:views,theme:themes,language:languages,money}
// The day, the calendar and the task list show the same plan.
const alike=[['Today','Calendar','Tasks']]

const says=(quote,labels)=>{const own=words(quote);return labels.some(label=>label.every(w=>own.some(v=>w===v||kin(v,w))))}
// Which entries of the catalogue a quote names. Empty means that it names none.
export const namesIn=(tool,quote)=>(catalogue[tool]||[]).filter(x=>says(quote,x.labels)).map(x=>x.name)
export function differentTarget(tool,quote,target){
 const found=namesIn(tool,quote)
 return found.length>0&&!found.includes(target)&&!alike.some(group=>group.includes(target)&&found.some(x=>group.includes(x)))
}
