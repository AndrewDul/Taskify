import {clean} from './memory.ts'

// Compare inflected forms without a dictionary. Short words need a closer
// match, and numbers must be equal, so "January 29" never matches "January 23".
export function kin(a:string,b:string){
 if(a===b)return true
 if(/\d/.test(a)||/\d/.test(b)||a.length<3||b.length<3)return false
 const short=Math.min(a.length,b.length)
 let same=0
 while(same<short&&a[same]===b[same])same++
 return short>=5?same>=Math.max(4,short-2)&&Math.abs(a.length-b.length)<=4:same>=short-1&&same>=3&&Math.abs(a.length-b.length)<=2
}
export const wordsOf=(text:string)=>clean(text).match(/[\p{L}\p{N}]+/gu)||[]
// Every word of the shorter phrase must have a counterpart. Used only to offer
// a reviewed target, never to change or remove something directly.
export function alike(query:string,title:string){
 const wanted=wordsOf(query),found=wordsOf(title)
 return !!wanted.length&&wanted.every(w=>found.some(f=>kin(w,f)))
}
// Codes, numbers and contacts are recognised by their shape, not by words around
// them. Dates, times, years and short numbers such as "room 214" stay readable.
export function maskCodes(text:string){
 return text.replace(/https?:\/\/\S+|www\.\S+/gi,'[link]').replace(/\S+@\S+\.\p{L}{2,}/gu,'[contact]')
  .replace(/\d{4}-\d{2}-\d{2}|\d{1,2}[./]\d{1,2}[./]\d{4}|\d{1,2}:\d{2}|\+?\d(?:[ -]?\d){3,}[#*]?/g,part=>
   /^\d{4}-\d{2}-\d{2}$|^\d{1,2}[./]\d{1,2}[./]\d{4}$|^\d{1,2}:\d{2}$|^(?:19|20)\d{2}$/.test(part)?part:'[number]')
}
