import {test} from 'node:test'
import assert from 'node:assert/strict'
import {toggle,alerts,quickParse,roll} from '../public/workflow.js'
import {collect,update} from '../desktop/alarms.cjs'
test('語音範例辨認明天、負責人和三個時間',()=>{
 const r=quickParse('明天下午三點前請 Kevin 確認 BMC firmware 問題，早上九點先提醒我，中午再追蹤一次。',+new Date(2026,0,31,20))
 assert.equal(r.owner,'Kevin')
 assert.deepEqual(r.times.map(x=>new Date(x).getHours()),[9,12,15])
 assert.equal(new Date(r.times[0]).getDate(),1)
})
test('月底重複保留 31 日，完成後清除下期子任務狀態',()=>{
 const base=+new Date(2027,0,31,9)
 const tasks=[{id:'jan',cycle:'month',steps:[{name:'驗證',done:true}],times:[base-60000,base]}]
 toggle(tasks,tasks[0],base,'feb')
 assert.equal(new Date(tasks[0].times[1]).getDate(),28)
 assert.equal(tasks[0].steps[0].done,false)
 assert.equal(tasks[1].steps[0].done,true)
 toggle(tasks,tasks[0],base,'mar')
 assert.equal(new Date(tasks[0].times[1]).getDate(),31)
 assert.equal(tasks[0].times[1]-tasks[0].times[0],60000)
 assert.equal(new Date(roll(base,'custom',2)).getDate(),2)
})
test('持續提醒可確認，延後提醒獨立於追蹤',()=>{
 const t={id:'one',name:'meeting',times:[10000],nag:true,follow:900000}
 const data={enabled:true,tasks:[t]}
 assert.deepEqual(alerts([t],60000).map(j=>j.due),[610000,900000])
 const first=collect(data,10000)
 const second=collect({...data,sent:first.sent},610000)
 assert.equal(second.alerts.length,1)
 const after=update({...data,sent:second.sent},{enabled:true,tasks:[{...t,ack:true,later:700000}]},620000)
 assert.equal(collect(after,620000).alerts.length,0)
 assert.deepEqual(collect(after,900000).alerts.map(a=>a.stage),[4,5])
})
