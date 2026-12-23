import {clean} from './memory.ts'

// Only a unique neighbour can repair a command. Keep the rest of the
// sentence intact, including titles, numbers, accents and negations.
export function near(a:string,b:string){
 if(a===b||Math.min(a.length,b.length)<4||Math.abs(a.length-b.length)>1)return false
 let i=0
 while(a[i]===b[i])i++
 if(a.length!==b.length)return a.length>b.length?a.slice(i+1)===b.slice(i):b.slice(i+1)===a.slice(i)
 return a.slice(i+1)===b.slice(i+1)||
  a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2)
}
const verbs=['otworz','przejdz','przenies','pokaz','zmien','ustaw','dodaj','zaplanuj','przeplanuj','zapamietaj','przypomnij','open','show','schedule','reschedule','remember']
export function repairCommand(raw:string){
 const line=raw.replace(/^(?:tasky[ ,!]+)?([\p{L}]+)(?=\s)/iu,(prefix,word)=>{
  const key=clean(word)
  if(['stworz','utworz','otworzyc','dodac','zmienic','usun','zostaw','zapisz','cofnij','ustawic','pokazac','chce','stop'].includes(key)||verbs.includes(key))return prefix
  const hits=verbs.filter(v=>key[0]===v[0]&&near(key,v))
  return hits.length===1?hits[0]:prefix
 })
 const title=line.match(/^(?:dodaj|utw[oó]rz|stw[oó]rz|add|create) (?:zadanie|(?:a )?task) (.{1,64}?)\s*,?\s+(?:pod tytu[łl]em|o nazwie|zatytu[łl]owane|titled|called|named)\s+(.{1,130})$/iu)
 if(title&&/^(?:(?:dzis(?:iaj)?|jutro|pojutrze|today|tomorrow|o|at|am|pm|\d{1,2}(?:[:.]\d\d)?)[,\s]*)+$/.test(clean(title[1])))
  return (/^(add|create)/i.test(line)?'Add ':'Dodaj ')+title[2]+' '+title[1].replace(/[, ]+$/,'').replace(/(\d)\.(\d\d)/,'$1:$2')
 return line
}
export const previewRequest=(s:string)=>/\b(?:plan(?:y|u|s)?|szkic\w*|rozklad|harmonogram|draft|schedule|oplan|paln)\b/.test(s)&&
 /^(?:(?:no|to|ok|dobra|teraz|a|i|prosze|chce|can you|please|mi)[, ]+)*(?:pokaz|zobacz|wyswietl|otworz|jak wyglada|co z|daj|show|see|open|preview|plan nauki|plan pracy|plan$)/.test(s)
export const abandon=(s:string)=>/^(?:(?:dobra|ok|jednak|prosze|to|juz|no|please)[, ]+)*(?:odpusc\w*|rezygnuje|zrezygnuj|daruj|anuluj|przestan|daj spokoj|zostaw to|porzuc|niewazne|nie chce tego|nie planuj|cancel|never mind|nevermind|drop it|discard|forget it|stop planning)(?:\b|$)/.test(s)
export const switchSubject=(s:string)=>/^(?:nowy temat|zmienmy temat|new topic|change the subject|co (?:to|oznacza|znaczy|(?:ty )?potrafisz)|(?:zapisz|dodaj|stworz|utworz) (?:nowy )?cel\b|(?:usun|skasuj) grupe\b|jak (?:sie|masz|mozesz)|kim jestes|kto |ile |gdzie |czesc|hej\b|what (?:is|does|are|can)|who |how (?:are|can)|hello|zapamietaj |remember |otworz |open |(?:dodaj|stworz|add|create) (?:zadanie|grupe|task|group|event|wydarzenie) )/.test(s)
export const noDeadline=(s:string)=>/\b(?:bez terminu|nie ma termin\w*|nie mam termin\w*|no deadline|without a deadline|no due date)\b/.test(s)
