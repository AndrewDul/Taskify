import {falseClaim,reportsResult} from '../shared/draft.ts'
import {done,scheduled} from '../shared/planner.ts'
import {kin,wordsOf} from '../shared/words.ts'
import {soundsDone} from './coverage.mjs'

// Who may say what. The model talks and asks. Only the application reports what
// was proposed, opened, saved or left alone. So a statement of the model beside
// an action is not shown, and an answer without any action either says itself
// that no change was wanted or carries the plain status of the application.
const sentences=text=>text.split(/(?<=[.!?…])\s+|\n+/).map(s=>s.trim()).filter(Boolean)
const asks=s=>s.endsWith('?')
const content=text=>wordsOf(text).filter(w=>w.length>=4)
// How much of a statement only repeats the words of the request.
function repeats(statement,request,part=1/3){
 const own=content(statement),asked=content(request)
 // Stricter than the search for a title: "dobranoc" does not repeat "dobrze".
 const same=(a,b)=>{const n=Math.min(5,a.length,b.length);return a===b||kin(a,b)&&a.slice(0,n)===b.slice(0,n)}
 return own.length>0&&own.filter(w=>asked.some(v=>same(v,w))).length>=own.length*part
}
export const claims=(s,request)=>falseClaim(s)||reportsResult(s)||soundsDone(request,s)

function viewLine(views,t){
 const lines=views.map(v=>v.mode==='theme'?v.target==='pearl'?t('Włączam jasny motyw.','Switching to the light theme.'):t('Włączam ciemny motyw.','Switching to the dark theme.'):
  v.mode==='language'?t('Zmieniam język.','Changing the language.'):v.mode==='timer'&&v.target==='start'?t('Uruchamiam minutnik.','Starting the timer.'):v.mode==='page'&&v.target==='Tasky'?t('Wracam do rozmowy.','Back to the chat.'):
  ['menu','timer','undo','play'].includes(v.mode)?'':t('Otwieram widok.','Opening the view.'))
 return [...new Set(lines)].filter(Boolean).join('\n')||t('Gotowe.','Done.')
}

// What the plan really holds about the entries that a statement names.
function planFacts(statement,plan,t){
 const own=wordsOf(statement)
 const rows=(plan?.items||[]).filter(i=>!i.private&&i.kind!=='Medication'&&scheduled(i)).filter(i=>{const title=content(i.title);return title.length>0&&title.every(w=>own.some(v=>kin(v,w)))}).slice(0,3)
 return rows.map(i=>'„'+i.title+'” · '+[i.date,i.time].filter(Boolean).join(' ')+' · '+(i.remind?t('z przypomnieniem','with a reminder'):t('bez przypomnienia','no reminder'))+(done(i,i.date)?' · '+t('wykonane','done'):'')).join('\n')
}

export function speak({text,reply,stance,wishes,request,facts=[],plan,data,asked,open,pl}){
 const t=(a,b)=>pl?a:b,all=sentences(text),questions=all.filter(asks),statements=all.filter(s=>!asks(s))
 const change=!!reply.change,views=reply.views||[]
 if(reply.screen||reply.cancel)return {said:reply.said,line:''}
 // Gifts and walks are a game, not a change.
 const game=views.length>0&&views.every(v=>v.mode==='play')&&!change
 if((change||views.length||reply.local)&&!game){
  const answers=wishes.some(w=>['talk','no'].includes(w.by))||['talk','no'].includes(stance)
  const wished=wishes.filter(w=>!['talk','no','ask'].includes(w.by)).map(w=>w.quote).join(' ')
  const said=(answers?all.filter(s=>asks(s)||!claims(s,request)&&!repeats(s,wished||request)):questions).join(' ')
  // This neutral line stands for the missing words, also in the history.
  return {said:said||(change?t('Proponuję zmianę.','Here is my proposal.'):views.length?viewLine(views,t):''),line:''}
 }
 // The application has already explained why nothing was drafted.
 if(reply.notes?.length)return {said:all.filter(s=>asks(s)||!claims(s,request)).join(' '),line:''}
 // After a refusal the model is told to return just its question.
 if(asked&&!stance&&all.length&&asks(all.at(-1)))stance='ask'
 const declared=stance==='talk'||stance==='no'||stance==='ask'&&questions.length>0,question=request.includes('?')
 const unchanged=open?t('Niczego nie zmieniłem.','Nothing was changed.'):t('W planie nic się nie zmieniło.','Nothing changed in your plan.')
 // A report may stand only next to saved data that the model has really seen in
 // this turn, and only in a conversation about it. The application then adds what
 // the plan holds. A question of the person alone is no evidence.
 const seen=s=>{const own=content(s);return facts.some(f=>content(f).some(w=>own.some(v=>kin(v,w))))}
 const about=question||stance==='talk',bad=statements.filter(s=>claims(s,request)),loose=bad.filter(s=>!about||!seen(s))
 if(loose.length)return {said:all.filter(s=>!loose.includes(s)).join(' '),line:t('Nie przygotowałem jeszcze szkicu tej zmiany.','I have not drafted this change yet.'),retry:true}
 if(bad.length)return {said:text,line:planFacts(bad.join(' '),plan,t)||unchanged}
 if(declared||game||data){
  // Marked as talk, but made of the words of the request alone.
  return {said:text,line:!game&&!data&&statements.some(s=>!seen(s)&&content(s).length>1&&repeats(s,request,.6))?unchanged:''}
 }
 if(question)return {said:text,line:statements.some(s=>!seen(s)&&repeats(s,request))?unchanged:''}
 // "It is gone, anything else?" reports first and asks afterwards.
 if(!statements.length)return {said:text,line:questions.some(s=>s.includes(',')&&repeats(s.slice(0,s.lastIndexOf(',')),request))?unchanged:''}
 // An answer that ends with a question waits for the person, so it costs no retry.
 return {said:text,line:unchanged,retry:!asks(all.at(-1))&&statements.some(s=>repeats(s,request))}
}
