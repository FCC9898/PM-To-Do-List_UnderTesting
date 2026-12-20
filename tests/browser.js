import {chromium,webkit} from 'playwright'
import assert from 'node:assert/strict'
for(const engine of [chromium,webkit]){
 console.log(engine.name())
 const browser=await engine.launch()
try{
 for(const width of [1280,390,320]){
  const page=await browser.newPage({viewport:{width,height:820}})
  page.setDefaultTimeout(3500)
  const errors=[]
  page.on('pageerror',e=>{console.log(e);errors.push(e)})
  page.on('dialog',d=>d.accept())
  await page.addInitScript(()=>{
   window.SpeechRecognition=class {
    start(){this.onresult({results:[[{transcript:'語音測試'}]]});this.onend()}
   }
  })
  const requests=[]
  if(width===390){
   await page.addInitScript(()=>{
    Object.defineProperty(window,'Notification',{value:{permission:'granted',requestPermission:async()=>'granted'},configurable:true})
    if(!window.PushManager)window.PushManager=class{}
    const subscription={endpoint:'https://web.push.apple.com/simulation',keys:{auth:'a'.repeat(22),p256dh:'b'.repeat(87)},unsubscribe:async()=>true}
    Object.defineProperty(ServiceWorkerRegistration.prototype,'pushManager',{get:()=>({subscribe:async()=>subscription,getSubscription:async()=>subscription})})
    ServiceWorkerRegistration.prototype.showNotification=async()=>{}
   })
   await page.exposeFunction('recordSchedule',payload=>requests.push(payload))
   await page.addInitScript(()=>{
    const original=window.fetch
    window.fetch=async(url,opts)=>{
     if(url!=='/schedule')return original(url,opts)
     await window.recordSchedule(JSON.parse(opts.body))
     return new Response('ok')
    }
   })
  }
  await page.goto(process.env.DAYLIST_TEST_URL||'http://127.0.0.1:3000')
  const click=s=>page.locator(s).first().click()
  const fill=(s,v)=>page.fill(s,v)
  await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true))
  await page.screenshot({path:'/private/tmp/day'+width+'.png'})
  if(width===390){
   await click('header [data-action=notify]')
   await click('#actions .primary')
   await page.waitForSelector('dialog',{state:'hidden'})
  }
  await click('#voice')
  assert.equal(await page.inputValue('#task'),'語音測試')
  await fill('#task','測試待辦')
  await click('#time')
  await fill('#r0','2099-01-01T12:01')
  await fill('#r1','2099-01-01T12:00')
  await click('#actions .primary')
  assert.match(await page.innerText('#error'),/晚於/)
  for(let i=0;i<3;i++)await fill('#r'+i,'2099-01-01T12:0'+i)
  await click('#actions .primary')
  await click('#quick .primary')
  if(width===390){
   await page.waitForTimeout(200)
   assert.equal(requests.at(-1).jobs.length,3)
   await click('.tick')
   await page.waitForTimeout(200)
   assert.equal(requests.at(-1).jobs.length,0)
   await click('#menu')
   await click('[data-view=done]')
   await click('.tick')
   await click('#menu')
   await click('[data-view=all]')
  }
  await click('#chips button')
  await page.reload()
  assert.match(await page.innerText('#tasks'),/3 階段/)
  await click('[data-action="templates"]')
  await fill('#newName','散步')
  await click('#actions .primary')
  await click('#chips button:last-child')
  await click('#pick')
  await click('#fields [data-action=lists]')
  await fill('#newName','旅行')
  await click('#actions .primary')
  await click('#pick')
  await click('#fields [data-pick]:nth-child(4)')
  await fill('#task','買機票')
  await click('#quick .primary')
  await page.evaluate(()=>document.querySelector('#toast').hidden=true)
  await page.screenshot({path:'/private/tmp/added'+width+'.png',fullPage:true})
  assert.equal(await page.evaluate(()=>document.body.scrollWidth),width)
  await click('.info')
  await fill('#name','買車票')
  await click('#actions .primary')
  await click('.tick')
  if(width<901)await click('#menu')
  await click('[data-view="done"]')
  assert.match(await page.innerText('#tasks'),/買車票/)
  await click('.info')
  await click('[data-action=delete]')
  assert.equal(await page.locator('.task').count(),0)
  await page.context().setOffline(true)
  await page.reload()
  await page.waitForSelector('#chips button')
  assert.deepEqual(errors,[])
  console.log(width,'passed')
  await page.close()
 }
}finally{await browser.close()}
}
const browser=await chromium.launch()
try{
 const page=await browser.newPage()
 page.setDefaultTimeout(3500)
 await page.addInitScript(()=>{
  window.daylistDesktop={
   load:()=>({data:JSON.parse(localStorage.getItem('desktop')),autoStart:true}),
   save:data=>{localStorage.setItem('desktop',JSON.stringify(data));return ''},
   test:sound=>{window.tested=sound}
  }
 })
 await page.goto(process.env.DAYLIST_TEST_URL||'http://127.0.0.1:3000')
 await page.click('header [data-action=notify]')
 for(const key of ['enabled','sound','autoStart'])assert(await page.isChecked('#'+key))
 await page.click('#sound')
 await page.click('#testAlert')
 assert.equal(await page.evaluate(()=>window.tested),false)
 await page.click('#actions .primary')
 await page.fill('#task','離線工作')
 await page.click('#quick .primary')
 await page.reload()
 await page.waitForSelector('.task')
 assert.match(await page.innerText('#tasks'),/離線工作/)
 await page.click('header [data-action=notify]')
 assert.equal(await page.isChecked('#sound'),false)
 console.log('Desktop settings, test alert and persistence passed (mock IPC)')
}finally{await browser.close()}
