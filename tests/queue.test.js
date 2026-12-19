import {test} from 'node:test'
import assert from 'node:assert/strict'
import {queue} from '../queue.js'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
const sub={endpoint:'https://web.push.apple.com/example',keys:{auth:'a'.repeat(22),p256dh:'a'.repeat(87)}}
const jobs=[1,2,3].map(n=>({tag:'task-'+n,due:n*60000,body:'買牛奶 · 第 '+n+' 階段'}))
test('三階段依序送達，重新啟動後金鑰與排程保留',async()=>{
 const dir=mkdtempSync(tmpdir()+'/daylist-')
 const file=dir+'/test.db',sent=[]
 const send=async(s,p)=>sent.push(JSON.parse(p).body)
 let q=queue(file,send)
 const key=q.publicKey
 q.update({sub,jobs},0)
 await q.tick(59999)
 assert.equal(sent.length,0)
 await q.tick(60000)
 q.close()
 q=queue(file,send)
 assert.equal(q.publicKey,key)
 for(const n of [1,2,3]){
  await q.tick(n*60000)
  assert.deepEqual(sent,jobs.slice(0,n).map(j=>j.body))
 }
 q.close()
 rmSync(dir,{recursive:true})
})
test('修改取代舊排程，完成及刪除取消剩餘提醒，錯誤輸入回滾',async()=>{
 const sent=[],q=queue(':memory:',async(s,p)=>sent.push(JSON.parse(p).tag))
 q.update({sub,jobs},0)
 q.update({sub,jobs:jobs.slice(1)},0)
 assert.throws(()=>q.update({sub,jobs:[jobs[0],jobs[0]]},0))
 await q.tick(120000)
 q.update({sub,jobs:[]},120001)
 await q.tick(190000)
 assert.deepEqual(sent,['task-2'])
 assert.throws(()=>q.update({sub:{...sub,endpoint:'https://example.org'},jobs},0))
 q.close()
})
test('暫時性失敗重試，失效訂閱停止推送',async()=>{
 let n=0
 const q=queue(':memory:',async()=>{throw {statusCode:++n===1?503:410}})
 q.update({sub,jobs:[jobs[0],jobs[2]]},0)
 for(const t of [60000,65000,120000,190000])await q.tick(t)
 assert.equal(n,2)
 q.close()
})
test('網頁持續提醒每十分鐘重排，取消後停止',async()=>{
 let n=0
 const q=queue(':memory:',async()=>{n++})
 q.update({sub,jobs:[{...jobs[0],repeat:true}]},0)
 await q.tick(60000);await q.tick(659999)
 assert.equal(n,1)
 await q.tick(660000)
 assert.equal(n,2)
 q.update({sub,jobs:[]},700000)
 await q.tick(1260000)
 assert.equal(n,2)
 q.close()
})
test('nextWake 無工作回傳 null，且全過期工作不留存裝置紀錄',async()=>{
 const q=queue(':memory:',async()=>{})
 assert.equal(q.nextWake(0),null)
 q.update({sub,jobs:[{tag:'old',due:100,body:'past'}]},500)
 assert.equal(q.nextWake(500),null)
 q.update({sub,jobs:[{tag:'soon',due:5000,body:'hi'}]},1000)
 assert.equal(q.nextWake(1000),4000)
 q.close()
})
