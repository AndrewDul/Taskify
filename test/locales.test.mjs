import test from 'node:test'
import assert from 'node:assert/strict'
import pl from '../src/locales/pl.ts'
import {interfaceNames,uiLanguage,groupLabel,areaLabel,setUI,tr} from '../src/i18n.ts'

test('every language includes the complete interface catalogue and preserves custom names',async()=>{
 assert.equal(Object.keys(interfaceNames).length,15)
 for(const code of Object.keys(interfaceNames)){
  setUI(code)
  assert.equal(uiLanguage,code)
  const table=code==='en'?Object.fromEntries(Object.keys(pl).map(k=>[k,k])):
   (await import('../src/locales/'+(code==='zh-CN'?'zh':code)+'.ts')).default
  assert.deepEqual(Object.keys(table).sort(),Object.keys(pl).sort(),code)
  for(const [key,value] of Object.entries(table)){
   assert.ok(value.trim()&&!/[�\u0000]/.test(value),code+' '+key)
   assert.equal(tr(key),value,code+' '+key)
  }
  for(const label of ['Settings','Your day','Title','Save','Discard','Add','Language','Daily briefing']){
   if(code!=='en')assert.notEqual(tr(label),label,code+' '+label)
  }
  assert.equal(groupLabel('Calendar'),'Calendar')
  assert.equal(areaLabel({key:'Work',name:'Today'}),'Today')
  assert.equal(tr('toString'),'toString')
 }
})
test('unknown language selections leave the previous language in place',()=>{
 setUI('pl')
 for(const code of ['constructor','__proto__','zz',''])setUI(code)
 assert.equal(tr(' Save '),' Zapisz ')
 setUI('en')
 assert.equal(tr(' Save '),' Save ')
})
