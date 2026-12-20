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
const base='http://127.0.0.1:'+server.address().port
try{
 for(const engine of [chromium,webkit]){
  const browser=await engine.launch()
  try{
   const p=await browser.newPage()
   p.setDefaultTimeout(4000)
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   await p.addInitScript(()=>{
    window.daylistDesktop={
     load:()=>({data:null,autoStart:false}),
     save:d=>{window.saved=structuredClone(d);return ''},
     onSync:fn=>window.sendSync=fn,
     appendTask:text=>{window.added=text;return window.retry?'':'儲存失敗'},
     closeQuick:()=>window.didClose=true
    }
   })
   await p.goto(base)
   await p.fill('#task','old')
   await p.press('#task','Enter')
   await p.click('.task .info')
   await p.fill('#name','new')
   await p.evaluate(()=>{
    const next=structuredClone(window.saved)
    next.tasks.push({...next.tasks[0],id:'second',name:'another'})
    window.sendSync(next)
   })
   await p.click('#actions .primary')
   assert.deepEqual(await p.evaluate(()=>window.saved.tasks.map(t=>t.name)),['new','another'])
   await p.locator('.task .info').first().click()
   await p.fill('#name','unsaved')
   await p.evaluate(()=>{
    const next=structuredClone(window.saved)
    next.tasks[0].name='external'
    window.sendSync(next)
   })
   await p.click('#actions .primary')
   assert.match(await p.innerText('#error'),/其他視窗/)
   assert.equal(await p.inputValue('#name'),'unsaved')
   await p.click('#close')
   await p.evaluate(()=>{
    const next=structuredClone(window.saved)
    next.tasks=Array.from({length:10000},(_,i)=>({...next.tasks[0],id:String(i),name:'Task '+i}))
    window.sendSync(next)
   })
   assert.equal(await p.locator('.task').count(),100)
   await p.click('.taskPager button:last-child')
   assert.equal(await p.locator('.task strong').first().innerText(),'Task 100')
   await p.click('#searchBtn')
   await p.fill('#search','Task 9999')
   assert.equal(await p.locator('.task strong').first().innerText(),'Task 9999')
   await p.goto(base+'/quick.html')
   await p.fill('#quickbarInput','QA test')
   await p.press('#quickbarInput','Enter')
   assert.equal(await p.innerText('#quickError'),'儲存失敗')
   assert.equal(await p.evaluate(()=>!!window.didClose),false)
   await p.reload()
   assert.equal(await p.inputValue('#quickbarInput'),'QA test')
   await p.evaluate(()=>window.retry=true)
   await p.press('#quickbarInput','Enter')
   assert.equal(await p.evaluate(()=>window.didClose),true)
   assert.equal(await p.inputValue('#quickbarInput'),'')
   assert.deepEqual(errors,[])
   console.log(engine.name(),'sync, conflict, 10k tasks, quick retry passed')
  }finally{await browser.close()}
 }
}finally{server.close()}
