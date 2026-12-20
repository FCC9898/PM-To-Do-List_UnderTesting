// Compare identical synthetic data with the previous release in isolated tabs.
import {chromium} from 'playwright'
import {execFileSync} from 'node:child_process'
import {createRequire} from 'node:module'
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {performance} from 'node:perf_hooks'
const require=createRequire(import.meta.url)
const old=file=>execFileSync('git',['show','v1.15.0:'+file],{maxBuffer:5000000})
const temp=mkdtempSync(join(tmpdir(),'daylist-perf-'))
try{
 const file=join(temp,'old.cjs')
 writeFileSync(file,old('desktop/alarms.cjs'))
 const versions=[require(file),require('../desktop/alarms.cjs')]
 for(const n of [1000,5000,10000]){
  const data={enabled:true,tasks:Array.from({length:n},(_,i)=>({id:'task-'+i,times:[]}))}
  console.log('schedule update ms',n,versions.map(v=>{
   const samples=[]
   for(let i=0;i<12;i++){
    const start=performance.now()
    v.update(data,data,Date.now())
    if(i)samples.push(performance.now()-start)
   }
   return samples.sort((a,b)=>a-b)[5].toFixed(2)
  }))
 }
 const browser=await chromium.launch()
 try{
  for(const legacy of [true,false]){
   const page=await browser.newPage({serviceWorkers:'block'})
   await page.route('**/*',route=>{
    const name=new URL(route.request().url()).pathname.slice(1)||'index.html'
    if(!/^[\w.-]+$/.test(name))return route.abort()
    const type={html:'text/html',css:'text/css',js:'text/javascript',svg:'image/svg+xml',png:'image/png'}[name.split('.').pop()]
    if(!type)return route.abort()
    const file='public/'+name
    return route.fulfill({contentType:type,body:legacy?old(file):readFileSync(file)})
   })
   await page.addInitScript(()=>{
    const tasks=Array.from({length:3000},(_,i)=>({name:'Task '+i,id:'task-'+i,times:[],list:'work',done:false,created:Date.now()}))
    localStorage.setItem('daylist',JSON.stringify({tasks,lists:[{name:'Work',id:'work',color:'#00aa55'}],templates:[]}))
   })
   const session=await page.context().newCDPSession(page)
   await session.send('Performance.enable')
   await page.goto('http://127.0.0.1:39997/')
   await page.waitForSelector('.task')
   await session.send('HeapProfiler.collectGarbage')
   const {metrics}=await session.send('Performance.getMetrics')
   const m=Object.fromEntries(metrics.map(x=>[x.name,x.value]))
   console.log(legacy?'v1.15.0':'current',{rows:await page.locator('.task').count(),nodes:m.Nodes,jsHeapMiB:(m.JSHeapUsedSize/1048576).toFixed(2),scriptMs:Math.round(m.ScriptDuration*1000)})
   await page.close()
  }
 }finally{await browser.close()}
}finally{rmSync(temp,{recursive:true,force:true})}
