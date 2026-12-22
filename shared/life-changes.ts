import {activeMemory,clean,lifeKey,readLink,sensitiveText,topic,withoutMemory} from './memory.ts'
import {namedRelative,type RecallThread} from './life.ts'
import {dateKey,type Plan} from './planner.ts'
import type {Reply} from './tasky.ts'

// Only the immediately preceding, current, approved goal can supply a creative reference.
export function goalHistory(p:Plan,thread:RecallThread|undefined,raw:string,today=dateKey()){
 if(thread?.key!=='life-goal'||thread.index!==0||sensitiveText(raw)||withoutMemory(raw))return
 if(!/\b(motto|slogan|tagline|podpis|pomysl|suggest|idea|plan dla niego)\b/.test(clean(raw))||
    !/\b(dla niego|dla tego celu|o nim|do niego|for it|about it|this goal|that goal)\b/.test(clean(raw)))return
 const n=activeMemory(p,today).find(n=>lifeKey(n)==='life-goal'&&!sensitiveText(n))
 if(!n)return
 return ['Tasky: '+(thread.pl?'Twój główny cel':'Your main goal')+' · '+n.split(' · ')[1]]
}

// Treat a move or change of job as a proposal. Keep the original case of place names.
export function lifeChange(raw:string,p:Plan,today=dateKey()):(Reply&{pl:boolean})|undefined{
 const text=raw.trim().replace(/[.!]+$/,'').normalize('NFC')
 if(!text||/[?;\n\r·]/.test(text)||sensitiveText(text)||withoutMemory(text))return
 const s=clean(text).replace(/’/g,"'")
 if(/\b(nie zapisuj|nie zapamietuj|nie chce|nie wiem|chyba|moze|gdyby|jesli|zamierzam|planuje|maybe|might|if|perhaps|considering|don't|do not|add|schedule|remind|dodaj|ustaw|przypomnij|zaplanuj)\b/.test(s))return
 const move=s.match(/^(?:wlasnie |niedawno |nareszcie |od niedawna )?(?:przeprowadzil[ae]m sie do |mieszkam teraz w |od teraz mieszkam w |i (?:just |recently )?moved to |i now live in |i've (?:just )?moved to )(.+)$/)
 const job=s.match(/^(?:wlasnie |niedawno )?(?:zacz[ae]l[ae]m (?:pracowac|prace) jako |pracuje teraz jako |dostal[ae]m prace jako |i (?:just |recently )?started (?:working |a new job )?as |i now work as )(.+)$/)
 const pl=!/^(?:i |i've |my )/.test(s)
 const t=(a:string,b:string)=>pl?a:b
 if(move||job){
  const value=text.slice(-(move||job)![1].length)
  if(!/^[\p{L}][\p{L}' -]{0,65}$/u.test(value)||/\b(?:bo|ale|i|lub|albo|na|tylko|jutro|tomorrow|for|only|and|or|but|until|from|next)\b/.test(clean(value)))
   return {pl,text:t('Czy to stała zmiana? Podaj proszę samą miejscowość lub stanowisko.','Is this a lasting change? Please give just the place or job title.')}
  const note=job?t('Pracuję jako ','I work as ')+value:!pl?'I live in '+value:s.includes('przeprowadzil')?text:'Mieszkam w '+value
  const old=p.memory.filter(n=>topic(n)===(job?'occupation':'home-city'))
  if(old.length>1)return {pl,text:t('Najpierw sprawdź sprzeczne wpisy w pamięci.','Please review the conflicting entries in memory first.')}
  if(old.length&&clean(old[0])===clean(note))return {pl,text:t('Już to pamiętam.','I already remember that.')}
  return {pl,text:job?t('Zapamiętać to jako Twoje obecne zajęcie?','Remember this as your current job?'):
   t('Czy to Twoje nowe miejsce zamieszkania? Zapamiętać je?','Is this your new home? Should I remember it?'),change:{memory:note}}
 }
 // Resolve a family role only against a single active relation.
 const link=s.match(/^((?:moj|moja|my) [a-z]+) (lubi|likes|interesuje sie|is interested in|juz nie lubi|nie lubi juz|no longer likes) (.+)$/)
 if(!link)return
 const current=activeMemory(p,today)
 const names=namedRelative(current,link[1]).map(n=>n.split(' · ')[1])
 if(names.length!==1)return {pl,text:names.length?t('O kogo chodzi? ','Who do you mean? ')+names.join(', '):t('Jak ma na imię ta osoba?','What is their name?')}
 const value=text.slice(-link[3].length)
 const verb=/interesuje|interested/.test(link[2])?t(' interesuje się ',' is interested in '):t(' lubi ',' likes ')
 const note=names[0]+verb+value
 const target=readLink(note)
 if(!target)return {pl,text:t('Podaj jedno zainteresowanie.','Please give one interest.')}
 const old=p.memory.filter(n=>{
  const r=readLink(n)
  return r?.kind==='interest'&&clean(r.from)===clean(names[0])&&clean(r.to)===clean(value)
 })
 if(/nie lubi|no longer/.test(link[2]))return old.length===1?
  {pl,text:t('Usunąć nieaktualne zainteresowanie?','Forget that old interest?'),change:{forget:old[0]}}:
  {pl,text:t('Nie znajduję jednego pasującego wpisu.','I cannot identify a single matching entry.')}
 if(old.length)return {pl,text:t('Już to pamiętam.','I already remember that.')}
 return {pl,text:t('Zapamiętać to zainteresowanie?','Remember this interest?'),change:{memory:note}}
}
