import {test} from 'node:test'
import assert from 'node:assert/strict'
import {collect,update} from '../desktop/alarms.cjs'
const task={id:'a',name:'會議',times:[10000,20000,30000],done:false}
function setup(){return update(null,{tasks:[structuredClone(task)],enabled:true},0)}
test('桌面離線提醒依序執行，重新啟動不重複',()=>{
 let data=setup()
 for(const [now,want] of [[0,[]],[10000,[1]],[11000,[]],[20000,[2]],[30000,[3]],[30001,[]]]){
  const {alerts,sent}=collect(data,now)
  assert.deepEqual(alerts.map(x=>x.stage),want)
  data=JSON.parse(JSON.stringify({...data,sent}))
 }
})
test('睡眠補發有時限，完成及還原不追發',()=>{
 const data=setup()
 assert.deepEqual(collect(data,3620000).alerts.map(a=>a.stage),[3])
 const done=update(data,{tasks:[{...task,done:true}],enabled:true},5000)
 assert.equal(collect(done,25000).alerts.length,0)
 const restored=update(done,setup(),25000)
 assert.deepEqual(collect(restored,30000).alerts.map(a=>a.stage),[3])
})
test('停用、移除及改期均不會送出舊提醒',()=>{
 const data=setup()
 const silent=update(data,{...data,enabled:false},100)
 assert.equal(collect(silent,20000).alerts.length,0)
 assert.deepEqual(collect(update(silent,setup(),25000),30000).alerts.map(x=>x.stage),[3])
 assert.equal(collect({...data,tasks:[]},30000).alerts.length,0)
 const moved=update(data,{...data,tasks:[{...task,times:[null,null,40000]}]},300)
 assert.equal(collect(moved,30000).alerts.length,0)
 assert.equal(collect(moved,40000).alerts.length,1)
})
test('update 不污染原 sent，且重啟通知或還原 nag 任務不補發過期持續提醒',()=>{
 const base={id:'nag1',name:'急件',times:[10000],done:false,nag:true,ack:false}
 const before={enabled:false,tasks:[base],sent:{}}
 const beforeSnap=structuredClone(before.sent)
 const reenabled=update(before,{enabled:true,tasks:[base]},1210000)
 assert.deepEqual(before.sent,beforeSnap)
 assert.equal(collect(reenabled,1210000).alerts.length,0)
 assert.equal(collect(reenabled,1810000).alerts.length,1)
 const doneBefore={enabled:true,tasks:[{...base,done:true}],sent:{}}
 const restored=update(doneBefore,{enabled:true,tasks:[{...base,done:false}]},1210000)
 assert.equal(collect(restored,1210000).alerts.length,0)
})
