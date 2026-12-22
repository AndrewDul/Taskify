import {lifeTurn,type RecallThread} from './life.ts'
import {activeMemory,clean,readLink,sensitiveText,topic,withoutMemory} from './memory.ts'
import type {Plan} from './planner.ts'
import type {Reply} from './tasky.ts'

const intro=/^(?:zapami[eę]taj(?:,? [żz]e)?|remember(?: that)?)\s+/iu
const declaration=/^(?:mieszkam w |pracuje jako |moje (?:glowne )?zainteresowanie to |moj[ae]? ulubion\w+ [a-z]+ to |i live in |i work as |my (?:main )?interest is |my favou?rite [a-z]+ is )/
const boundary=/\s*(?:[.;]\s+|,\s*(?:(?:a|i|and)\s+)?|\s+(?:a|i|and)\s+)(?=(?:teraz |od teraz |m[oó]j|mieszkam |pracuj[eę] |moim |my |now |i (?:live|work) |[\p{L}]+ (?:to mo|lubi |likes |is my )))/iu

// Only split when a second declaration starts. A list of interests stays intact.
export function factTurn(input:string,p:Plan,last?:RecallThread):(Reply&{pl:boolean})|undefined{
 const body=input.trim().normalize('NFC').replace(intro,'').replace(/[.!]+$/,'')
 if(!body||/[?\n\r·]/.test(body)||sensitiveText(input)||withoutMemory(input))return
 const s=clean(body)
 const pl=!/^(?:remember |i live |i work |my |actually|no,|i meant |correction|now )| is my | likes /.test(clean(input))
 const t=(a:string,b:string)=>pl?a:b
 const fix=body.match(/^(?:nie,? chodzi[łl]o mi o|chodzi[łl]o mi o|poprawka|i meant|no,? i meant|correction)[:, ]+(.+)$/iu)
 if(fix&&last&&last.index===0&&['life-goal','life-habit'].includes(last.key)){
  const old=activeMemory(p).find(n=>topic(n)===last.key)
  if(!old||fix[1].length>200||boundary.test(fix[1])||/\b(?:dodaj|przypomnij|zaplanuj|add|schedule|or|albo|maybe|chyba)\b/.test(s))return
  return {pl,text:t('Poprawić ten wpis i usunąć jego wcześniejsze wersje?','Correct this entry and erase its previous versions?'),
   change:{forget:old,memory:old.split(' · ')[0]+' · '+fix[1]}}
 }
 const parts=body.split(boundary)
 if(parts.length<2)return
 const unsure=t('Podaj proszę każdy fakt osobno, żebym niczego nie pomylił.','Please give me each fact separately so I can check it.')
 if(parts.length>6||/\b(?:nie|not|perhaps|maybe|chyba|moze|albo|or|zapomnij|forget|usun|delete|add|dodaj|przypomnij|zaplanuj|schedule|remind)\b/.test(s))return {pl,text:unsure}
 const notes:string[]=[]
 for(const part of parts){
  if(/^(?:moj|moja|my) [a-z]+ (?:lubi|likes|interesuje sie|is interested in) /.test(clean(part)))return {pl,text:unsure}
  const note=lifeTurn(part,{...p,memory:[]})?.change?.memory||
   (declaration.test(clean(part))&&topic(part)||readLink(part)?part:'')
  if(!note||note.length>300||!topic(note))return notes.length||intro.test(input)?{pl,text:unsure}:undefined
  if(notes.some(n=>clean(n)===clean(note)))continue
  const conflict=notes.find(n=>topic(n)===topic(note))
  if(conflict)return {pl,text:t('Która wersja jest aktualna? ','Which version is current? ')+conflict+' / '+note}
  notes.push(note)
 }
 const facts=notes.filter(n=>!p.memory.some(old=>clean(old)===clean(n)))
 if(!facts.length)return {pl,text:t('Już to pamiętam.','I already remember these details.')}
 return {pl,text:t('Zapamiętać te informacje? Sprawdź każdy wpis.','Remember these details? Please check each entry.'),change:{facts}}
}
