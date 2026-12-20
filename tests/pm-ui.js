import {chromium,webkit} from 'playwright'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
const server=createServer(async(req,res)=>{
 const f=req.url==='/'?'index.html':req.url.slice(1)
 if(!/^[\w.-]+$/.test(f))return res.writeHead(404).end()
 try{
 const data=await readFile('public/'+f)
 res.setHeader('Content-Type',({js:'text/javascript',css:'text/css',html:'text/html',svg:'image/svg+xml'})[f.split('.').pop()]||'application/octet-stream')
 res.end(data)
 }catch{res.writeHead(404).end()}
})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
try{
 for(const engine of [chromium,webkit]){
  const browser=await engine.launch()
  try{
   const p=await browser.newPage({viewport:{width:engine===webkit?360:1240,height:920}})
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   p.setDefaultTimeout(4500)
   p.on('dialog',d=>d.accept())
   await p.addInitScript(()=>{
    const now=Date.now()
    if(localStorage.daylist)return
    const tasks=Array.from({length:28},(_,i)=>({id:crypto.randomUUID(),name:'驗證項目 '+i,project:i<16?'BMC':'EVT',list:'work',times:[],created:now-50000,deadline:now+86400000,done:i>3,completed:i>3?now:null,blocked:i===0,waiting:i===1,since:now-6*86400000,owner:'Alex'}))
    localStorage.daylist=JSON.stringify({tasks,lists:[{name:'工作',id:'work',color:'#00aa55'}],templates:[]})
   })
   await p.goto('http://127.0.0.1:'+server.address().port)
   const pm=key=>p.click('[data-pm="'+key+'"]')
   await p.click('#pm')
   await pm('催辦')
   await pm('draft0')
   assert.match(await p.inputValue('#pmDraft'),/Escalation/)
   await pm('back')
   await pm('log0')
   await pm('決策')
   await pm('new')
   await p.fill('#pmproject','EVT')
   await p.fill('#pmtitle','調整測試時程')
   await p.fill('#pmnext','確認日期')
   await p.check('#pmFollow')
   await p.click('#actions .primary')
   await p.waitForSelector('[data-pm=edit0]')
   await pm('戰情')
   await p.waitForSelector('.risk')
   if(process.env.PREVIEW)await p.locator('dialog[open]').screenshot({path:'/private/tmp/pm-'+engine.name()+'.png'})
   await pm('甘特圖')
   assert.equal(await p.locator('.gLabel').count(),4)
   await pm('績效')
   await pm('lang')
   assert.match(await p.inputValue('#perfText'),/Completed  24/)
   const [download]=await Promise.all([p.waitForEvent('download'),pm('book')])
   assert.ok((await readFile(await download.path())).length>500)
   await p.click('#close')
   await p.click('#buddy')
   await p.click('[data-pet-tab=辦公室]')
   for(const id of ['plant','screen','coffee','space','fish'])await p.click('[data-buy='+id+']')
   if(process.env.PREVIEW)await p.locator('dialog[open]').screenshot({path:'/private/tmp/shop-'+engine.name()+'.png'})
   await p.click('[data-pet-tab=冒險]')
   assert.match(await p.innerText('#fields'),/已抵達/)
   await p.click('[data-pet-tab=裝備]')
   await p.click('[data-gear=sailor]')
   await p.reload()
   await p.waitForSelector('#buddy .fox')
   assert.match(await p.innerText('#buddy'),/航海帽/)
   const state=await p.evaluate(()=>JSON.parse(localStorage.daylist))
   assert.equal(state.room.owned.length,5)
   assert.equal(state.pm.decisions.length,1)
   assert.equal(state.tasks[0].name,'確認日期')
   assert.deepEqual(errors,[])
   console.log(engine.name(),'PM, decisions, risk, Gantt, Excel, room and adventure passed')
  }finally{await browser.close()}
 }
}finally{server.close()}
