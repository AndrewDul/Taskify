import {opinion,activeMemory,clean,sensitiveText,topic,withoutMemory} from './memory.ts'
import {dateKey,type Plan} from './planner.ts'
import type {Reply} from './tasky.ts'


export function preferenceTurn(raw:string,p:Plan,today=dateKey()):(Reply&{pl:boolean,note?:string})|undefined{
 if(withoutMemory(raw)||sensitiveText(raw))return
 const s=clean(raw.trim()).replace(/[?!. ]+$/,'')
 const pl=!/^(?:i |what |do |did |when |actually|tell )/.test(s)
 const t=(a:string,b:string)=>pl?a:b
 const deadline=s.match(/^(?:kiedy (?:mam|jest|sa|musze oddac)|jakie mam|when (?:is|are) (?:my |the )?|what are my)\s*(zaliczeni[ae]|egzamin[y]?|kolokwi\w*|termin[y]?|assessment[s]?|exam[s]?|deadlines?|test[s]?)(?: (?:z |na |for |in |of )?(.+))?$/)
 if(deadline){
  const needle=deadline[2]?.replace(/\s+/g,' ')
  const all=/termin|deadline/.test(deadline[1])
  const words=(text:string)=>' '+clean(text).replace(/[^\p{L}\p{N}\p{M}]+/gu,' ').trim()+' '
  const dates=p.items.filter(i=>i.kind==='Event'&&i.date>=today&&!i.private&&!sensitiveText(i.title)&&(all?/^(?:termin|deadline|zaliczenie|assessment|egzamin|exam|kolokwium|test|oddanie|submission)\b/:/^(?:zaliczenie|assessment|egzamin|exam|kolokwium|test)\b/).test(clean(i.title))&&(!needle||words(i.title).includes(words(needle))))
   .sort((a,b)=>a.date.localeCompare(b.date))
  if(dates.length)return {pl,text:dates.slice(0,8).map(i=>i.title+' · '+i.date+(i.time?' '+i.time:'')).join('\n')}
  if(needle&&!all)return {pl,text:t('Nie widzę takiego egzaminu w nadchodzących wydarzeniach. Jak jest zapisany w kalendarzu?','I can’t find that exam in your upcoming events. What is it called in the calendar?')}
 }
 const earlier=/^(?:co (?:kiedys lubil[ae]m|lubil[ae]m wczesniej)|what did i (?:use to |previously )?like)$/.test(s)
 const ask=/^(?:(?:czy )?(?:nadal |jeszcze )?(?:lubie|uwielbiam)|do i (?:still )?(?:like|love|enjoy)) (.+)$/.exec(s)
 const list=/^(?:co (?:najbardziej )?(?:lubie|uwielbiam|lubie jesc)|czego (?:juz )?nie lubie|what do i (?:like|love|enjoy|dislike))$/.test(s)
 const query=ask&&(/^(?:czy |do i |nadal |jeszcze )/.test(s)||raw.includes('?'))?ask[1]:undefined
 const item=opinion(raw)
 if(/^(?:uwielbiam|lubie|i love|i like|i enjoy|nie lubie|i don.t like) /.test(s)&&!query){
  if(/\b(?:chyba|albo|moze|raczej|or|perhaps|maybe|not sure|ale|but|jednak)\b|\b(?:i|and) (?:nie |dodaj|zaplanuj|przypomnij|add|schedule|remind|i (?:do|don))/.test(s)||/[?;\n]/.test(raw))
   return {pl,text:t('Co dokładnie mam zapamiętać? Podaj jedną aktualną preferencję.','Which preference should I remember? Please give one current preference.')}
  if(/\b(?:dzis|dzisiaj|jutro|tym razem|tylko teraz|just now|this time|today|tomorrow)\b/.test(s))
   return {pl,text:t('Rozumiem. Zostawiam to w tej rozmowie.','Understood. I’ll keep that in this conversation.')}
 }
 if(!item&&!earlier&&!list&&!query){
  if(/^(?:uwielbiam|lubie|i love|i like) .+\b(?:nie lubie|i don.t like|no longer|chyba|maybe|albo|or)\b/.test(s))
   return {pl,text:t('Co mam zapamiętać jako aktualną preferencję?','Which preference is current?')}
  return
 }
 const notes=p.memory.filter(n=>!sensitiveText(n)&&opinion(n))
 if(earlier){
  const rows=p.past?.filter(r=>!sensitiveText(r.note)&&opinion(r.note)&&!opinion(r.note)?.negative)
  return {pl,text:rows?.length?rows.slice(-6).map(r=>r.note+t(' · do ',' · until ')+r.until).join('\n'):t('Nie mam zapisanych wcześniejszych preferencji.','I have no saved earlier preferences.')}
 }
 const key=query||item?.key
 const active=new Set(activeMemory(p,today))
 const found=notes.filter(n=>opinion(n)!.key===key)
 const negative=/nie lubie|dislike/.test(s)
 if(list||query){
  const selected=list?notes.filter(n=>opinion(n)!.negative===negative):found
  const current=selected.filter(n=>active.has(n))
  if(current.length){
   const note=current.length===1?current[0]:undefined
   return {pl,note,text:t('Z Twoich notatek','From your notes')+' · '+current.slice(-8).join(' · ')}
  }
  if(selected.length)return {pl,text:t('Te notatki wymagają potwierdzenia. Co jest aktualne?','These notes need checking. Which is current?')+'\n'+selected.slice(-4).join('\n')}
  return {pl,text:t('Nie mam takiej potwierdzonej preferencji.','I don’t have a confirmed preference for that.')}
 }
 if(!item||raw.includes('?'))return
 // Polish negation can change the noun ending. Resolve only a unique exact stem.
 const variants=item.negative&&!found.length?notes.filter(n=>{
  const old=opinion(n)!
  return old.key.length>=4&&!old.negative&&[old.key+'a',old.key+'u',old.key.replace(/[ae]$/,'y')].includes(item.key)
 }):[]
 if(variants.length>1||found.length>1)return {pl,text:t('Którą z tych notatek chcesz zmienić?','Which note should I update?')+'\n'+[...variants,...found].join('\n')}
 const old=found[0]||variants[0]
 if(old&&active.has(old)&&opinion(old)!.negative===item.negative)return {pl,note:old,text:t('Już to pamiętam.','I already remember that.')+' '+old}
 const memory=variants.length===1?'Nie lubię „'+opinion(old)!.value+'”':raw.trim()
 return {pl,text:old?t('Zastąpić poprzednią notatkę „'+old+'”?','Replace your previous note “'+old+'”?'):t('Czy chcesz, żebym to zapamiętał?','Would you like me to remember this?'),
  change:{memory,...old&&topic(old)!==topic(memory)?{forget:old}:{}}}
}
