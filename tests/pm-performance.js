// Run from the repo root. Synthetic records only, all requests handled in memory.
import {chromium} from 'playwright'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const n=Number(process.env.TASKS||3000)
const browser=await chromium.launch()
try{
 for(const version of ['v1.16.0','v1.21.0','current']){
  const page=await browser.newPage({serviceWorkers:'block'})
  const session=await page.context().newCDPSession(page)
  const out={version,n}
  await page.route('**/*',route=>{
   const name=new URL(route.request().url()).pathname.slice(1)||'index.html'
   if(!/^[\w.-]+$/.test(name))return route.abort()
   const type={html:'text/html',css:'text/css',js:'text/javascript',svg:'image/svg+xml',png:'image/png'}[name.split('.').pop()]
   if(!type)return route.abort()
   const f='public/'+name
   return route.fulfill({contentType:type,body:version==='current'?readFileSync(f):execFileSync('git',['show',version+':'+f])})
  })
  await page.addInitScript(n=>{
   const now=Date.now(),day=86400000
   const tasks=Array.from({length:n},(_,i)=>{
    const done=i%2===0,deadline=now+(i%12+1)*day
    return {id:'task-'+i,name:'驗證 '+i,project:'P'+(i%41),list:'work',created:now-60*day,done,completed:done?now-(i%31)*day:null,deadline,times:[deadline-7200000,deadline-3600000,deadline],blocked:i%5===0,waiting:i%3===0,since:now-8*day,owner:'Alex'+(i%17)}
   })
   localStorage.daylist=JSON.stringify({tasks,lists:[{id:'work',name:'工作',color:'#127561'}],templates:[]})
  },n)
  page.setDefaultTimeout(12000)
  await page.goto('http://127.0.0.1:39997/')
  await page.waitForSelector('.task')
  const memory=async key=>{
   await session.send('HeapProfiler.collectGarbage')
   const {usedSize}=await session.send('Runtime.getHeapUsage')
   out[key]=[+(usedSize/1048576).toFixed(2),await page.locator('*').count()]
  }
  const measure=async selector=>page.evaluate(sel=>{
   const begin=performance.now()
   document.querySelector(sel).click()
   void document.body.offsetHeight
   return +(performance.now()-begin).toFixed(1)
  },selector)
  await memory('home')
  out.searchMs=await page.evaluate(()=>{
   const box=document.querySelector('#search'),times=[]
   for(let i=0;i<12;i++){
    const begin=performance.now()
    box.value=i%2?'驗證 1':'驗證 2'
    box.dispatchEvent(new Event('input'))
    void document.body.offsetHeight
    times.push(performance.now()-begin)
   }
   return +times.slice(1).sort((a,b)=>a-b)[5].toFixed(2)
  })
  await memory('searched')
  out.buddyMs=await measure('#buddy')
  await measure('#close')
  if(version!=='v1.16.0'){
   out.todayMs=await measure('#pm')
   out.riskMs=await measure('[data-pm="戰情"]')
   await memory('risk')
   if(version==='current'&&n>=100){
    assert.equal(await page.locator('[data-risk] button').count(),0)
    await measure('[data-risk] summary')
    await page.waitForSelector('[data-risk] button')
    await measure('[data-risk] summary')
    await page.waitForSelector('[data-risk] button',{state:'detached'})
   }
   out.ganttMs=await measure('[data-pm="甘特圖"]')
   await memory('gantt')
   if(version==='current'&&n>=100){
    const first=()=>page.locator('.gLabel').first().textContent()
    const original=await first()
    await measure('[data-pm=next]')
    assert.notEqual(await first(),original)
    await measure('[data-pm=prev]')
    assert.equal(await first(),original)
   }
   await measure('#close')
   await page.waitForTimeout(100)
   await memory('closed')
   if(version==='current'){
    assert.ok(out.closed[1]<out.searched[1]+50)
    assert.ok(out.gantt[1]<out.searched[1]+500)
   }
  }
  console.log(JSON.stringify(out))
  await page.close()
 }
}finally{await browser.close()}
