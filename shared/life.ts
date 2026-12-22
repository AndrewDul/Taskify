import {dateKey,shift,type Plan} from './planner.ts'
import {activeMemory,clean,isEpisode,lifeKey,namedTopics,sensitiveText,withoutMemory} from './memory.ts'
import {timeline} from './timeline.ts'
import type {Reply} from './tasky.ts'

// Keep a reference to the original question, never a second copy of the answer.
export type RecallThread={key:string,index:number,pl:boolean}
type Response=Reply&{pl:boolean,thread?:RecallThread,person?:string}
const roles='siostra|brat|mama|tata|partner|partnerka|przyjaciel|przyjaciolka|kolega|kolezanka|mentor|mentorka|sister|brother|mother|father|partner|friend|colleague|mentor'
const family=new RegExp('^([a-z]+(?: [a-z]+)?) (?:to (?:moj|moja)|is my) ('+roles+')$')
const aliases=[
 ['siostra','siostry','siostre','siostrze','sister'],['brat','brata','bratu','bratem','brother'],
 ['mama','mamy','mame','mamie','mother','mum','mom'],['tata','taty','tate','tacie','father','dad'],
 ['przyjaciel','przyjaciela','przyjaciolka','przyjaciolki','friend'],
 ['kolega','kolegi','kolezanka','kolezanki','colleague'],['partner','partnera','partnerka','partnerki'],
 ['mentor','mentora','mentorka','mentorki']
]
export function namedRelative(notes:string[],query:string){
 const word=clean(query).match(/^(?:moj|moja|mojego|mojej|my) ([a-z]+)$/)?.[1]
 if(!word)return []
 const terms=aliases.find(group=>group.includes(word))
 if(!terms)return []
 return notes.filter(n=>lifeKey(n).startsWith('life-person-')&&!sensitiveText(n)&&terms.includes(clean(n.split(' · ')[2])))
}
// Resolve only explicit references to approved facts. Avoid guessing between namesakes.
export function lifeContext(p:Plan,query:string){
 const s=clean(query)
 if(sensitiveText(s)||withoutMemory(s))return []
 const notes=activeMemory(p).filter(n=>lifeKey(n)&&!sensitiveText(n))
 const people=notes.filter(n=>lifeKey(n).startsWith('life-person-'))
 const related=s.match(/\b(?:moj|moja|mojego|mojej|my) [a-z]+\b/g)?.flatMap(fragment=>namedRelative(people,fragment))||[]
 const matches=people.filter(n=>{
  const [,name]=n.split(' · ')
  return related.includes(n)||namedTopics(s,[clean(name)]).size>0
 })
 const context=matches.length===1?matches:[]
 for(const n of notes){
  if(lifeKey(n)==='life-goal'&&/\b(?:jaki mam (?:glowny |obecny )?cel|moj(?:ego|emu|im)? (?:glown\w+ )?cel\w*|my (?:main )?goal)\b/.test(s))context.push(n)
  if(lifeKey(n)==='life-habit'&&/\b(?:moj\w* (?:glown\w+ )?nawyk\w*|my (?:daily )?habit)\b/.test(s))context.push(n)
 }
 return context
}
const during=/^(?:a )?(?:a co przedtem|co bylo przedtem|jak bylo wczesniej|wczesniej co|co bylo wczesniej|co wczesniej|wczesniej|jeszcze wczesniej|przedtem|before that|and before that|what about before that|what came before that|and earlier|what was it before)$/
export function lifeTurn(raw:string,p:Plan,last?:RecallThread,today=dateKey()):Response|undefined{
 if(withoutMemory(raw))return
 const input=raw.trim().normalize('NFC')
 if(sensitiveText(input)||/[\r\n·]/.test(input))return
 const body=input.replace(/^(?:(?:hej|sluchaj|słuchaj|tasky|hey|please)[, !]+)+/iu,'')
  .replace(/^(?:zapami[eę]taj(?:,? [żz]e)?|remember(?: that)?)\s+/iu,'').replace(/[.?!]+$/,'')
 const s=clean(body).replace(/’/g,"'")
 const question=s.replace(/\s+/g,' ').replace(/^(?:a |no dobrze,? |w sumie,? |czy (?:ty )?pamietasz,? |przypomnij mi,? |can you (?:tell|remind) me |do you remember |so,? )/,'').replace(/^(?:jakie|jaki) (?:mam|mialem|mialam) (glowny |obecny |poprzedni )?(cel|nawyk)$/,(_,period,kind)=>'jaki '+(/mial/.test(s)?'byl':'jest')+' moj '+(period||'glowny ')+kind).replace(/^what's my /,'what is my ')
 const pl=!/^(?:so,? |can you |where |my |i |i'm |what |who |when |how |tell |show |and |before |why |from |whose |what's |forget |do |these days )| is my /.test(s)
 const t=(a:string,b:string)=>pl?a:b
 const goal=s.match(/^(?:(?:od teraz|teraz|now|these days) )?(?:moj (?:glowny|najwazniejszy|obecny) cel to |moim (?:glownym|najwazniejszym) celem jest |my (?:main|current|biggest) goal is (?:to )?)(.+)$/)
 const habit=s.match(/^(?:moj (?:glowny |codzienny |nowy )?nawyk to |my (?:main |daily |new )?habit is |od teraz codziennie |these days i always )(.+)$/)
 const person=s.match(family)
 if((goal||habit||person)&&!input.includes('?')&&!/\b(?:nie|not|chyba|moze|maybe|perhaps|dodaj|zaplanuj|przypomnij|schedule|add|remind|forget|zapomnij|or|albo)\b/.test(s)){
  const value=body.slice(-(goal?.[1]||habit?.[1]||person![2]).length)
  const note=person?[t('Relacja','Relationship'),body.slice(0,person[1].length),value].join(' · '):
   (goal?t('Główny cel','Main goal'):t('Nawyk','Habit'))+' · '+value
  if(note.length>300)return {pl,text:t('Skróć proszę tę notatkę.','Please shorten this note.')}
  if(p.memory.some(n=>clean(n)===clean(note)))return {pl,text:t('Już to pamiętam.','I already remember that.')}
  return {pl,text:person?t('Zapamiętać, kim jest dla Ciebie ta osoba?','Remember this relationship?'):
   goal?t('Zapamiętać to jako Twój główny cel?','Remember this as your main goal?'):
   t('Zapamiętać to jako Twój główny nawyk?','Remember this as your main habit?'),change:{memory:note}}
 }
 const role=question.match(/^(?:kto jest (?:moim|moja) |jak (?:ma na imie|nazywa sie) (?:moj|moja) |who is my |what is the name of my |what(?: is|'s) my )([a-z]+)(?:'s name| called)?$/)?.[1]??(last?.key.startsWith('life-person-')?s.match(/^(?:a (?:moja|moj)|and my|what about my) ([a-z]+)$/)?.[1]:undefined)
 if(role&&aliases.some(group=>group.includes(role))){
  const people=namedRelative(activeMemory(p,today),'my '+role)
  if(!people.length)return {pl,text:t('Nie mam zapisanej takiej relacji.','I have no saved relationship like that.')}
  const names=people.map(n=>n.split(' · ')[1]).join(', ')
  if(people.length>1)return {pl,text:names+t('. O kogo pytasz?','. Who do you mean?')}
  return {pl,text:names+'.',person:names,thread:{key:lifeKey(people[0]),index:0,pl}}
 }
 const more=last&&during.test(s)
 const source=last&&/^(?:skad (?:o tym |to )?wiesz|skad masz te informacje|how do you know that|where did you get that|how do you know|when did i tell you|kiedy ci to mowil[ae]m)$/.test(s)
 const named=question.match(/^(?:kim (?:jest|byl|byla) (?:dla mnie )?|who (?:is|was) )([a-z]+(?: [a-z]+)?)(?: to me)?$/)
 const events=s.match(/^(?:kiedy (?:ostatnio )?(?:wspominalem o|wspominalam o|bylo|byl|byla|mialem|mialam)|when (?:did i last mention|was|did i have)|co pamietasz z wydarzen o|show events about) (.+)$/)
 const key=more||source?last.key:
  /^(?:jaki (?:jest|byl) moj (?:glowny |obecny |poprzedni |najwazniejszy )?cel|nad czym teraz pracuje|what (?:is|was) my (?:main |previous |current )?goal|what am i working towards)$/.test(question)?'life-goal':
  /^(?:jaki (?:jest|byl) moj (?:glowny |poprzedni )?nawyk|what (?:is|was) my (?:main |daily |previous )?habit)$/.test(question)?'life-habit':
  /^(?:co mnie teraz interesuje|what am i interested in)$/.test(s)?'main-interest':
  /^(?:gdzie (?:kiedys |wczesniej )?mieszkal[ae]m|where did i (?:use to )?live)$/.test(question)?'home-city':
  /^(?:kim (?:kiedys |wczesniej )?byl[ae]m z zawodu|what was my previous job)$/.test(question)?'occupation':
  named?'life-person-'+named[1]:events?'event/'+events[1]:''
 const overview=/^(?:co sie u mnie zmienilo|jak zmienily sie moje cele|jak zmienialy sie moje cele|jak zmienily sie moje nawyki|what has changed in my life|how have my goals changed|how have my habits changed)$/.test(s)
 if(!key&&!overview)return
 if(key==='life-goal'&&/^(?:jaki jest moj cel|what is my goal)$/.test(s)&&!p.memory.some(n=>lifeKey(n)===key))return
 const points=timeline(p)
 if(overview){
  const filter=/cele|goals/.test(s)?'life-goal':/nawyki|habits/.test(s)?'life-habit':''
  const changed=new Set(points.filter(r=>r.until&&(!filter||filter===r.key)).map(r=>r.key))
  const rows=points.filter(r=>changed.has(r.key)||!filter&&isEpisode(r.note))
  return {pl,text:rows.slice(-10).map(r=>(r.day||'?')+' · '+(isEpisode(r.note)?r.note.split(' · ').slice(2).join(' · '):r.note)).join('\n')||
   t('Nie mam zapisanych zmian. Możesz włączyć historię pamięci.','No changes recorded. You can enable memory history.')}
 }
 const event=key.startsWith('event/')
 const rows=points.filter(r=>event?isEpisode(r.note)&&(' '+clean(r.note.split(' · ').slice(2).join(' · ')).replace(/[^\p{L}\p{N}]+/gu,' ')+' ').includes(' '+key.slice(6)+' '):r.key===key).reverse()
 if(!rows.length&&named)return
 const index=source?last.index:more?last.index+1:!event&&(['home-city','occupation'].includes(key)||/\b(?:poprzedni|previous|byl|byla|was)\b/.test(question))?1:0
 const row=rows[index]
 if(!row)return {pl,text:index?t('Nie mam wcześniejszego wpisu na ten temat.','I have no earlier entry for that.'):t('Nie mam takiej informacji w pamięci.','I have no saved information about that.')}
 const thread={key,index,pl}
 if(source)return {pl,thread,text:t('Z zatwierdzonej notatki','From your approved note')+(row.recorded?' ('+row.recorded+')':'')+' · '+row.note}
 if(!event&&index===0&&!activeMemory(p,today).includes(row.note))
  return {pl,thread,text:t('Ta notatka wymaga sprawdzenia. Czy nadal jest aktualna? ','This note needs review. Is it still current? ')+row.note}
 const elapsed=row.day===today?t('Dzisiaj','Today'):row.day===shift(today,-1)?t('Wczoraj','Yesterday'):row.day
 const value=row.note.split(' · ').at(-1)
 const line=event?elapsed+' · '+row.note.split(' · ').slice(2).join(' · '):
  key==='life-goal'?t('Twój główny cel','Your main goal')+' · '+value:
  key==='life-habit'?t('Twój nawyk','Your habit')+' · '+value:row.note
 return {pl,thread,text:(index&&!event?t('Wcześniej','Previously')+' ('+(row.day||'?')+') · ':'')+line}
}
