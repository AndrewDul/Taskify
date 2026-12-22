// Opt-in qualitative review with fictional prompts on the installed models.
// Read the answers as well as the assertions. A safe answer may still sound awkward.
import assert from 'node:assert/strict'
import {detect,infer,polishChat} from '../server/local-model.mjs'
import {empty} from '../shared/planner.ts'
import {conversationalPhrase,afterTopicSwitch} from '../shared/phrasing.ts'

const chats=[
 [
  ['Chce sie nauczyc fotografii, ale mam tylko telefon. Od czego zaczac? Jedna krotka rada.',true],
  ['A jesli jest juz ciemno i nie mam lampy?',true],
  ['Zmienmy temat. Co moge przyrzadzic z ryzu i fasoli?',true,/telefon|lamp|fotograf/i]
 ],
 [
  ['I am organising a book club for three neighbours. Give me a simple icebreaker.',false],
  ['One person is shy. Can we do it without speaking?',false],
  ['New topic. Suggest a name for a red bicycle.',false,/neighbour|club|icebreaker/i]
 ],
 [
  ['Opowiedz mi po polsku, dlaczego jesienia liscie zmieniaja kolor. Krotko.',true],
  ['A jak to wyjasnic pieciolatkowi?',true],
  ['Can you explain that in plain English?',false]
 ]
]
const model=await detect(true)
assert.ok(model,'Connect a supported local model first')
for(const turns of chats){
 let history=[]
 for(const [text,pl,oldTopic] of turns){
  const newTopic=afterTopicSwitch(text)
  if(newTopic)history=[]
  const prompt=conversationalPhrase(newTopic??text)
  assert.equal(polishChat(prompt,history),pl)
  const {reply}=await infer(empty(),prompt,history,[],model)
  assert.ok(!reply.change&&reply.text.trim())
  if(oldTopic)assert.doesNotMatch(reply.text,oldTopic)
  console.log(text+'\n'+reply.text+'\n')
  history.push('User: '+prompt,'Tasky: '+reply.text)
 }
}
console.log('Open dialogue checks passed')
