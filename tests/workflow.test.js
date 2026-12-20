import {test} from 'node:test'
import assert from 'node:assert/strict'
import {toggle,alerts,quickParse,roll,readBackup,todayAt,nextWorkday,nextMonday,ownerGroups,projectGroups,ownerDigest,deferTask,pruneTrash,buildReport,rank,recordSlip,projectHealth,projectSummaryText,lookahead,parseMeetingNotes} from '../public/workflow.js'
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
test('quickParse 支援兩點、12 點邊界，並避免誤抓比例與 email',()=>{
 const base=+new Date(2026,0,31,8,0,0,0)
 assert.deepEqual(quickParse('下午兩點開會',base).times.map(x=>new Date(x).getHours()),[14])
 const midnight=quickParse('晚上12點交報告',base).times.map(x=>new Date(x))
 assert.equal(midnight.length,1)
 assert.equal(midnight[0].getHours(),0)
 assert.equal(midnight[0].getDate(),1)
 const morning12=quickParse('明天早上12點',base).times.map(x=>new Date(x))
 assert.equal(morning12[0].getHours(),0)
 assert.equal(morning12[0].getDate(),1)
 const pm0=quickParse('明天下午0點',base).times.map(x=>new Date(x))
 assert.equal(pm0[0].getHours(),0)
 const noisy=quickParse('比例 1:2 請看 a@example.com',base)
 assert.equal(noisy.times.length,0)
 assert.equal(noisy.owner,undefined)
})
test('readBackup 拒絕空白任務名稱與異常 steps',()=>{
 const listId='00000000-0000-0000-0000-000000000001'
 const taskId='00000000-0000-0000-0000-000000000002'
 const base={lists:[{id:listId,name:'工作',color:'#107867'}],templates:[],bundles:[],presets:[],tasks:[{id:taskId,list:listId,name:'   ',done:false,times:[]}]}
 assert.throws(()=>readBackup(base))
 const badStep={...base,tasks:[{...base.tasks[0],name:'OK',steps:[{name:'x',done:'yes'}]}]}
 assert.throws(()=>readBackup(badStep))
})
test('工作日重複與智慧延後時間計算（週五跳到週一）',()=>{
 const fri=+new Date(2026,11,18,16,30)
 const sat=+new Date(2026,11,19,10,0)
 assert.equal(new Date(roll(fri,'workday')).getDay(),1)
 assert.equal(new Date(roll(sat,'workday')).getDay(),1)
 const nw=new Date(nextWorkday(fri,9,0))
 assert.equal(nw.getDay(),1)
 assert.equal(nw.getHours(),9)
 assert.equal(new Date(nextMonday(sat,9,0)).getDay(),1)
 assert.equal(new Date(todayAt(fri,17,0)).getHours(),17)
 assert.equal(quickParse('每個工作日檢查日誌',fri).cycle,'workday')
})
test('負責人/專案彙整與中英文合併催信',()=>{
 const now=+new Date(2026,11,20,10,0)
 const tasks=[
  {id:'1',name:'收集 Log',owner:'Kevin',project:'BMC',waiting:true,since:now-3*86400000,times:[now-60000],done:false},
  {id:'2',name:'確認測試結果',owner:'kevin',project:'BMC',waiting:false,times:[],done:false,nextStep:'寄信確認'},
  {id:'3',name:'已完成',owner:'Kevin',done:true,times:[]}
 ]
 const og=ownerGroups(tasks,now)
 assert.equal(og.length,1)
 assert.equal(og[0].tasks.length,2)
 assert.equal(og[0].waiting,1)
 assert.equal(og[0].overdue,1)
 assert.equal(projectGroups(tasks)[0].tasks.length,2)
 const digest=ownerDigest(tasks,'Kevin',now)
 assert.match(digest,/整理以下 2 項/)
 assert.match(digest,/收集 Log/)
 assert.match(digest,/確認測試結果/)
 assert.match(digest,/Hi Kevin/)
})
test('deferTask 平移提醒階段、pruneTrash 過濾逾期、buildReport 支援篩選與格式',()=>{
 const base=+new Date(2026,11,20,9,0)
 const target=+new Date(2026,11,21,9,0)
 const t={id:'a',list:'w',name:'報告',project:'P1',times:[base-3600000,base],deadline:base,follow:base-1000,ack:true,done:false}
 deferTask(t,target)
 assert.equal(t.times[1],target)
 assert.equal(t.times[0],target-3600000)
 assert.equal(t.deadline,target)
 assert.equal(t.follow,target)
 assert.equal(t.ack,false)
 const trash=pruneTrash([{task:{id:'old'},deletedAt:base-8*86400000},{task:{id:'new'},deletedAt:base}],base)
 assert.deepEqual(trash.map(x=>x.task.id),['new'])
 const tasks=[
  {id:'1',list:'w',name:'工作任務',project:'P1',owner:'Amy',done:true,completed:base,times:[]},
  {id:'2',list:'p',name:'個人任務',done:false,times:[]}
 ]
 assert.match(buildReport(tasks,{listId:'w',format:'markdown',now:base}).text,/### 本週完成/)
 assert.doesNotMatch(buildReport(tasks,{listId:'w',format:'markdown',now:base}).text,/個人任務/)
 assert.match(buildReport(tasks,{listId:'w',format:'table',now:base}).text,/\| 狀態 \| 專案 \|/)
})
test('readBackup 相容新欄位 link、theme、quiet、morning 與 trash',()=>{
 const listId='00000000-0000-0000-0000-000000000001'
 const taskId='00000000-0000-0000-0000-000000000002'
 const now=Date.now()
 const raw={
  lists:[{id:listId,name:'工作',color:'#107867'}],
  templates:[],bundles:[],presets:[],
  theme:'dark',
  quiet:{enabled:true,start:'18:30',end:'08:30',weekends:true},
  morning:{enabled:true,time:'09:00'},
  trash:[{task:{id:taskId,list:listId,name:'可復原',done:false,times:[]},deletedAt:now}],
  tasks:[{id:taskId,list:listId,name:'有連結',link:'https://example.com',done:false,times:[]}]
 }
 const parsed=readBackup(JSON.parse(JSON.stringify(raw)))
 assert.equal(parsed.theme,'dark')
 assert.equal(parsed.quiet.enabled,true)
 assert.equal(parsed.morning.time,'09:00')
 assert.equal(parsed.trash.length,1)
 assert.equal(parsed.tasks[0].link,'https://example.com')
})
test('PM 健康度 RAG、卡關優先排序、延期次數追蹤與升級催信',()=>{
 const now=+new Date(2026,11,20,10,0)
 const tasks=[
  {id:'1',name:'卡關項',project:'Alpha',owner:'Kevin',blocked:true,blockerNote:'缺料',done:false,times:[],slips:0},
  {id:'2',name:'已等待四天',project:'Beta',owner:'Amy',waiting:true,since:now-4*86400000,done:false,times:[]},
  {id:'3',name:'健康項',project:'Gamma',owner:'Bob',done:false,times:[now+10*86400000]},
  {id:'4',name:'完成項',project:'Alpha',done:true,times:[]}
 ]
 assert.ok(rank(tasks[0],now)>rank(tasks[1],now))
 const health=projectHealth(tasks,now)
 assert.deepEqual(health.map(h=>[h.project,h.rag]),[['Alpha','red'],['Beta','amber'],['Gamma','green']])
 assert.match(projectSummaryText(tasks,'Alpha',now),/紅燈 \/ Red/)
 assert.match(projectSummaryText(tasks,'Alpha',now),/缺料/)
 const t={id:'s1',name:'交付',deadline:now,times:[now],done:false}
 assert.equal(recordSlip(t,now,now+86400000,'等規格',now),true)
 assert.equal(t.slips,1)
 assert.match(t.history[0].note,/等規格/)
 deferTask(t,now+3*86400000,'批次順延',now)
 assert.equal(t.slips,2)
 const escMail=ownerDigest([tasks[0]],'Kevin',now,{escalate:true})
 assert.match(escMail,/升級追蹤 \/ Escalation/)
 assert.match(escMail,/BLOCKED: 缺料/)
})
test('14 天交期時間軸與多行會議筆記快速拆解',()=>{
 const now=+new Date(2026,11,20,10,0)
 const tasks=[
  {id:'late1',name:'逾期',done:false,times:[now-3600000]},
  {id:'d1',name:'交件',done:false,times:[now+2*86400000]},
  {id:'d2',name:'太遠',done:false,times:[now+20*86400000]}
 ]
 const view=lookahead(tasks,14,now)
 assert.equal(view.overdueItems.length,1)
 assert.equal(view.days.length,14)
 assert.equal(view.days[2].items.length,1)
 const notes=parseMeetingNotes('- [BMC] 明天下午兩點前請 Kevin 確認 Log\n2. 【Power】重要：確認樣機',now)
 assert.equal(notes.length,2)
 assert.equal(notes[0].project,'BMC')
 assert.equal(notes[0].owner,'Kevin')
 assert.equal(notes[0].times.length,1)
 assert.equal(notes[1].project,'Power')
 assert.equal(notes[1].high,true)
})
test('readBackup 支援 blocked、blockerNote 與 slips 欄位',()=>{
 const listId='00000000-0000-0000-0000-000000000001'
 const taskId='00000000-0000-0000-0000-000000000002'
 const raw={lists:[{id:listId,name:'工作',color:'#107867'}],templates:[],bundles:[],presets:[],
  tasks:[{id:taskId,list:listId,name:'阻擋中',done:false,times:[],blocked:true,blockerNote:'等客戶',slips:2}]}
 const parsed=readBackup(raw)
 assert.equal(parsed.tasks[0].blocked,true)
 assert.equal(parsed.tasks[0].slips,2)
})
