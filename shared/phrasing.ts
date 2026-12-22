import {clean} from './memory.ts'

// Only correct known command and question words, never names or arbitrary prose.
const starts=new Map(Object.entries({
 pamietsz:'pamiętasz',pamietaz:'pamiętasz',pamiettasz:'pamiętasz',pamietasz:'pamiętasz',
 gdize:'gdzie',gdzue:'gdzie',gzie:'gdzie',kotre:'które',jka:'jak',jakii:'jaki',
 addd:'add',remmeber:'remember',remeber:'remember',whta:'what',waht:'what',wher:'where',
 doadj:'dodaj',dodaaj:'dodaj',dodja:'dodaj',przypomnijj:'przypomnij',zaplauj:'zaplanuj'
}))
const questions=/^(?:jaki|jaka|jak|co|kiedy|gdzie|kto|czym|nad czym|kim|ktore|what|who|when|where|how)\b/
export function afterTopicSwitch(text:string){
 const lead=clean(text).match(/^(?:zmienmy temat|nowy temat|z innej beczki|new topic|let.s change the subject|on another note)[.,!:—–-]+\s+(?=\S)/)
 return lead?text.slice(lead[0].length):undefined
}
const lead=/^(?:a |no )?(?:powiedz mi(?: jeszcze)?|przypomnij mi|(?:czy )?pamietasz(?: moze)?|czy wiesz|can you tell me|could you remind me|do you remember|remind me)[, ]+/
export function conversationalPhrase(raw:string){
 let text=raw.trim().normalize('NFC')
 if(/[\r\n]/.test(text))return text
 const hello=clean(text).match(/^(?:(?:hej|czesc|tasky|sluchaj|wiesz co|hey|hi|okay|ej)[, !]+)+(?=.)/)
 if(hello)text=text.slice(hello[0].length)
 const fix=(line:string)=>line.replace(/^\p{L}+(?=\s)/u,w=>starts.get(clean(w))??w)
 text=fix(text)
 const prefix=clean(text).match(lead)
 if(prefix){
  const rest=fix(text.slice(prefix[0].length))
  if(questions.test(clean(rest)))text=rest
 }
 if(questions.test(clean(text))||/^(?:a |and )/.test(clean(text))){
  const plain=clean(text).replace(/[?!.]+$/,'')
  const corrected=plain.replace(/^(gdzie (?:teraz )?)mieszkma$/,'$1mieszkam')
   .replace(/^(jaki (?:jest )?moj )glowny (?:cle|cl)$/,'$1glowny cel')
   .replace(/^((?:a )?co (?:ona |on )?)lbi$/,'$1lubi')
   .replace(/^(what is my (?:main )?)gaol$/,'$1goal')
   .replace(/^(a )?wczesnej$/,'$1wcześniej')
  if(plain!==corrected)return corrected+'?'
 }
 // A misspelt relative date is safe to repair next to a time in a scheduling command.
 if(/^(?:dodaj|zaplanuj|przypomnij|ustaw|add|schedule|remind)\b/.test(clean(text)))
  text=text.replace(/\b(?:jutr[oó]o|jurt[oó]|juto)(?= (?:o|od|na) \d)/iu,'jutro')
   .replace(/\b(?:tomorow|tommorow|tomororw)(?= (?:at|from|for) \d)/i,'tomorrow')
 return text
}
