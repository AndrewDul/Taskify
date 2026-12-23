import {clean} from './memory.ts'

// Fold the command for matching only. Keep original titles and spelling.
export const conversationOnly=/^(?:musze|potrzebuje|chcial(?:a)?bym) (?:sie )?(?:pogadac|porozmawiac|wygadac|pomocy|rady|porady|pomyslu|wiedziec|zapytac|zrozumiec|cos zrozumiec|o cos zapytac|dowiedziec sie|twojej (?:pomocy|opinii|rady))\b/
const verbs:Record<string,string>={
 dodac:'Dodaj',wpisac:'Dodaj',wrzucic:'Dodaj',dorzucic:'Dodaj',zaplanowac:'Zaplanuj',
 przelozyc:'Przełóż',przesunac:'Przesuń',otworzyc:'Otwórz',ustawic:'Ustaw',pokazac:'Pokaż',
 przypomniec:'Przypomnij',zapamietac:'Zapamiętaj',usunac:'Usuń',
 dodasz:'Dodaj',wrzuc:'Dodaj',wrzucisz:'Dodaj',wpiszesz:'Dodaj',zaplanujesz:'Zaplanuj',
 przypomnisz:'Przypomnij',pokazesz:'Pokaż',zapamietasz:'Zapamiętaj',przelozysz:'Przełóż'
}
export const hours=['zerowej','pierwszej','drugiej','trzeciej','czwartej','piatej','szostej','siodmej','osmej','dziewiatej','dziesiatej','jedenastej','dwunastej','trzynastej','czternastej','pietnastej','szesnastej','siedemnastej','osiemnastej','dziewietnastej','dwudziestej','dwudziestej pierwszej','dwudziestej drugiej','dwudziestej trzeciej']
const hourPattern=new RegExp('\\b(o|od|do|na|miedzy|a) (?:godzinie |godziny )?('+hours.slice().reverse().join('|')+')(?: (rano|po poludniu|wieczorem))?(?=\\s|$|[?.,!])','g')
export function spokenHours(text:string){
 let result='',pos=0
 for(const match of clean(text).matchAll(hourPattern)){
  const [,prefix,word,period]=match
  if(prefix==='a'&&!/\bmiedzy /.test(clean(text)))continue
  let hour=hours.indexOf(word)
  if(hour<12&&(period==='po poludniu'||period==='wieczorem'))hour+=12
  result+=text.slice(pos,match.index)+prefix+' '+String(hour).padStart(2,'0')+':00'
  pos=match.index+match[0].length
 }
 return result+text.slice(pos)
}
export function polishInput(raw:string){
 let text=raw.normalize('NFC').trim()
 const s=clean(text)
 const question=s.match(/^(?:(?:czy )?(?:mozesz|moglbys|moglabys|dasz rade|dalbys rade|dalabys rade) |(?:chce|chcialbym|chcialabym) )?(?:(?:mi|prosze|dla mnie) ){0,2}(?:(dzis(?:iaj)?|jutro|pojutrze) )?(\w+) (?:(?:mi|prosze) ){0,2}/)
 if(question&&Object.hasOwn(verbs,question[2])&&(!question[2].endsWith('c')||question[2]==='wrzuc'||/mozesz|mogl|rade|chc/.test(question[0]))){
  const body=text.slice(question[0].length)
  text=verbs[question[2]]+' '+body+(question[1]?' '+question[1]:'')
 }
 const study=clean(text).match(/^(?:(dzis(?:iaj)?|jutro|pojutrze|w (?:poniedzialek|srode|czwartek|piatek|sobote|niedziele)|we wtorek) )?(?:chce|musze|chcialbym|chcialabym|planuje|zamierzam|potrzebuje) (?:(dzis(?:iaj)?|jutro|pojutrze) )?(?:(o \d\d?(?::\d\d)?) )?(?:sie (?:po)?uczyc|(?:po)?uczyc sie|pouczyc) /)
 if(study&&!(study[1]&&study[2]))text=['Dodaj naukę',text.slice(study[0].length),study[1]||study[2],study[3]].filter(Boolean).join(' ')
 if(/^(?:dodaj|przypomnij|zaplanuj|ustaw|przeloz|przesun|musze|mam spotkanie|nie mam czasu|wypadlo mi|jednak|zmien|o|od)\b/.test(clean(text))){
  text=spokenHours(text).replace(/\b(dwie|trzy|cztery|pi[eę][cć]|\d+) i p[oó][łl] godziny?(?!\p{L})/giu,(_,n:string)=>String((Number(n)||['','','dwie','trzy','cztery','piec'].indexOf(clean(n)))*60+30)+' min')
 }
 return text
}
