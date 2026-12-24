import {requestAI,requestTools} from '../cloud.mjs'
import {readAnswer} from '../answer.mjs'
import {TurnError} from '../turn.mjs'
import {takeWishes} from '../coverage.mjs'
import {listGuide,listRead,listRetry} from '../guide.mjs'

// The present format: one JSON list with the message, the wishes and the actions.
export const list={
 name:'list',retry:listRetry,read:listRead,requests:3,
 guide:({today,tomorrow,strict})=>listGuide(today,tomorrow,strict),
 async ask(config,{guide,input}){
  const result=await requestAI(config,{input:JSON.stringify(input),instructions:guide,reasoning:{effort:'low'},max_output_tokens:3200})
  return {...result,requests:1}
 },
 answer:(result,options)=>takeWishes(readAnswer(result.text,options))
}
// The same format through the endpoint that native tools need. It shows how much of
// a difference comes from the endpoint and not from the format.
export const listChat={...list,name:'list-chat',
 async ask(config,{guide,input}){
  const result=await requestTools(config,{messages:[{role:'system',content:guide},{role:'user',content:JSON.stringify(input)}],reasoning_effort:'low',max_tokens:3200})
  return {...result,requests:1}
 },
 answer(result,options){
  if(result.finish==='length')throw new TurnError('cut')
  return list.answer(result,options)
 }
}
