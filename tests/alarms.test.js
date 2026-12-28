import {test} from 'node:test'
import assert from 'node:assert/strict'
import {collect,update,nextWake,isQuiet,applyAction,buildToastXml} from '../desktop/alarms.cjs'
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
test('勿擾時段靜音且暫停追提醒，週末可全日勿擾',()=>{
 const friNight=+new Date(2026,11,18,22,0)
 const satNoon=+new Date(2026,11,19,12,0)
 const monWork=+new Date(2026,11,21,10,0)
 const base={enabled:true,quiet:{enabled:true,start:'18:30',end:'08:30',weekends:true},tasks:[{id:'n1',name:'追提醒',times:[friNight-3600000],nag:true,ack:false,done:false}],sent:{}}
 assert.equal(isQuiet(base,friNight),true)
 assert.equal(isQuiet(base,satNoon),true)
 assert.equal(isQuiet(base,monWork),false)
 assert.equal(collect(base,friNight).alerts.length,0)
 const wake=nextWake(base,friNight)
 assert.ok(wake>3600000)
 const normal={...base,tasks:[{id:'n2',name:'單次',times:[friNight],done:false}]}
 const alerts=collect(normal,friNight).alerts
 assert.equal(alerts.length,1)
 assert.equal(alerts[0].silent,true)
})
test('晨間摘要每天只發送一次，且週末勿擾時跳過',()=>{
 const mon9=+new Date(2026,11,21,9,5)
 const sat9=+new Date(2026,11,19,9,5)
 const data={enabled:true,quiet:{enabled:true,start:'18:30',end:'08:30',weekends:true},morning:{enabled:true,time:'09:00'},tasks:[{id:'t1',name:'待處理',times:[mon9-60000],done:false}],sent:{}}
 assert.equal(collect(data,sat9).alerts.some(a=>a.stage===0),false)
 const first=collect(data,mon9)
 assert.equal(first.alerts.filter(a=>a.stage===0).length,1)
 const second=collect({...data,sent:first.sent},mon9+60000)
 assert.equal(second.alerts.filter(a=>a.stage===0).length,0)
})
test('applyAction 支援背景延後 15 分、完成與工作日重複，buildToastXml 正確跳脫',()=>{
 const fri=+new Date(2026,11,18,16,0)
 const data={enabled:true,tasks:[{id:'w1',name:'週報 <Q4>',times:[fri],cycle:'workday',done:false}],sent:{}}
 const snoozed=applyAction(data,'snooze15','w1',fri)
 assert.equal(snoozed.tasks[0].later,fri+15*60000)
 assert.equal(snoozed.tasks[0].ack,true)
 const completed=applyAction(data,'done','w1',fri)
 assert.equal(completed.tasks.length,2)
 assert.equal(new Date(completed.tasks[0].times[0]).getDay(),1)
 assert.equal(completed.tasks[1].done,true)
 const xml=buildToastXml({title:'日序 & 提醒',body:'<重要> "Q4"',taskId:'w1',sound:false})
 assert.match(xml,/&amp;/)
 assert.match(xml,/&lt;重要&gt;/)
 assert.match(xml,/silent="true"/)
 assert.match(xml,/op=snooze15/)
 assert.match(xml,/op=done/)
})
test('90 simulated days of 3 stages with hourly restarts and no duplicate delivery',()=>{
 const day=86400000
 const tasks=Array.from({length:90},(_,i)=>({...task,id:'day'+i,times:[8,12,17].map(h=>day*i+h*3600000)}))
 let data={tasks,enabled:true,sent:{}}
 const seen=new Set()
 for(let i=0;i<90*24;i++){
  const now=i*3600000
  const {alerts,sent}=collect(data,now)
  data=JSON.parse(JSON.stringify({...data,sent}))
  for(const a of alerts){
   assert.equal(a.time,now)
   seen.add(a.id+'-'+a.stage)
  }
  assert.equal(collect(data,now).alerts.length,0)
 }
 assert.equal(seen.size,270)
})

test('English tray notifications preserve task names, delivery keys and actions',()=>{
 const now=+new Date(2026,9,5,9,1)
 const data={enabled:true,tasks:[{...task,times:[now]}],morning:{enabled:true,time:'09:00'},wrapup:{enabled:true,time:'09:00'}}
 const zh=collect(data,now)
 const en=collect(data,now,true)
 assert.deepEqual(en.sent,zh.sent)
 assert.equal(en.alerts.find(a=>a.id==='a').name,'會議')
 assert.match(en.alerts.find(a=>a.id==='summary').name,/Morning brief/)
 assert.match(en.alerts.find(a=>a.id==='wrapup').name,/Wrap up/)
 const toast=buildToastXml({title:'Daylist',body:'會議',taskId:'a',sound:true,english:true})
 assert.match(toast,/Snooze 15 min/)
 assert.match(toast,/Mark complete/)
 assert.match(toast,/會議/)
})
