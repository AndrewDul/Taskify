import {preferenceTurn} from './preferences.ts'
import {isEpisode,activeMemory,briefKey,clean,favourite,reviewReason,searchMemory,sensitiveText,topic,withoutMemory} from './memory.ts'
import {dateKey,type Plan} from './planner.ts'
import type {Reply} from './tasky.ts'

type Answer=Reply&{pl:boolean,note?:string}
function subject(s:string){
 const category=s.match(/^(?:(?:jaki|jaka|jakie) jest moj[ae]? ulubion\w+|what(?: is|'s) my favou?rite) (.+)$/)
 if(category)return favourite(category[1])
 if(/^(gdzie (?:teraz )?mieszkam|where do i live)$/.test(s))return 'home-city'
 if(/^(czym sie zajmuje|jaki mam zawod|kim jestem z zawodu|what do i do for a living)$/.test(s))return 'occupation'
 if(/^(?:kiedy|o jakiej porze|when do i) (?:wole|najlepiej|prefer|usually|like) /.test(s)){
  if(/uczy|nauk|ucze|study/.test(s))return 'time-study'
  if(/prac|work/.test(s))return 'time-work'
 }
}

export function knowledge(raw:string,p:Plan,previous?:string,today=dateKey()):Answer|undefined{
 if(withoutMemory(raw))return
 const s=clean(raw.trim()).replace(/[?!.]+$/,'')
 const pl=!/^(?:no, |actually|my |now |what|where|when|how |i |do |don.t |just |why |remember|review |only |forget )/.test(s)
 const t=(a:string,b:string)=>pl?a:b
 const chatOnly={pl,text:t('Zostawiam to w tej rozmowie.','I’ll keep this in this conversation.')}
 if(/\b(?:nie zapamietuj|nie zapisuj|nie dodawaj do pamieci|do not (?:remember|save)|don.t (?:remember|save))\b/.test(s))return chatOnly
 const preference=preferenceTurn(raw,p,today)
 if(preference)return preference
 const fact=raw.replace(/^(?:nie, |no, )(?=teraz |od teraz |now )/i,'').replace(/^(?:zapami[eę]taj(?:,? [żz]e)?|remember(?: that)?)\s+/i,'').replace(/^(?:(?:od teraz|teraz|jednak|aktualnie|now|actually)[, ]+)+/i,'').trim()
 if(/^(?:juz nie mieszkam w |i no longer live in |juz nie pracuje jako |i no longer work as )/.test(s)){
  const old=p.memory.filter(n=>!sensitiveText(n)&&clean(n).replace(/[.!]+$/,'')===s.replace(/^(?:juz nie |i no longer )/,pl?'':'i '))
  if(old.length!==1)return {pl,text:t('Którą notatkę mam usunąć?','Which note should I forget?')}
  return {pl,text:t('Usunąć nieaktualną informację?','Forget the outdated fact?'),change:{forget:old[0]}}
 }
 const key=subject(s)
 const review=/^(?:co (?:w pamieci )?wymaga (?:sprawdzenia|aktualizacji)|przejrzyj pamiec|review (?:my )?memory|what needs reviewing)$/.test(s)
 const source=/^(?:skad (?:to )?wiesz|od kiedy (?:to )?pamietasz|kiedy to zapisalem|why do you know that|how do you know(?: that)?|when did i tell you)$/.test(s)
 if(source){
  const i=previous?p.memory.indexOf(previous):-1
  if(i<0)return {pl,text:t('O którą zapisaną informację pytasz?','Which note do you mean?')}
  const day=p.memoryDates?.[i]
  return {pl,note:previous,text:t('Z zatwierdzonej notatki','From your approved note')+(day?' · '+day:'')+'\n'+previous}
 }
 const query=s.match(/^(?:co pamietasz o|pamietasz|szukaj w pamieci|znajdz w pamieci|what do you remember about|search memory for) (.+)$/)?.[1]
 if(key||review||query){
  const active=new Set(activeMemory(p,today))
  const hits=query?new Set(searchMemory(p,query)):undefined
  const found=p.memory.filter(n=>!sensitiveText(n)&&(review?!isEpisode(n)&&!active.has(n):key?topic(n)===key:hits?.has(n)))
  if(query&&!found.some(n=>!active.has(n)&&!isEpisode(n)))return
  if(!found.length)return {pl,text:review?t('Nie widzę notatek do sprawdzenia.','No notes need review.'):t('Nie mam takiej informacji w pamięci.','I don’t have that in memory.')}
  const note=found[0]
  if(found.length>1)return {pl,text:t('Która informacja jest aktualna? Podaj ją pełnym zdaniem.','Which fact is current? Tell me in a full sentence.')+'\n'+found.slice(0,8).join('\n')}
  if(active.has(note))return {pl,note,text:note}
  const i=p.memory.indexOf(note)
  if(reviewReason(p,i,today)==='past')return {pl,text:t('Termin minął. Podaj nowy termin projektu.','The deadline has passed. Give the new project deadline.')+'\n'+note}
  return {pl,note,text:t('Ostatnie potwierdzenie','Last confirmed')+' · '+p.memoryDates?.[i]+'. '+t('Czy to nadal aktualne?','Is this still current?'),change:{memory:note}}
 }
 if(/^(?:wole |i prefer |mieszkam w |i live in |pracuje jako |i work as |moj[ae]? ulubion|my favou?rite )/.test(clean(fact))){
  if(/\b(?:dzis(?:iaj)?|jutro|tym razem|w tym tygodniu|today|tomorrow|this week|this once)\b/.test(s))return chatOnly
  if(/\b(?:chyba|byc moze|moze|albo|lub|maybe|perhaps|or|not sure)\b/.test(s)||raw.includes('?'))
   return {pl,text:t('Którą wersję mam zapamiętać?','Which version should I remember?')}
 }
 if(!/^(?:mieszkam w |pracuje jako |moj[ae]? ulubion\w+ |my favou?rite |i live in |i work as |wole |najlepiej (?:pracuje|ucze)|i prefer |i (?:work|study) best)/.test(clean(fact)))return
 if(!topic(fact)||sensitiveText(fact)||briefKey(fact)||fact.length>300||/[\n\r?]/.test(fact))return
 if(/\b(?:i dodaj|i zaplanuj|and add|and schedule)\b/.test(s))return
 const same=p.memory.find(n=>clean(n)===clean(fact))
 const others=p.memory.filter(n=>topic(n)===topic(fact))
 if(same&&others.length===1&&activeMemory(p,today).includes(same))return {pl,note:same,text:t('Już to pamiętam.','I already remember that.')}
 return {pl,text:others.length?t('Mam już wpis na ten temat. Zaktualizować go?','I have a note about that. Update it?'):t('Czy chcesz, żebym to zapamiętał?','Would you like me to remember this?'),change:{memory:fact}}
}
