import test from 'node:test'
import assert from 'node:assert/strict'
import {growth,toggle} from '../public/workflow.js'
test('level, rewards and uncapped progress',()=>{
 assert.deepEqual(growth(0),{level:1,xp:0,stage:0,remaining:3})
 assert.deepEqual(growth(2),{level:1,xp:20,stage:0,remaining:1})
 assert.deepEqual([3,6,9,12].map(n=>growth(n).stage),[1,2,3,3])
 assert.equal(growth(300).level,101)
})
test('restoring and completing a task again cannot farm XP',()=>{
 const t={id:'a',done:false,times:[]}
 const tasks=[{done:true},{done:true},t]
 for(const level of [2,1,2]){
  toggle(tasks,t,Date.now(),'next')
  assert.equal(growth(tasks.filter(x=>x.done).length).level,level)
 }
})
import {journey} from '../public/workflow.js'
test('daily goals reset at local midnight while historical unlocks survive',()=>{
 const tasks=['a','b','a'].map(list=>({done:true,list,completed:+new Date(2026,11,31,23,58)}))
 const before=journey(tasks,+new Date(2026,11,31,23,59))
 const after=journey(tasks,+new Date(2027,0,1))
 assert.deepEqual(before.quests.map(q=>q[2]),[3,3,2])
 assert.deepEqual(after.quests.map(q=>q[2]),[0,0,0])
 assert.deepEqual(after.gear.filter(g=>g[2]).map(g=>g[0]),['scarf','bow','leaf'])
 tasks[1].done=false
 assert.deepEqual(journey(tasks,+new Date(2027,0,1)).gear.filter(g=>g[2]),[])
})
test('distinct days, both evolution thresholds and undated legacy completions',()=>{
 const tasks=Array.from({length:24},(_,i)=>({done:true,completed:+new Date(2026,1,1+i%7),list:'a'}))
 const at=n=>journey(tasks.slice(0,n),+new Date(2026,2,1))
 assert.deepEqual([11,12,23,24].map(n=>at(n).form),[0,1,1,2])
 assert.equal(at(6).gear[5][2],false)
 assert.equal(at(7).gear[5][2],true)
 assert.equal(journey([{done:true}]).quests[0][2],0)
})
