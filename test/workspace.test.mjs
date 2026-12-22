import {test} from 'node:test'
import assert from 'node:assert/strict'
import {sample,planSchema} from '../shared/planner.ts'
import {approve} from '../shared/tasky.ts'
import {layoutOf,workspaceCommand,preset} from '../shared/workspace.ts'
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
