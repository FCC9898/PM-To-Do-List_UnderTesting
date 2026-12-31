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
   p.setDefaultTimeout(4000)
   const url='http://127.0.0.1:'+server.address().port
   await p.goto(url)
   const switchTo=lang=>p.selectOption('#language',lang)
   const text=selector=>p.locator(selector).innerText()
   const data=()=>p.evaluate(()=>localStorage.daylist)
   await p.waitForSelector('#views button',{state:'attached'})
   await p.fill('#task','工作 · 今天 <完成>')
   await p.click('#time')
   for(let i=0;i<3;i++)await p.fill('#r'+i,'2099-01-0'+(i+1)+'T09:00')
   await p.click('#actions .primary')
   await switchTo('en')
   assert.equal(await p.inputValue('#task'),'工作 · 今天 <完成>')
   assert.match(await text('#alarm'),/3 reminders/)
   await p.click('#quick .primary')
   const before=await data()
   assert.equal(JSON.parse(before).tasks[0].times.length,3)
   assert.equal(await text('#title'),'All tasks')
   assert.equal(await text('.info strong'),'工作 · 今天 <完成>')
   const theme=()=>p.getAttribute('html','data-theme')
   const pickMode=mode=>p.locator('[data-mode="'+mode+'"]').evaluate(el=>el.click())
   await p.emulateMedia({colorScheme:'light'})
   await p.click('#themeBtn')
   assert.equal(await theme(),'dark')
   await p.reload()
   await p.waitForSelector('.task')
   assert.equal(await theme(),'dark')
   assert.match(await p.locator('.hero').evaluate(el=>getComputedStyle(el).backgroundImage),/moonlake/)
   if(process.env.DAYLIST_PREVIEW)await p.screenshot({path:process.env.DAYLIST_PREVIEW+'-'+engine.name()+'.png'})
   await pickMode('light')
   await p.emulateMedia({colorScheme:'dark'})
   assert.equal(await theme(),'light')
   await pickMode('auto')
   await p.waitForSelector('html[data-theme="dark"]')
   assert.equal(await theme(),'dark')
   await p.emulateMedia({colorScheme:'light'})
   await p.waitForSelector('html[data-theme="light"]')
   assert.equal(await data(),before)
   await p.fill('#task','Draft')
   await switchTo('zh-Hant')
   assert.equal(await text('#title'),'全部待辦')
   assert.equal(await p.inputValue('#task'),'Draft')
   await switchTo('en')
   assert.equal(await data(),before)
   await p.reload()
   await p.waitForSelector('.task')
   assert.equal(await p.inputValue('#language'),'en')
   assert.equal(await p.getAttribute('html','lang'),'en')
   assert.equal(await p.getAttribute('#task','placeholder'),'Add a task…')
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   const click=sel=>p.locator(sel).first().evaluate(el=>el.click())
   await click('.info')
   assert.equal(await p.inputValue('#name'),'工作 · 今天 <完成>')
   assert.equal(await text('#modalTitle'),'Edit task')
   assert.equal(await p.inputValue('#r2'),'2099-01-03T09:00')
   await click('#close')
   await click('#pm')
   for(const tab of ['今日','催辦','決策','戰情','甘特圖','績效','設定']){
    await click('[data-pm="'+tab+'"]')
    assert.doesNotMatch(await text('.pmNav'),/[一-鿿]/u)
   }
   await click('#close')
   await click('#buddy')
   for(const tab of ['角色','裝備','每日','徽章','冒險','辦公室']){
    await click('[data-pet-tab="'+tab+'"]')
    assert.doesNotMatch(await text('#fields'),/[一-鿿]/u)
   }
   await click('#close')
   await click('.importLink')
   assert.match(await p.inputValue('#office details textarea'),/^Review this Outlook thread/)
   await click('#leave')
   await switchTo('zh-Hant')
   assert.equal(await data(),before)
   const custom=JSON.parse(before)
   custom.lists[0].name='今天'
   custom.templates=['工作','重要']
   await p.evaluate(s=>{localStorage.daylist=JSON.stringify(s)},custom)
   await p.reload()
   await p.waitForSelector('.task')
   await switchTo('en')
   assert.equal(await text('#chosen'),'今天')
   assert.deepEqual(await p.locator('#chips button').allTextContents(),custom.templates)
   assert.deepEqual(JSON.parse(await data()),custom)
   assert.deepEqual(errors,[])
   console.log(engine.name(),'language switch, reminders and companion tabs passed')
  }finally{await browser.close()}
 }
}finally{server.close()}
