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
