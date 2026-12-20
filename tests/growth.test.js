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
test('long-term streak, active days, milestones and PM achievements unlock matching gear',()=>{
 const base=+new Date(2026,0,1,10,0)
 const make=(n,opts={})=>Array.from({length:n},(_,i)=>({done:true,completed:base+i*86400000,list:'w',...opts(i)}))
 const tasks=make(60,i=>({high:i<10,project:i<3?['BMC','Power','BIOS'][i]:''}))
 const info=journey(tasks,base+70*86400000)
 const unlockedGear=new Set(info.gear.filter(g=>g[2]).map(g=>g[0]))
 const unlockedBadges=new Set(info.badges.filter(b=>b[3]).map(b=>b[1]))
 for(const id of ['cape','hat','glasses','halo','phoenix','emerald','shield','banner'])assert.ok(unlockedGear.has(id),'missing '+id)
 assert.ok(!unlockedGear.has('wand'))
 assert.ok(!unlockedGear.has('galaxy'))
 for(const name of ['七日連擊','半月行者','月度常勝','六十堅持','三十連勝','五十里程','關鍵戰神','專案統帥'])assert.ok(unlockedBadges.has(name),'missing '+name)
 assert.equal(info.stats.bestStreak,60)
 assert.equal(info.stats.days,60)
 assert.equal(info.stats.highDone,10)
 assert.equal(info.stats.projects,3)
 // Milestone 100 and 200
 const big=Array.from({length:200},(_,i)=>({done:true,completed:base+Math.floor(i/4)*86400000,list:'w'}))
 const bigGear=new Set(journey(big,base+60*86400000).gear.filter(g=>g[2]).map(g=>g[0]))
 assert.ok(bigGear.has('wand'))
 assert.ok(bigGear.has('galaxy'))
 // Revoking tasks re-locks achievement and prop
 tasks[0].done=false;tasks[1].done=false
 const after=journey(tasks,base+70*86400000)
 assert.equal(after.gear.find(g=>g[0]==='banner')[2],false)
 assert.equal(after.gear.find(g=>g[0]==='shield')[2],false)
})
