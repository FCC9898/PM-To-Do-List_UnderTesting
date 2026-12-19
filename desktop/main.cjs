const {app,Tray,Menu,BrowserWindow,Notification,ipcMain,powerMonitor,protocol,net,shell,dialog}=require('electron')
const fs=require('node:fs')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const {collect,update}=require('./alarms.cjs')
const id='Daylist.Desktop.Reminders'
const icon=path.join(__dirname,'public','192.png')
const file=path.join(app.getPath('userData'),'daylist.json')
let win,tray,quitting=false,data
const live=new Set()
app.setAppUserModelId(id)
protocol.registerSchemesAsPrivileged([{scheme:'daylist',privileges:{standard:true,secure:true,supportFetchAPI:true}}])
function persist(next){
 fs.writeFileSync(file+'.tmp',JSON.stringify(next))
 fs.renameSync(file+'.tmp',file)
 data=next
}
function open(){
 if(!win)return
 if(win.isMinimized())win.restore()
 win.show()
 win.focus()
}
function notify(body,sound,taskId){
 const title='日序 · 待辦提醒'
 const balloon=()=>tray.displayBalloon({title,content:body,icon,noSound:!sound})
 if(!Notification.isSupported())return balloon()
 try{
  const item=new Notification({title,body,icon,silent:!sound})
  live.add(item)
  item.on('click',()=>{open();if(taskId)win.webContents.send('reminder',taskId)})
  item.once('failed',()=>{live.delete(item);balloon()})
  item.once('close',()=>live.delete(item))
  item.show()
 }catch{balloon()}
}
function tick(){
 if(!data)return
 const {sent,alerts}=collect(data,Date.now())
 if(JSON.stringify(sent)!==JSON.stringify(data.sent)){
  try{persist({...data,sent})}catch{data.sent=sent;notify('無法寫入紀錄，重啟後提醒可能重複。',false)}
 }
 for(const a of alerts)notify(a.name+' · '+['準備','跟進','最後提醒','延後提醒','追蹤回覆'][a.stage-1],data.sound,a.id)
}
const login={path:process.execPath,args:['--tray']}
function startup(value){
 app.setLoginItemSettings({...login,openAtLogin:value})
 return app.getLoginItemSettings(login).openAtLogin
}
function buildWindow(){
 win=new BrowserWindow({width:1120,height:820,minWidth:400,minHeight:520,icon,show:false,
  backgroundColor:'#fafbf8',webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false}})
 win.removeMenu()
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
 win.webContents.on('will-navigate',e=>e.preventDefault())
 win.webContents.on('render-process-gone',()=>{if(!quitting)win.reload()})
 win.on('close',e=>{if(!quitting){e.preventDefault();win.hide()}})
 win.on('minimize',()=>win.hide())
 win.once('ready-to-show',()=>{if(!process.argv.includes('--tray'))open()})
 win.loadURL('daylist://app/')
}
async function start(){
 protocol.handle('daylist',req=>{
  const url=new URL(req.url)
  const name=url.pathname==='/'?'index.html':url.pathname.slice(1)
  if(url.host!=='app'||!/^[-\w]+\.(html|js|css|svg|png|webmanifest)$/.test(name))return new Response(null,{status:404})
  return net.fetch(pathToFileURL(path.join(__dirname,'public',name)).href)
 })
 fs.mkdirSync(path.dirname(file),{recursive:true})
 if(fs.existsSync(file))data=JSON.parse(fs.readFileSync(file,'utf8'))
 const programs=path.join(app.getPath('appData'),'Microsoft','Windows','Start Menu','Programs')
 fs.mkdirSync(programs,{recursive:true})
 shell.writeShortcutLink(path.join(programs,'日序 Daylist.lnk'),'create',{target:process.execPath,appUserModelId:id,icon:process.execPath,iconIndex:0})
 tray=new Tray(icon)
 tray.setToolTip('日序 Daylist')
 tray.on('click',open)
 tray.on('balloon-click',open)
 tray.setContextMenu(Menu.buildFromTemplate([
  {label:'開啟日序',click:open},
  {label:'測試通知',click:()=>notify('這是測試通知',data?.sound!==false)},
  {type:'separator'},
  {label:'結束日序並停止提醒',click:()=>app.quit()}
 ]))
 const autoStart=data?app.getLoginItemSettings(login).openAtLogin:startup(true)
 if(data)data.autoStart=autoStart
 ipcMain.on('load',e=>{e.returnValue={data,autoStart:data?.autoStart??autoStart}})
 ipcMain.on('save',(e,next)=>{
  try{
   if(next.autoStart!==(data?.autoStart??autoStart)&&startup(next.autoStart)!==next.autoStart)
    throw Error('無法變更自動啟動，請檢查 Windows 啟動應用程式設定。')
   persist(update(data,next,Date.now()))
   tick()
   e.returnValue=''
  }catch(err){e.returnValue='儲存失敗，請檢查磁碟空間與啟動設定。'+err.message}
 })
 ipcMain.handle('test',(_,sound)=>notify('這是測試通知',sound))
 buildWindow()
 tick()
 powerMonitor.on('resume',tick)
 setInterval(tick,1000)
}
if(!app.requestSingleInstanceLock())app.quit()
else{
 app.on('second-instance',open)
 app.on('before-quit',()=>quitting=true)
 app.whenReady().then(start).catch(err=>{dialog.showErrorBox('日序無法啟動',err.message);app.quit()})
}
