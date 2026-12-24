import {alike,kin,wordsOf} from './words.ts'
import {briefKey,clean,memoryRequest,namedTopics,profileName,relevance,requestsMemory,sensitiveText,terms} from './memory.ts'
import {dateKey} from './planner.ts'
import type {Reply} from './tasky.ts'

type Turn={me?:boolean,text:string,omit:boolean}
export type Chat={messages:Turn[],earlier:string[]}
export const emptyChat=():Chat=>({messages:[],earlier:[]})
const facts=/\b(?:projekt\w*|project|termin\w*|deadline|due|prio\w*|plan\w*|musze|potrzebuje|need|must|only|tylko|jednak|instead|actually|before|after|przed|pozniej|najpierw|najpozniej|najwczesniej|najwaz\w*|cel|goal|wyjazd\w*|trip|minut\w*|godzin\w*)\b|\d{1,2}[:./-]\d{1,2}/
const deadline=/\b(?:termin\w*|deadline|due)\b/
const relative=/\b(?:today|tomorrow|yesterday|next week|dzis|dzisiaj|jutro|wczoraj|pojutrze|za \d+ dni|w przyszlym tygodniu)\b/
function safe(text:string){
 const line=text.replace(/^(?:User|Tasky):\s*/,'').trim()
 return !!line&&!sensitiveText(line)&&!profileName([line])&&!requestsMemory(line)&&!memoryRequest(line)
  &&!/^(\d+|tak|nie|yes|no|ok|apply|anuluj|cancel)[.!]?$/i.test(line)
  &&!/(?:nie zapamietuj|nie zapisuj|prywatne|do not (?:save|remember)|don['’]t (?:save|remember)|keep this private)/.test(clean(line))
}
function namedProject(line:string){
 return clean(line).match(/\b(?:projekt\w*|project)\s+([\p{L}\d-]+(?: +[\p{L}\d-]+){0,10}?)\s+(?:to|jest|is|ma|has|deadline|due|termin)\b/u)?.[1]
}
function keyFor(line:string){
 const s=clean(line)
 const project=namedProject(s)??s.match(/\b(?:projekt\w*|project)\s+([a-z0-9-]+(?: +\d+)?)\b/)?.[1]
 return project&&deadline.test(s)?'due/'+project:s
}
function latest(lines:string[]){
 const byKey=new Map<string,string>()
 for(const line of lines){
  const key=keyFor(line)
  byKey.delete(key)
  byKey.set(key,line)
 }
 return [...byKey.values()]
}
export function appendTurn(chat:Chat,turn:Turn):Chat{
 const messages=[...chat.messages,turn]
 let earlier=chat.earlier
 if(messages.length>59){
  const old=messages.shift()!
  if(old.me&&!old.omit&&old.text.length<=350&&safe(old.text)&&facts.test(clean(old.text))){
   earlier=latest([...earlier,'User: '+old.text]).slice(-24)
  }
 }
 return {messages,earlier}
}
function lines(chat:Chat){
 return [...chat.earlier,...chat.messages.filter(m=>!m.omit).map(m=>(m.me?'User: ':'Tasky: ')+m.text)]
}
export function chatHistory(chat:Chat,query:string){
 return compactHistory(lines(chat),query)
}
// Recheck all caller-supplied lines on the server, before taking any excerpts.
// Preserve order for corrections and keep the immediate exchange for pronouns.
export function compactHistory(history:unknown,query:string){
 if(!Array.isArray(history))return []
 const cleanLines=history.slice(-120).filter((s):s is string=>typeof s==='string'&&s.length<=1800&&safe(s))
 // For a short exchange, "that one" often refers to the assistant's answer.
 // Preserve the dialogue as a unit when it already fits the budget.
 if(cleanLines.length<=10&&cleanLines.join('').length<=1850){
  const latestDeadline=new Map<string,number>()
  cleanLines.forEach((line,n)=>{
   if(line.startsWith('User: ')&&keyFor(line).startsWith('due/'))latestDeadline.set(keyFor(line),n)
  })
  return cleanLines.filter((line,n)=>!line.startsWith('User: ')||(latestDeadline.get(keyFor(line))??n)===n)
 }
 const tail=cleanLines.slice(-4).map(s=>s.length>350?s.slice(0,218)+' … '+s.slice(-125):s)
 const words=terms(query+' '+tail.slice(-2).join(' ').replace(/(?:User|Tasky):/g,''))
 const older=latest(cleanLines.slice(0,-4).filter(s=>s.startsWith('User: ')&&s.length<=360))
 const replies=new Map<string,string>()
 cleanLines.slice(0,-5).forEach((line,n)=>{
  const reply=cleanLines[n+1]
  if(reply.startsWith('Tasky: ')&&reply.length<=220)replies.set(line,reply)
 })
 const choices=older.map((text,index)=>{
  const s=clean(text.slice(6))
  const score=relevance(s,words)+(facts.test(s)?3:0)+(deadline.test(s)?5:0)+(/priorytet|priority|pilniej|wazniejsz|najpierw|more urgent/.test(s)?5:0)
  return {index,text,score}
 }).filter(x=>x.score>0&&!tail.includes(x.text)).sort((a,b)=>b.score-a.score||b.index-a.index)
 let space=1850-tail.join('').length
 const selected=[]
 for(const entry of choices){
  if(entry.text.length>space)continue
  const answer=replies.get(entry.text)
  const pair=answer&&entry.text.length+answer.length<=space&&selected.length<5
  selected.push(entry)
  space-=entry.text.length
  if(pair){
   selected.push({text:answer,index:entry.index+0.5,score:entry.score})
   space-=answer.length
  }
  if(selected.length>=6)break
 }
 return [...selected.sort((a,b)=>a.index-b.index).map(x=>x.text),...tail]
}

// Extractive notes use only the user's own statements. Show the complete
// candidate before approval. Never turn an assistant proposal into a fact.
export function decisionDraft(chat:Chat,query:string,memory:string[]):Reply|null{
 const match=query.trim().match(/^(zapami[eę]taj ustalenia|remember (?:our |the )?decisions)(?:\s+(?:(?:o|dla|about|for)\s+)?(?:(?:projekcie|projektu|projekt|project)\s+)?(.+?))?[.!?]?$/i)
 if(!match)return null
 const pl=clean(match[1]).startsWith('zap')
 const subject=match[2]?.trim()
 if(!subject||subject.length>55||!terms(subject).size||sensitiveText(subject)||/[\r\n]/.test(subject))
  return {text:pl?'Podaj temat, np. „Zapamiętaj ustalenia o projekcie Latarnia”.':'Name the topic, for example “Remember decisions about project Lighthouse”.'}
 const name=clean(subject)
 const previous=memory.find(m=>briefKey(m)===name)
 const prior=previous?.split('\n').slice(1)||[]
 const label=(pl?'Ustalenia':'Decisions')+' · '+subject
 const entries=lines(chat).filter(line=>line.startsWith('User: ')&&safe(line)).map(line=>line.slice(6).trim())
  .filter(s=>facts.test(clean(s))&&!relative.test(clean(s))&&!/[?\r\n]/.test(s)&&s.length<=299-label.length)
  .filter(s=>{
   const explicit=namedProject(s)
   return explicit?explicit===name:namedTopics(s,[name,...memory.flatMap(m=>briefKey(m)||[])]).has(name)
  })
 if(!entries.length)return {text:pl?'Nie widzę ustaleń z nazwą tego tematu. Podaj nazwę i konkretne ustalenie, np. termin z datą.':'I need a statement naming the topic, such as a deadline with a date.'}
 const chosen:string[]=[]
 let remaining=300-label.length
 const unique=latest([...prior,...entries]).reverse()
 for(const s of unique){
  if(s.length+1>remaining)continue
  if(deadline.test(clean(s))&&chosen.some(x=>deadline.test(clean(x))))continue
  chosen.unshift(s)
  remaining-=s.length+1
 }
 const note=[label,...chosen].join('\n')
 if(note===previous)return {text:pl?'Te ustalenia są już w pamięci.':'These decisions are already in memory.'}
 return {text:previous?(pl?'Zastąpić poprzednie ustalenia poniższą notatką?':'Replace the previous decisions with this note?'):
  (pl?'Zachować tę notatkę na kolejne rozmowy?':'Keep this note for future conversations?'),change:{memory:note}}
}

// A clear statement with a named project and an absolute date is useful
// even when the user never says "remember". Never write it automatically.
export function deadlineOffer(raw:string,memory:string[],today:string):Reply|null{
 const text=raw.trim()
 const match=text.match(/^(?:(?:jednak|zmiana|actually|correction)[.,]?\s+)?(termin projektu|(?:the )?deadline for project)\s+([\p{L}\d][\p{L}\d -]{0,54}?)\s+(?:to|jest|is)\s+(\d{4}-\d{2}-\d{2})[.!]?$/iu)
 if(!match||!safe(text))return null
 const pl=clean(match[1]).startsWith('termin')
 if(match[3]<today||dateKey(new Date(match[3]+'T12:00'))!==match[3])
  return {text:pl?'Sprawdź datę. Jaki jest aktualny termin?':'Please check the date. What is the current deadline?'}
 const command=(pl?'Zapamiętaj ustalenia o projekcie ':'Remember decisions about project ')+match[2]
 return decisionDraft(appendTurn(emptyChat(),{me:true,omit:false,text}),command,memory)
}
// Conversation history may repeat a note that is no longer true. A forgotten
// note clears it. After a correction only lines with the old detail go.
export function forgetTurns(lines:string[],removed:string[],added:string[]){
 if(!removed.length)return lines
 if(!added.length)return []
 const now=new Set(added.flatMap(wordsOf))
 const old=removed.flatMap(wordsOf).filter(w=>(w.length>=3||/\d/.test(w))&&![...now].some(v=>kin(v,w)))
 return lines.filter(line=>{
  const words=wordsOf(line)
  const stale=old.some(w=>words.some(v=>kin(v,w)))
  return !stale||added.some(note=>alike(note,line))
 })
}
export function forgetChat(chat:Chat,removed:string[],added:string[]):Chat{
 if(!removed.length)return chat
 const keep=new Set(forgetTurns(chat.messages.map(m=>m.text),removed,added))
 return {messages:chat.messages.map(m=>keep.has(m.text)?m:{...m,omit:true}),earlier:forgetTurns(chat.earlier,removed,added)}
}
