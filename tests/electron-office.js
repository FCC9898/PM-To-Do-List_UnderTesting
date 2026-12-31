import { _electron } from 'playwright'
import fs from 'node:fs'
import {createServer} from 'node:http'
import {execFileSync} from 'node:child_process'
import {createRequire} from 'node:module'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import {table,mail,sampleMsg,meeting} from './sample.js'
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'daylist-office-'))
const joined=f=>path.join(dir,f)
fs.cpSync('public',joined('public'),{recursive:true})
for(const name of ['store.cjs','upgrade.cjs','alarms.cjs','preload.cjs','package.json'])fs.copyFileSync('desktop/'+name,joined(name))
const upgrade=process.env.TEST_UPGRADE==='1'
const reminders=[1,2,3].map(i=>Date.now()+3600000*i)
if(upgrade){
 fs.writeFileSync(joined('old.cjs'),execFileSync('git',['show','v1.6.0:desktop/store.cjs']))
 const old=createRequire(import.meta.url)(joined('old.cjs')).openStore(dir)
 old.save({tasks:[{name:'舊版工作',id:'existing',list:'work',times:reminders,done:false,created:Date.now()}],lists:[{id:'work',name:'工作',color:'#abcdef'}],templates:['開會'],autoStart:false,enabled:true,sent:{}})
 old.close()
}
const src=fs.readFileSync('desktop/main.cjs','utf8')
 .replace('const id=',"app.setPath('userData',__dirname);app.setPath('appData',__dirname);const id=")
 .replace('return shell.writeShortcutLink(','return true || (')
 .replace('path.dirname(process.execPath)','__dirname')
 .replace('app.setLoginItemSettings(','void (')
 .replace("globalShortcut.register(","void (")
 .replace('tray=new Tray(icon)',"tray={on(){},setToolTip(){},setContextMenu(){}}")
 .replace('show:false','show:false,skipTaskbar:true').replace('win.show()','void 0')
fs.writeFileSync(joined('main.cjs'),src)
if(upgrade)execFileSync(process.env.ELECTRON_PATH,[joined('main.cjs'),'--user-data-dir='+dir,'--check-upgrade'],{timeout:15000})
if(upgrade){
 const file=joined('upgrade.digest')
 const baseline=fs.readFileSync(file)
 fs.writeFileSync(file,'mismatch')
 assert.throws(()=>execFileSync(process.env.ELECTRON_PATH,[joined('main.cjs'),'--user-data-dir='+dir,'--installed'],{timeout:15000}),e=>e.status===17)
 assert.equal(fs.existsSync(joined('started.ok')),false)
 assert.ok(fs.existsSync(joined('started.failed')))
 fs.writeFileSync(file,baseline)
}
const app=await _electron.launch({executablePath:process.env.ELECTRON_PATH,args:[joined('main.cjs'),'--user-data-dir='+dir,...(upgrade?['--installed']:[])],timeout:15000})
try{
 const page=await app.firstWindow()
 page.setDefaultTimeout(6000)
 page.on('pageerror',e=>console.log(e.message.slice(0,250)))
 page.on('console',m=>console.log(m.text().slice(0,160)))
 await page.waitForSelector('#chips button')
 if(upgrade){
  await page.waitForTimeout(250)
  assert.ok(fs.existsSync(joined('started.ok')))
  assert.deepEqual(await page.evaluate(()=>window.daylistDesktop.load().data.tasks[0].times),reminders)
  assert.equal(fs.readdirSync(joined('upgrade-backups')).length,1)
  assert.equal(await page.evaluate(()=>window.daylistDesktop.load().data.tasks[0].name),'舊版工作')
 }
 await page.locator('[data-mode=dark]').click()
 assert.equal(await page.getAttribute('html','data-theme'),'dark')
 assert.equal(await page.evaluate(()=>window.daylistDesktop.load().data.theme),'dark')
 await page.locator('[data-mode=auto]').click()
 await page.selectOption('#language','en')
 assert.equal(await page.locator('#title').textContent(),'All tasks')
 await page.waitForFunction(()=>document.documentElement.lang==='en')
 await page.evaluate(()=>window.daylistDesktop.load())
 assert.equal(fs.readFileSync(joined('interface-language'),'utf8'),'en')
 await page.selectOption('#language','zh-Hant')
 await page.evaluate(t=>Object.defineProperty(navigator,'clipboard',{value:{readText:async()=>t}}),table)
 await page.keyboard.press('Control+Shift+KeyV')
 await page.waitForSelector('#items article')
 assert.equal(await page.innerText('#count'),'2 / 3 已選')
 await page.click('#applyImport')
 await page.click('.importLink')
 const files=[['a.msg',sampleMsg()],['b.ics',meeting],['c.eml',mail]]
 await page.setInputFiles('#officeFiles',files.map(([name,b])=>({name,buffer:Buffer.from(b),mimeType:'application/octet-stream'})))
 await page.waitForSelector('#items article')
 await page.click('#applyImport')
 assert.equal(await page.evaluate(()=>window.daylistDesktop.load().data.tasks.length),upgrade?6:5)
 await page.click('#buddy')
 await page.click('[data-buddy="panda"]')
 await page.reload()
 await page.waitForSelector('#buddy .fox')
 assert.match(await page.innerText('#buddy'),/熊貓/)
 assert.equal(await page.evaluate(()=>window.daylistDesktop.load().data.buddy),'panda')
 let hits=0
 const probe=createServer((req,res)=>{hits++;res.end('ok')})
 await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve))
 const checkNetwork=()=>app.evaluate(async({session},url)=>{
  try{return (await session.defaultSession.fetch(url)).ok}catch{return false}
 },'http://127.0.0.1:'+probe.address().port+'/probe')
 try{
 assert.equal(await checkNetwork(),true)
 await page.click('header [data-action=notify]')
 await page.check('#enterprise')
 await page.click('#actions .primary')
 await page.reload()
 await page.waitForSelector('#buddy .fox')
 assert.equal(await page.innerText('#security'),'企業防護中')
 assert.equal(await checkNetwork(),false)
 assert.equal(hits,1)
 }finally{probe.close()}
 assert.equal(await page.evaluate(()=>window.daylistDesktop.load().data.company),true)
 await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{readText:async()=>{window.readAttempt=true;return ''}}}))
 await page.keyboard.press('Control+Shift+KeyV')
 await page.waitForSelector('#pasteArea')
 assert.equal(await page.evaluate(()=>!!window.readAttempt),false)
 assert.match(await page.innerText('#notice'),/手動貼上/)
 console.log('Electron workbench and character selection passed')
}catch(e){console.error((await (await app.firstWindow()).innerText('body')).slice(-260));throw e}
finally{await app.close();fs.rmSync(dir,{recursive:true,force:true})}
