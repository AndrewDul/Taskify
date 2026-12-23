import {clean} from './memory.ts'

// A comma-separated list often ends in a conjunction. Keep quoted titles,
// durations and compound topics intact. A user can always quote an item.
export function listParts(raw:string){
 const pieces=raw.split(/("[^"]+"|„[^”]+”)/u)
 const result:string[]=[]
 for(const [index,part] of pieces.entries()){
  if(index%2){result.push(part.slice(1,-1));continue}
  for(const field of part.split(/\s*[,;]\s*|\s+(?:oraz|(?:a |i )?potem|(?:and )?then|[+&])\s+/i)){
   const text=field.trim().replace(/^(?:i |and )/i,'')
   if(!text)continue
   const compound=/\d|badania i rozwoj|research and development|mapowani\w* i lokalizac\w*|mapping and locali[sz]ation|b[& ]b|arts and crafts|rock and roll|mac and cheese|bread and butter|prawo i administracja/.test(clean(text))
   result.push(...(compound?[text]:text.split(/\s+(?:i|and)\s+/i)))
  }
 }
 return result
}

const ordinals=[/^pierwsz\w*$|^first$/, /^drug\w*$|^second$/, /^trzec\w*$|^third$/, /^czwart\w*$|^fourth$/, /^piat\w*$|^fifth$/]
function position(s:string,length:number){
 if(/^(?:last|ostatni\w*)$/.test(s))return length-1
 return /^\d+$/.test(s)?+s-1:ordinals.findIndex(r=>r.test(s))
}
// Edits only address a draft. Unknown references leave the previous list intact.
export function editList(raw:string,before:string[]){
 const input=raw.trim().replace(/[.!]+$/,'')
 const s=clean(input).replace(/^please /,'')
 const rename=s.match(/^(?:zmien|nazwij|rename|change) (?:the )?(\w+)(?: zadanie| punkt| item| task)? (?:na|to) (.+)$/)
 const drop=s.match(/^(?:usun|usun ze szkicu|remove|drop) (?:the )?(\w+)(?: zadanie| punkt| item| task)?(?: ze szkicu| from (?:the )?draft)?$/)
 const swap=s.match(/^(?:zamien|swap|switch) (?:the )?(\w+) (?:z|i|and|with) (?:the )?(\w+)$/)
 const append=s.match(/^(?:dodaj do (?:szkicu|listy)|dopis[z]? do (?:szkicu|listy)|append to (?:the )?(?:draft|list)|add to (?:the )?(?:draft|list)) (.+)$/)
 const edit=rename||drop||swap
 if(append)return before.concat(input.slice(-append[1].length))
 if(!edit)return
 const next=before.slice()
 const i=position(edit[1],next.length)
 if(!next[i])return null
 if(swap){
  const j=position(swap[2],next.length)
  if(!next[j]||i===j)return null
  ;[next[i],next[j]]=[next[j],next[i]]
 }else if(rename)next[i]=input.slice(-rename[2].length)
 else if(next.length>1)next.splice(i,1)
 else return null
 return next
}
