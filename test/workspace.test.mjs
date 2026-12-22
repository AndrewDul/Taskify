import {test} from 'node:test'
import assert from 'node:assert/strict'
import {sample,planSchema} from '../shared/planner.ts'
import {approve} from '../shared/tasky.ts'
import {layoutOf,workspaceCommand,preset} from '../shared/workspace.ts'
import {detectLanguage} from '../shared/languages.ts'
import {guide} from '../shared/control.ts'
test('areas keep stable group links through rename and release groups on removal',()=>{
 let p=sample()
 const run=text=>{p=planSchema.parse(approve(p,workspaceCommand(text,p).change))}
 run('Dodaj sferę Hobby')
 run('Dodaj podgrupę Gitara w sferze Hobby')
 const area=p.layout.areas.at(-1)
 run('Zmień nazwę sfery Hobby na Muzyka')
 assert.equal(p.layout.spaces.find(s=>s.name==='Gitara').area,area.key)
 assert.equal(guide('Otwórz Muzyka',p).action.target,area.key)
 assert.equal(detectLanguage('Przenieś sferę Muzyka na pozycję 1','en-GB').code,'pl-PL')
 run('Przenieś sferę Muzyka na pozycję 1')
 assert.equal(p.layout.areas[0].key,area.key)
 assert.equal(workspaceCommand('Move area Muzyka to position 0',p).change,undefined)
 run('Usuń sferę Muzyka')
 assert.ok(p.groups.includes('Gitara'))
 assert.equal(p.layout.spaces.find(s=>s.name==='Gitara').area,'')
 run('Dodaj podgrupę Python w nauce')
 assert.equal(p.layout.spaces[0].kind,'Study')
 assert.ok(guide('Jak włączyć jasny motyw?',p).ask)
 assert.equal(guide('Tasky ustaw jasny theme',p).action.target,'pearl')
 assert.equal(guide('Gdzie zmienić budżet?',p).action.target,'Monthly budget')
})
test('a learner can hide Finance and a business can add meetings without losing data',()=>{
 const p=sample()
 const a=workspaceCommand('Jestem uczniem',p)
 assert.ok(layoutOf(p).sections.includes('Finance'))
 const school=planSchema.parse(approve(p,a.change))
 assert.ok(!school.layout.sections.includes('Finance'))
 assert.deepEqual(school.items,p.items)
 const business=planSchema.parse(approve(school,preset(school,'Business')))
 assert.equal(layoutOf(business).spaces.find(s=>s.name==='Meetings').kind,'Event')
 assert.ok(business.layout.sections.includes('Finance'))
 assert.deepEqual(business.items,p.items)
 assert.deepEqual(approve(business,preset(business,'Business')).groups,business.groups)
})
test('chat can create, hide and rename a custom space and migrate existing entries',()=>{
 const p=sample()
 const create=workspaceCommand('Dodaj sekcję Warsztat na spotkania',p)
 const next=approve(p,create.change)
 assert.equal(layoutOf(next).spaces[0].kind,'Event')
 assert.equal(layoutOf(next).spaces[0].name,'Warsztat')
 const hidden=approve(next,workspaceCommand('Ukryj finanse',next).change)
 assert.ok(!layoutOf(hidden).sections.includes('Finance'))
 const renamed=approve(hidden,workspaceCommand('Rename group Work to Clients',hidden).change)
 assert.equal(renamed.items.filter(i=>i.group==='Clients').length,p.items.filter(i=>i.group==='Work').length)
 assert.ok(!renamed.groups.includes('Work'))
 assert.ok(planSchema.safeParse(renamed).success)
 assert.equal(workspaceCommand('Rename group Clients to Home',renamed).change,undefined)
})
