// Reads why the provider did not answer. The codes come from
// https://developers.cloudflare.com/workers-ai/platform/errors/ (24 December 2026).
// "origin" says whose fault it is, "next" what a run may do about it.
//   wait   the allowance of the day is used up, nothing can be sent before midnight UTC
//   again  the provider is busy, one more try after a pause is fair
//   stop   a person has to look at it
const kinds={
 'daily allowance used up':['infrastructure','wait'],'out of capacity':['infrastructure','again'],'too many requests, cause unknown':['infrastructure','stop'],
 'timeout':['infrastructure','again'],'no connection':['infrastructure','stop'],'fault of the provider':['infrastructure','stop'],'answer without content':['infrastructure','stop'],
 'account or model not allowed':['infrastructure','stop'],'model not available':['infrastructure','stop'],'request not accepted':['application','stop'],'unknown refusal':['infrastructure','stop']
}
// 4006 is not in the table. The real service sent it on 24 December 2026 with the
// text of 3036, through the endpoint for native tools.
const codes={3036:'daily allowance used up',4006:'daily allowance used up',3040:'out of capacity',3007:'timeout',3008:'timeout',3023:'account or model not allowed',3041:'account or model not allowed',5016:'account or model not allowed',5018:'account or model not allowed',5035:'account or model not allowed',
 3042:'model not available',5007:'model not available',5028:'model not available',3003:'request not accepted',3006:'request not accepted',5004:'request not accepted',5005:'request not accepted',5019:'request not accepted'}
const byStatus=s=>s===429?'too many requests, cause unknown':[401,403].includes(s)?'account or model not allowed':[404,410].includes(s)?'model not available':s===408?'timeout':[400,405,413,422].includes(s)?'request not accepted':s>=500?'fault of the provider':'unknown refusal'
// Nothing that names an account, a key or a person is kept.
export const clean=text=>String(text??'').replace(/[a-f0-9]{32,}/gi,'[id]').replace(/\b(Bearer|token|key)\b[\s:="']*[\w.\-]{12,}/gi,'$1 [hidden]').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g,'[address]').replace(/\b[\w-]{36,}\b/g,'[id]').replace(/\s+/g,' ').trim().slice(0,300)
// The header holds seconds or a date.
export function retryAfter(value,now=Date.now()){
 if(value==null||!String(value).trim())return
 if(/^\s*\d+(\.\d+)?\s*$/.test(value))return Math.ceil(Number(value))
 const at=Date.parse(value)
 return Number.isFinite(at)?Math.max(0,Math.ceil((at-now)/1000)):undefined
}
const result=(kind,rest)=>({kind,origin:kinds[kind][0],next:kinds[kind][1],...rest})
// The native interface lists errors, the compatible one has a single object, and
// a gateway writes the code into the text.
function details(text){
 let data
 try{data=JSON.parse(text)}catch{return {message:clean(text)}}
 const first=[data?.errors,data?.error,data?.result?.error,data?.messages].flat().find(Boolean)??data,message=typeof first==='string'?first:first?.message??first?.detail??''
 const found=[first?.code,first?.internal_code,data?.code,String(message).match(/\b(?:AiError|AiGatewayError|InferenceUpstreamError|code)\D{0,12}(\d{4})\b/i)?.[1],String(message).match(/^\s*(\d{4})\s*:/)?.[1]].map(Number).find(n=>Number.isInteger(n)&&n>=1000)
 return {code:found,message:clean(message||(typeof first==='object'?first?.type:''))}
}
export async function readFailure(response,now){
 const {code,message}=details(await response.clone().text().catch(()=>'')),wait=retryAfter(response.headers.get('retry-after'),now)
 // The text of the two important refusals is documented, in case the code is left out.
 const said=/daily free allocation/i.test(message)?'daily allowance used up':/capacity temporarily exceeded/i.test(message)?'out of capacity':undefined
 return result(codes[code]||said||byStatus(response.status),{status:response.status,...code?{code}:{},...message?{message}:{},...wait===undefined?{}:{retryAfter:wait}})
}
export const readException=error=>result(/Timeout|Abort/i.test(error?.name)?'timeout':'no connection',{status:0,message:clean(error?.cause?.code||error?.name)})
export const withoutContent=response=>result('answer without content',{status:response.status})
