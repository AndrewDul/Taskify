import {gzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'

const cache=new Map()
// Cache compressed immutable build assets only. Account and API replies never enter this path.
export function staticAsset(file,media,accept=''){
 const hashed=/[/\\]assets[/\\][\w-]+-[\w-]{8}\.(?:js|css)$/.test(file)
 const headers={'Content-Type':media,'Cache-Control':hashed?'public, max-age=31536000, immutable':'no-cache'}
 if(hashed){
  headers.Vary='Accept-Encoding'
  const gzip=accept.split(',').some(part=>/^\s*gzip\s*(?:;\s*q\s*=\s*(?:1(?:\.0+)?|0\.\d*[1-9]\d*))?\s*$/i.test(part))
  if(gzip){
   if(!cache.has(file)){
    const data=gzipSync(readFileSync(file))
    if(cache.size>=12)cache.clear()
    cache.set(file,data)
   }
   headers['Content-Encoding']='gzip'
   return {headers,data:cache.get(file)}
  }
 }
 return {headers,data:readFileSync(file)}
}
