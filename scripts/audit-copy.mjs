// Inventory hard-coded interface text and dialogue candidates for human review.
// Only tracked source directories are scanned. No runtime data or conversations.
import ts from 'typescript'
import {mkdirSync,readdirSync,readFileSync,writeFileSync} from 'node:fs'
import {languages} from '../shared/languages.ts'
import assert from 'node:assert/strict'

const entries=[]
for(const dir of ['src','shared','server']){
 for(const name of readdirSync(dir).filter(n=>/\.(tsx?|mjs)$/.test(n))){
  const path=dir+'/'+name
  const file=ts.createSourceFile(path,readFileSync(path,'utf8'),ts.ScriptTarget.Latest,true)
  function visit(node){
   const jsx=ts.isJsxText(node)
   if(jsx||ts.isStringLiteralLike(node)||ts.isTemplateHead(node)||ts.isTemplateMiddleOrTemplateTail(node)){
    const value=node.text.trim()
    const prop=ts.isJsxAttribute(node.parent)?node.parent.name.getText(file):''
    const label=['title','aria-label','placeholder','alt'].includes(prop)
    if(value&&/\p{L}/u.test(value)&&(jsx||label||!prop&&/[\p{L}]{2,} [\p{L}]{2,}/u.test(value))){
     assert.ok(!value.includes('\uFFFD'),path+' contains broken text')
     const line=file.getLineAndCharacterOfPosition(node.getStart(file)).line+1
     entries.push({path,line,type:jsx?'visible':label?'label':'candidate',value})
    }
   }
   ts.forEachChild(node,visit)
  }
  visit(file)
 }
}
const totals=Object.fromEntries(['visible','label','candidate'].map(k=>[k,entries.filter(e=>e.type===k).length]))
mkdirSync('artifacts',{recursive:true})
writeFileSync('artifacts/copy-audit.json',JSON.stringify({totals,entries},null,1))
console.log('Language packs',languages.length,'files with text',new Set(entries.map(e=>e.path)).size,totals)
