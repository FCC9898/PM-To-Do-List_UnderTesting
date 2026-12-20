import test from 'node:test'
import assert from 'node:assert/strict'
import {followLevel} from '../public/pm.js'
import {collect,nextWake,update} from '../desktop/alarms.cjs'
test('configurable follow-up thresholds',()=>{
 assert.equal(followLevel(3),'再次催辦')
 assert.equal(followLevel(7),'建議通知主管')
 assert.equal(followLevel(3,[4,5,6,7]),'等待中')
})
test('wrap-up notification runs once even when settings saved',()=>{
 const now=+new Date(2026,4,4,17,29)
 const data={enabled:true,wrapup:{enabled:true,time:'17:30'},tasks:[]}
 assert.equal(nextWake(data,now),60000)
 const {sent,alerts}=collect(data,now+60000)
 assert.equal(alerts[0].id,'wrapup')
 assert.equal(collect(update({...data,sent},data,now+70000),now+70000).alerts.length,0)
})
import {risk,timeline} from '../public/portfolio.js'
test('project risk counts each condition once, excluding closed tasks',()=>{
 const t={high:true,deadline:1,times:[],blocked:true,slips:2}
 assert.equal(risk([t,t,{...t,done:true}],100).score,75)
 assert.equal(risk([{...t,done:true}],100).score,0)
})
test('two-week gantt includes last day with start clipped',()=>{
 const date=i=>+new Date(2026,1,i,9)
 assert.deepEqual(timeline({created:date(0),deadline:date(14)},date(1)),{first:0,length:14})
 assert.equal(timeline({deadline:date(15)},date(1)),null)
})
import {metrics} from '../public/results.js'
test('annual and monthly metrics only use completed tasks with actual dates',()=>{
 const now=+new Date(2026,3,1)
 const tasks=[{done:true,completed:now,deadline:now},{done:true,completed:now-1,deadline:now-2},{done:true,completed:now},{done:true},{done:true,completed:+new Date(2025,0,1)}]
 assert.equal(metrics(tasks,2026,0,now).rate,'50%')
 assert.equal(metrics(tasks,2026,4,now).rate,'100%')
 assert.equal(metrics(tasks,2026,4,now).done.length,2)
})
import {wallet,furnish} from '../public/room.js'
test('room items are charged once and scenes are mutually exclusive',()=>{
 const room=furnish(undefined,20,'space')
 assert.equal(wallet(room,20).coins,100)
 const forest=furnish(room,20,'forest')
 assert.deepEqual(forest.display,['forest'])
 assert.equal(wallet(furnish(forest,20,'space'),20).coins,40)
 assert.equal(wallet(forest,0).coins,0)
 assert.equal(furnish(forest,0,'fish'),forest)
})
import {adventure} from '../public/adventure.js'
test('weekly steps use highest weight and one project bonus, roll over Monday',()=>{
 const now=+new Date(2026,4,4,9)
 const tasks=[1,2,3].map(i=>({id:i,project:'abc',done:true,blocked:true,high:true,completed:now-86400000}))
 const a=adventure(tasks,now)
 assert.equal(a.previous,20)
 assert.equal(a.steps,0)
 assert.equal(a.best,20)
 assert.equal(a.closed,1)
 tasks[0].done=false
 assert.equal(adventure(tasks,now).previous,10)
})
import {cleanDays} from '../public/adventure.js'
import {readBackup} from '../public/workflow.js'
test('weekday badge skips weekends, blocks late deadlines',()=>{
 const now=+new Date(2026,4,4,9)
 const tasks=[{created:now-20*86400000,deadline:now+1}]
 assert.equal(cleanDays(tasks,now),7)
 assert.equal(cleanDays([...tasks,{deadline:+new Date(2026,4,1)}],now),0)
})
test('PM data and furnishings survive JSON restore without changing enterprise settings',()=>{
 const input={enterprise:false,pm:{decisions:[{id:crypto.randomUUID(),title:'調整',project:'QA'}],rules:[1,2,4,5]},room:{owned:['fish'],display:['fish']},lists:[{id:crypto.randomUUID(),name:'QA',color:'#112233'}],tasks:[],bundles:[],templates:[],presets:[]}
 const backup=readBackup(JSON.parse(JSON.stringify(input)))
 assert.deepEqual(backup.room,input.room)
 assert.deepEqual(backup.pm,input.pm)
 assert.equal(backup.enterprise,undefined)
 assert.throws(()=>readBackup({...input,pm:{rules:[1,1,0,4]}}))
})
