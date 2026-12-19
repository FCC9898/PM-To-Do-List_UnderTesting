import { _electron } from 'playwright'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import {table,mail,sampleMsg,meeting} from './sample.js'
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'daylist-office-'))
const joined=f=>path.join(dir,f)
fs.cpSync('public',joined('public'),{recursive:true})
for(const name of ['store.cjs','alarms.cjs','preload.cjs'])fs.copyFileSync('desktop/'+name,joined(name))
const src=fs.readFileSync('desktop/main.cjs','utf8')
 .replace('const id=',"app.setPath('userData',__dirname);app.setPath('appData',__dirname);const id=")
 .replace('shell.writeShortcutLink(','void (')
 .replace('app.setLoginItemSettings(','void (')
 .replace("globalShortcut.register(","void (")
 .replace('tray=new Tray(icon)',"tray={on(){},setToolTip(){},setContextMenu(){}}")
 .replace('show:false','show:false,skipTaskbar:true').replace('win.show()','void 0')
fs.writeFileSync(joined('main.cjs'),src)
const app=await _electron.launch({executablePath:process.env.ELECTRON_PATH,args:[joined('main.cjs'),'--user-data-dir='+dir],timeout:15000})
try{
 const page=await app.firstWindow()
 page.setDefaultTimeout(6000)
 page.on('pageerror',e=>console.log(e.message.slice(0,250)))
 page.on('console',m=>console.log(m.text().slice(0,160)))
 await page.waitForSelector('#chips button')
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
 assert.equal(await page.evaluate(()=>window.daylistDesktop.load().data.tasks.length),5)
 console.log('Electron workbench passed')
}catch(e){console.error((await (await app.firstWindow()).innerText('body')).slice(-260));throw e}
finally{await app.close();fs.rmSync(dir,{recursive:true,force:true})}
