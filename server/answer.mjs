import {TurnError,tools} from './turn.mjs'

// Reads one model answer. The agreed form is [message,...actions], but models
// drop a bracket, repeat a pattern or answer in plain words. The reader accepts
// what has one meaning only. An answer that was cut, holds an unknown action or
// could mean two things is refused as a whole, so no part of it can run.
const refuse=reason=>{throw new TurnError(reason)}
const patterns=['reply','question','message','text']
const isPattern=v=>typeof v==='string'&&patterns.includes(v.trim().toLowerCase().replace(/[.:]$/,''))
const isTool=v=>typeof v==='string'&&tools.includes(v)
const isList=v=>typeof v==='string'&&/^\s*\[/.test(v)

// Words that only exist between the application and the model.
const inner=/<\||\[\s*["'[]|\]\s*,\s*\[|\{\s*"|\b(?:alertBool|currentDate|sessionMinutes|totalMinutes|occurrenceDate|exactOldNote|exactNote|YYYY-MM-DD|HH:mm|moveGroup|removeGroup|removeDay|groupType|editBill)\b/
const thinking=/(?:^|[.!?\n]\s*)(?:(?:we|i) (?:need|must|should|have)(?: to)? (?:call|read|use|return|output|answer|respond|reply|produce|open)\b|(?:the )?user (?:wants|asks|asked|says|said|needs|is asking)\b)/i
export const leaks=text=>inner.test(text)||thinking.test(text)

// The model writes in named channels. Only a finished answer may be read.
function visible(text){
 if(!text.includes('<|'))return text
 const parts=[]
 let part={channel:'',body:''},header=false,named=false
 const close=()=>{parts.push(part);part={channel:'',body:''};header=false;named=false}
 for(const piece of text.split(/(<\|[a-z_]*\|>)/i)){
  const mark=piece.match(/^<\|([a-z_]*)\|>$/i)?.[1]?.toLowerCase()
  if(mark!==undefined){
   if(mark==='start'){close();header=true}
   else if(mark==='channel'){if(part.body.trim())close();header=true;named=true}
   else if(mark==='message')header=false
   else if(mark==='end'||mark==='return'||mark==='call')close()
   else if(mark!=='constrain')refuse('leak')
   continue
  }
  if(!header){part.body+=piece;continue}
  // Some answers omit the mark between the header and the message.
  const at=piece.search(/[[{]/),head=at<0?piece:piece.slice(0,at)
  if(named&&!part.channel)part.channel=head.match(/[a-z]+/i)?.[0].toLowerCase()||''
  if(/\bto=/.test(head))refuse('format')
  if(at>=0){part.body+=piece.slice(at);header=false}
 }
 close()
 const full=parts.filter(p=>p.body.trim())
 for(const name of ['final','commentary'])if(full.some(p=>p.channel===name))return full.filter(p=>p.channel===name).map(p=>p.body).join('\n')
 return full.filter(p=>!p.channel).map(p=>p.body).join('\n')
}

// Where the value that opens at "from" ends. A missing end means a cut answer.
function closing(text,from){
 let depth=0,quoted=false
 for(let i=from;i<text.length;i++){
  const c=text[i]
  if(quoted){if(c==='\\')i++;else if(c==='"')quoted=false}
  else if(c==='"')quoted=true
  else if(c==='['||c==='{')depth++
  else if((c===']'||c==='}')&&!--depth)return i+1
 }
 refuse('cut')
}
const parse=source=>{try{return JSON.parse(source)}catch{refuse('format')}}
// Split the text into lists, quoted words and plain words.
function pieces(text){
 const values=[],words=[]
 let at=0,plain=''
 const flush=()=>{const s=plain.replace(/^[\s,\]}]+|[\s,]+$/g,'').replace(/[\]}]+$/,'').trim();plain='';if(s)words.push({text:s,after:values.length>0})}
 while(at<text.length){
  if(text[at]==='['&&/^\[\s*["[\]{]/.test(text.slice(at,at+12))){
   flush()
   const end=closing(text,at)
   values.push(parse(text.slice(at,end)));at=end
  }else if(text[at]==='"'&&!plain.replace(/[\s,\]}]/g,'')){
   // A quoted text beside a list is the message.
   const quote=text.slice(at).match(/^"(?:[^"\\]|\\.)*"(?=\s*(?:[,\]]|$))/)?.[0]
   if(!quote){plain+=text[at++];continue}
   flush();values.push(parse(quote));at+=quote.length
  }else plain+=text[at++]
 }
 flush()
 return {values,words}
}

export function readAnswer(source,{draft=false}={}){
 const text=visible(source).replace(/^\s*```(?:json)?\s*|\s*```\s*$/gi,'').trim()
 if(!text||isPattern(text))refuse('empty')
 if(/^\{|\[\s*'/.test(text))refuse('format')
 // Quotation marks and footnotes such as [1] belong to ordinary words.
 const listed=/\[\s*["[\]{]/.test(text),{values,words}=listed?pieces(text):{values:[],words:[]},said=[],actions=[]
 const say=value=>{
  if(isList(value)&&closing(value.trim(),0)===value.trim().length)return visit(parse(value),1)
  if(value.trim()&&!isPattern(value))said.push(value.trim())
 }
 function act(call){
  if(call[0]==='read'&&actions.some(a=>JSON.stringify(a)===JSON.stringify(call)))return
  actions.push(call)
 }
 function visit(value,depth){
  if(typeof value==='string')return say(value)
  if(!Array.isArray(value))refuse('format')
  let list=value
  if(isPattern(list[0])&&(list.length===1||!isTool(list[0])))list=list.slice(1)
  const [head]=list
  // How the model describes an answer that changes nothing.
  if((depth>0||values.length>1)&&list.length===1&&['talk','ask','no'].includes(head))return act(list)
  if(isTool(head)&&(list.length>1||depth>0||['cancel','keep','undo','screen'].includes(head)))return act(list)
  // Rows of the context start with a number. Beside a draft that number is an entry.
  if(typeof head==='string'&&/^#\d+$/.test(head)){
   if(draft||!isTool(list[1]))refuse('format')
   list=['',...list.slice(1)]
  }else if(typeof head==='string'&&head!==''&&!/[^\p{L}\p{N}_-]/u.test(head)&&!isList(head)&&(depth>0||list.length>1&&!Array.isArray(list[1])&&!isTool(list[1])&&!isList(list[1])&&!isPattern(value[0])))refuse('format')
  for(let n=0;n<list.length;n++){
   const v=list[n]
   if(isTool(v)&&(n>0||list.length>1)&&(n===0||typeof list[n-1]==='string'||Array.isArray(list[n-1]))){
    // The brackets of this action are missing. It lasts until the next list.
    let end=n+1
    while(end<list.length&&(!Array.isArray(list[end])||!isTool(list[end][0])&&!isTool(list[end][1])))end++
    act(list.slice(n,end));n=end-1
   }else if(v!==null)visit(v,depth+1)
  }
 }
 if(!values.length){
  const plain=/^"(?:[^"\\]|\\.)*"$/s.test(text)?parse(text.replace(/\n/g,'\\n')).trim():text
  if(!plain||isPattern(plain))refuse('empty')
  if(leaks(plain)||/^[\]},]|[[{]$/.test(plain))refuse('leak')
  return [plain]
 }
 for(const value of values)visit(value,0)
 // Words after the lists are often a question. Words before them are notes.
 for(const w of words)if(/^[{]/.test(w.text))refuse('format')
 for(const w of words)if(w.after&&!leaks(w.text))said.push(w.text)
 if(!said.length&&!actions.length)for(const w of words)if(!leaks(w.text))said.push(w.text)
 const message=said.join(' ')
 if(leaks(message))refuse('leak')
 if(!message&&!actions.length)refuse('empty')
 return [message,...actions]
}
