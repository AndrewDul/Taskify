// Optional offline reference for the browser planner. Install ortools in an isolated Python.
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {blank,empty} from '../shared/planner.ts'
import {catchUp} from '../shared/continuity.ts'

const day='2030-02-05'
const samples=[]
for(const a of [30,45,60,90,120])for(const b of [30,60,90,120,150])for(const c of [0,30,45,60]){
 const durations=[a,b,c].filter(Boolean)
 const items=durations.map((duration,i)=>({...blank('Task','2030-02-03'),duration,title:'Sample '+i}))
 const result=catchUp('Reschedule overdue tasks tomorrow 9-11, 16-17',{...empty(),items},new Date('2030-02-04T06:00'))
 const rows=result.change?.items||[]
 if(rows.length){
  assert.equal(rows.length,items.length)
  const spans=rows.map(i=>({at:Number(i.time.slice(0,2))*60+Number(i.time.slice(3)),duration:i.duration})).sort((a,b)=>a.at-b.at)
  for(const [i,r] of spans.entries()){
   assert.equal(rows[i].date,day)
   assert.ok(r.at>=540&&r.at+r.duration<=660||r.at>=960&&r.at+r.duration<=1020)
   if(i)assert.ok(r.at>=spans[i-1].at+spans[i-1].duration+10)
  }
 }
 samples.push({durations,fit:!!rows.length})
}
const code=`
import sys,json
from ortools.sat.python import cp_model
output=[]
for durations in json.load(sys.stdin):
    model=cp_model.CpModel()
    intervals=[]
    for i,d in enumerate(durations):
        domains=[[s,e-d] for s,e in [(540,660),(960,1020)] if s+d<=e]
        if not domains:
            output.append(False)
            break
        start=model.new_int_var_from_domain(cp_model.Domain.from_intervals(domains),str(i))
        intervals.append(model.new_fixed_size_interval_var(start,d+10,str(i)))
    else:
        model.add_no_overlap(intervals)
        solver=cp_model.CpSolver()
        solver.parameters.num_workers=1
        status=solver.solve(model)
        assert status in (cp_model.OPTIMAL,cp_model.INFEASIBLE)
        output.append(status==cp_model.OPTIMAL)
print(json.dumps(output))
`
const ref=spawnSync(process.argv[2]||'python',['-I','-c',code],{input:JSON.stringify(samples.map(s=>s.durations)),encoding:'utf8'})
assert.equal(ref.status,0,ref.stderr)
const answers=JSON.parse(ref.stdout)
console.log('Windows compared',samples.length,'feasible',answers.filter(Boolean).length,'disagreements',samples.filter((s,i)=>s.fit!==answers[i]))
