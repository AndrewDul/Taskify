import {spawnSync} from 'node:child_process'
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {modelInput,decode,instructions,sensitiveText} from '../shared/tasky.ts'

export const model='@cf/openai/gpt-oss-120b'
export const profileName='workers-ai.dpapi'
const accountId=/^[a-f0-9]{32}$/i
function valid(config){
 return config?.free===true&&accountId.test(config.account)&&typeof config.token==='string'&&config.token.length>0&&!/\s/.test(config.token)
}
// Only for the local Windows launcher. Secrets never become command-line arguments.
function protect(input,operation){
 if(process.platform!=='win32')throw Error('This profile requires Windows.')
 const exe=join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe')
 const script="$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Security; "+
  "$bytes=[Convert]::FromBase64String([Console]::In.ReadToEnd()); "+
  "$result=[System.Security.Cryptography.ProtectedData]::"+operation+"($bytes,$null,[System.Security.Cryptography.DataProtectionScope]::CurrentUser); "+
  "[Console]::Out.Write([Convert]::ToBase64String($result))"
 const r=spawnSync(exe,['-NoLogo','-NonInteractive','-NoProfile','-Command',script],{input:input.toString('base64'),windowsHide:true,timeout:10000})
 if(r.status!==0||!r.stdout?.length)throw Error('Could not access the Windows profile.')
 return Buffer.from(r.stdout.toString(),'base64')
}
export function saveCloudProfile(folder,config){
 if(!valid(config)||config.token.length<20||config.token.length>512)throw Error('Check the Workers AI credentials.')
 const sealed=protect(Buffer.from(JSON.stringify(config)),'Protect')
 mkdirSync(folder,{recursive:true,mode:0o700})
 writeFileSync(join(folder,profileName),sealed,{flag:'wx',mode:0o600})
}
export function getCloudConfig(folder,env=process.env){
 const config={account:env.CF_ACCOUNT,token:env.CF_TOKEN,free:env.CF_FREE_ONLY==='yes'}
 if(env.CF_TOKEN||env.CF_ACCOUNT||env.CF_FREE_ONLY||env.TASKIFY_TEST==='yes')return valid(config)?config:null
 const file=join(folder,profileName)
 if(process.platform!=='win32'||!existsSync(file))return null
 try{
  const local=JSON.parse(protect(readFileSync(file),'Unprotect').toString())
  return valid(local)?local:null
 }catch{console.warn('Could not load the Taskify AI profile. Using local commands.');return null}
}
export async function requestAI(config,body){
 if(!valid(config))throw Error('Cloud AI is off.')
 const response=await fetch('https://api.cloudflare.com/client/v4/accounts/'+config.account+'/ai/v1/responses',{
  method:'POST',redirect:'error',signal:AbortSignal.timeout(45000),
  headers:{Authorization:'Bearer '+config.token,'Content-Type':'application/json'},
  body:JSON.stringify({model,stream:false,...body})
 })
 if(!response.ok)throw Error('Workers AI HTTP '+response.status)
 const data=await response.json()
 const result=data.result||data
 if(result.status==='incomplete'||result.error||data.success===false)throw Error('Incomplete model response.')
 const text=result.output_text||result.output?.filter(part=>part.type==='message')
  .flatMap(part=>part.content||[]).filter(part=>part.type==='output_text').map(part=>part.text).join('')
 if(!text?.trim())throw Error('Empty model response.')
 return {text,tokens:Number(result.usage?.total_tokens)||0,inputTokens:Number(result.usage?.input_tokens)||0}
}
// The second endpoint, for native tools. Used only by the experimental format.
export async function requestTools(config,body){
 if(!valid(config))throw Error('Cloud AI is off.')
 const response=await fetch('https://api.cloudflare.com/client/v4/accounts/'+config.account+'/ai/v1/chat/completions',{
  method:'POST',redirect:'error',signal:AbortSignal.timeout(45000),
  headers:{Authorization:'Bearer '+config.token,'Content-Type':'application/json'},
  body:JSON.stringify({model,stream:false,...body})
 })
 if(!response.ok)throw Error('Workers AI HTTP '+response.status)
 const data=await response.json(),result=data.result||data,choice=result.choices?.[0]
 if(data.success===false||result.error||!choice?.message)throw Error('Incomplete model response.')
 const usage=result.usage||{},input=Number(usage.prompt_tokens)||0
 return {text:typeof choice.message.content==='string'?choice.message.content:'',calls:Array.isArray(choice.message.tool_calls)?choice.message.tool_calls:[],finish:String(choice.finish_reason||''),
  tokens:Number(usage.total_tokens)||input+(Number(usage.completion_tokens)||0),inputTokens:input}
}
export const cloudInstructions=instructions+'\nUse the recent conversation in order. Follow corrections. Keep all proposals tentative. Respond directly with the requested JSON. Reasoning: low.'
export async function cloudReply(config,plan,prompt,history){
 if(!prompt?.trim()||sensitiveText(prompt))throw Error('Use local commands.')
 const input=modelInput(plan,prompt,history)
 const result=await requestAI(config,{instructions:cloudInstructions,input,max_output_tokens:2600})
 return {reply:decode(result.text,prompt,plan),tokens:result.tokens}
}
