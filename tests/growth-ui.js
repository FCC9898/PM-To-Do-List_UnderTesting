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
 const p=await browser.newPage({viewport:{width:1140,height:800}})
 p.setDefaultTimeout(4000)
 p.on('pageerror',e=>console.error(e))
 await p.goto('http://127.0.0.1:'+server.address().port)
 await p.waitForSelector('#buddy .fox')
 for(let i=1;i<=9;i++){
  await p.fill('#task','任務 '+i)
  await p.press('#task','Enter')
  await p.click('.tick')
  assert.match(await p.innerText('#buddy'),new RegExp('Lv. '+(1+Math.floor(i/3))))
 }
 await p.reload()
 await p.waitForSelector('#buddy .fox')
 assert.match(await p.innerText('#buddy'),/皇冠/)
 for(const width of [1140,390,320]){
  await p.setViewportSize({width,height:800})
  if(process.env.PREVIEW)await p.locator('.hero').screenshot({path:'/private/tmp/fox'+width+'.png'})
  assert.ok(await p.evaluate(()=>document.querySelector('#buddy').getBoundingClientRect().left>document.querySelector('h1').getBoundingClientRect().right))
 }
 await p.click('#buddy')
 await p.waitForSelector('.milestones')
 if(process.env.PREVIEW)await p.locator('.buddies').screenshot({path:'/private/tmp/buddies-small.png'})
 for(const [id,name] of Object.entries({cat:'小貓',panda:'熊貓',fox:'小狐',bunny:'小兔'})){
  await p.click('[data-buddy="'+id+'"]')
  await p.reload()
  await p.waitForSelector('#buddy .fox')
  assert.ok((await p.innerText('#buddy')).includes('皇冠'+name))
  await p.click('#buddy')
  assert.equal(await p.getAttribute('[aria-pressed=true]','data-buddy'),id)
 }
 await p.click('#close')
 await p.setViewportSize({width:1140,height:800})
 await p.click('[data-view="done"]')
 await p.locator('.tick').first().click()
 assert.match(await p.innerText('#buddy'),/20 \/ 30 XP/)
 await p.click('#buddy')
 assert.match(await p.innerText('.portrait'),/星徽小兔/)
 if(process.env.PREVIEW)await p.locator('dialog[open]').screenshot({path:'/private/tmp/buddies.png'})
 console.log(engine.name(),'growth passed')
 }finally{await browser.close()}
 }
}finally{server.close()}
