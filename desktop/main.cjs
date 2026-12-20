const {app,globalShortcut,Tray,Menu,BrowserWindow,Notification,ipcMain,powerMonitor,protocol,net,shell,dialog,nativeTheme}=require('electron')
const fs=require('node:fs')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const {openStore}=require('./store.cjs')
const {collect,update,nextWake,applyAction,buildToastXml}=require('./alarms.cjs')
let installing=process.argv.includes('--installed')
let watchdog,renderedCount,revision=0
const installDir=path.dirname(process.execPath)
function failInstall(){
 if(!installing)return
 try{fs.writeFileSync(path.join(installDir,'started.failed'),'1')}finally{app.exit(17)}
}
function registerProtocol(){
 if(process.platform==='win32'){try{app.setAsDefaultProtocolClient('daylist')}catch{}}
}
function confirmInstall(){
 if(!installing||!winReady||renderedCount===undefined)return
 try{
  const saved=store.load()
  if(!saved||saved.tasks.length!==renderedCount||!tray)throw Error('待辦載入不完整')
  store.checkWrite()
  const delay=nextWake(saved,Date.now())
  if(delay!==null&&(!Number.isFinite(delay)||!timer))throw Error('排程尚未啟動')
  fs.writeFileSync(path.join(installDir,'startup.pending'),'1')
  if(!shortcut())throw Error('無法建立開始功能表捷徑')
  const expected=data.autoStart??true
  const warn=startup(expected)!==expected
  registerProtocol()
  fs.renameSync(path.join(installDir,'startup.pending'),path.join(installDir,'started.ok'))
  installing=false
  clearTimeout(watchdog)
  if(warn)dialog.showErrorBox('登入啟動設定','請在 Windows 啟動應用程式確認日序的權限。')
 }catch{failInstall()}
}
const id='Daylist.Desktop.Reminders'
const icon=path.join(__dirname,'public','192.png')
const file=path.join(app.getPath('userData'),'daylist.json')
let win,quickWin,tray,quitting=false,data,store,timer,releaseTimer,mini=false,pending,winReady=false,crashCount=0,crashWindow=0
const live=new Set()
app.setAppUserModelId(id)
app.disableHardwareAcceleration()
protocol.registerSchemesAsPrivileged([{scheme:'daylist',privileges:{standard:true,secure:true,supportFetchAPI:true}}])
function isDark(){
 return data?.theme==='dark'||(data?.theme!=='light'&&nativeTheme.shouldUseDarkColors)
}
function persist(next){
 store.save(next)
 if(next.tasks!==data?.tasks)revision++
 data=next
}
function broadcastSync(sender){
 if(win&&!win.isDestroyed()&&win.webContents!==sender)win.webContents.send('sync',data,revision)
}
function open(action){
 clearTimeout(releaseTimer)
 if(typeof action==='string')pending=action
 if(!win||win.isDestroyed())return buildWindow()
 if(!winReady)return
 if(!win.webContents.isLoading()&&pending){win.webContents.send('reminder',pending);pending=null}
 if(win.isMinimized())win.restore()
 win.show()
 win.focus()
}
function openQuick(){
 if(!data||installing)return open('quick')
 if(win&&!win.isDestroyed()&&win.isVisible())return open('quick')
 if(quickWin&&!quickWin.isDestroyed()){quickWin.show();quickWin.focus();return}
 quickWin=new BrowserWindow({width:560,height:112,frame:false,resizable:false,skipTaskbar:true,alwaysOnTop:true,show:false,icon,
  backgroundColor:isDark()?'#131d1b':'#fafbf8',webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false}})
 quickWin.removeMenu()
 quickWin.webContents.setWindowOpenHandler(()=>({action:'deny'}))
 quickWin.webContents.on('will-navigate',e=>e.preventDefault())
 quickWin.once('ready-to-show',()=>{if(quickWin&&!quickWin.isDestroyed()){quickWin.show();quickWin.focus()}})
 quickWin.on('blur',()=>{if(quickWin&&!quickWin.isDestroyed())quickWin.destroy()})
 quickWin.on('closed',()=>{quickWin=null})
 quickWin.loadURL('daylist://app/quick.html')
}
function notify(body,sound,taskId){
 if(data?.enterprise||data?.privateAlerts)body='請開啟日序查看提醒。'
 const title='日序 · 待辦提醒'
 const balloon=()=>tray.displayBalloon({title,content:body,icon,noSound:!sound})
 if(!Notification.isSupported())return balloon()
 try{
  if(live.size>32){const oldest=live.values().next().value;live.delete(oldest)}
  const opts=(process.platform==='win32'&&taskId&&!['summary','wrapup'].includes(taskId)&&!data?.enterprise)
   ?{toastXml:buildToastXml({title,body,taskId,sound})}
   :{title,body,icon,silent:!sound}
  let item
  try{item=new Notification(opts)}catch{item=new Notification({title,body,icon,silent:!sound})}
  const expire=setTimeout(()=>live.delete(item),600000)
  expire.unref?.()
  const cleanup=()=>{clearTimeout(expire);live.delete(item)}
  live.add(item)
  item.on('click',()=>{open(taskId)})
  item.once('failed',()=>{cleanup();balloon()})
  item.once('close',cleanup)
  item.show()
 }catch{balloon()}
}
function sameSent(a={},b={}){
 const ka=Object.keys(a),kb=Object.keys(b)
 if(ka.length!==kb.length)return false
 return ka.every(k=>Boolean(a[k])===Boolean(b[k]))
}
function scheduleWake(now){
 clearTimeout(timer)
 if(!data)return
 tray.setToolTip('日序 · '+data.tasks.filter(t=>!t.done).length+' 項待辦')
 const delay=nextWake(data,now)
 if(delay!==null)timer=setTimeout(tick,delay)
}
function deliver(alerts){
 for(const a of alerts){
  const body=a.stage===0?a.name:(a.name+' · '+['準備','跟進','最後提醒','延後提醒','追蹤回覆'][a.stage-1])
  notify(body,data.sound&&!a.silent,a.id)
 }
}
function tick(){
 if(!data)return
 const now=Date.now()
 const {sent,alerts}=collect(data,now)
 if(!sameSent(sent,data.sent)){
  try{persist({...data,sent})}catch{data.sent=sent;notify('無法寫入紀錄，重啟後提醒可能重複。',false)}
 }
 scheduleWake(now)
 deliver(alerts)
}
function handleProtocol(argv=[]){
 const raw=argv.find(a=>typeof a==='string'&&a.startsWith('daylist://action'))
 if(!raw||!data)return false
 try{
  const u=new URL(raw)
  const op=u.searchParams.get('op'),taskId=u.searchParams.get('id')
  if(!taskId)return true
  if(op==='open'){open(taskId);return true}
  if(data.enterprise)return true
  if(op==='snooze15'||op==='done'){
   const now=Date.now()
   const next=applyAction(data,op,taskId,now)
   if(next){
    const updated=update(data,next,now)
    const {sent,alerts}=collect(updated,now)
    persist({...updated,sent})
    scheduleWake(now)
    deliver(alerts)
    broadcastSync(null)
   }
   return true
  }
 }catch{}
 return false
}
const login={path:process.execPath,args:['--tray']}
function startup(value){
 app.setLoginItemSettings({...login,openAtLogin:value})
 return app.getLoginItemSettings(login).openAtLogin
}
function buildWindow(){
 winReady=false
 win=new BrowserWindow({width:1120,height:820,minWidth:400,minHeight:520,icon,show:false,
  backgroundColor:isDark()?'#131d1b':'#fafbf8',webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false}})
 win.removeMenu()
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
 win.webContents.on('will-navigate',e=>e.preventDefault())
 win.webContents.on('render-process-gone',()=>{
  if(quitting||!win||win.isDestroyed())return
  const now=Date.now()
  if(now-crashWindow>60000){crashWindow=now;crashCount=0}
  if(++crashCount<=3)win.reload()
  else win.destroy()
 })
 function hide(){
  win.hide()
  clearTimeout(releaseTimer)
  releaseTimer=setTimeout(async()=>{
   if(!win||win.isVisible()||win.isDestroyed())return
   const current=win
   const dirty=await current.webContents.executeJavaScript("Boolean(document.querySelector('dialog[open]') || document.querySelector('#task')?.value || document.querySelector('#alarm')?.textContent!=='設定提醒')").catch(()=>true)
   if(!dirty&&!current.isDestroyed()&&!current.isVisible())current.destroy()
  },15000)
 }
 win.on('close',e=>{if(!quitting){e.preventDefault();hide()}})
 win.on('minimize',hide)
 win.on('closed',()=>{win=null;winReady=false})
 win.webContents.once('did-finish-load',()=>{
  if(pending){win.webContents.send('reminder',pending);pending=null}})
 win.once('ready-to-show',()=>{winReady=true;confirmInstall();if(mini){win.setSize(440,620);win.setAlwaysOnTop(true)}open()})
 win.loadURL('daylist://app/')
}
function shortcut(){
 const programs=path.join(app.getPath('appData'),'Microsoft','Windows','Start Menu','Programs')
 fs.mkdirSync(programs,{recursive:true})
 return shell.writeShortcutLink(path.join(programs,'日序 Daylist.lnk'),'create',{target:process.execPath,appUserModelId:id,icon:process.execPath,iconIndex:0})
}
function configureShortcut(){
 const key='CommandOrControl+Shift+Space'
 if(data?.enterprise||data?.noShortcut)globalShortcut.unregister(key)
 else if(!globalShortcut.isRegistered(key))globalShortcut.register(key,openQuick)
}
async function start(){
 const session=require('electron').session.defaultSession
 session.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*','ftp://*/*']},
  (_,cb)=>cb({cancel:!!data?.enterprise}))
 session.setPermissionCheckHandler((_,permission)=>permission==='notifications'||(!data?.enterprise&&permission==='clipboard-read'))
 session.setPermissionRequestHandler((_,permission,cb)=>cb(permission==='notifications'||(!data?.enterprise&&permission==='clipboard-read')))
 protocol.handle('daylist',req=>{
  const url=new URL(req.url)
  const name=url.pathname==='/'?'index.html':url.pathname.slice(1)
  if(url.host!=='app'||!/^[-\w]+\.(html|js|css|svg|png|webmanifest)$/.test(name))return new Response(null,{status:404})
  return net.fetch(pathToFileURL(path.join(__dirname,'public',name)).href)
 })
 fs.mkdirSync(path.dirname(file),{recursive:true})
 store=openStore(path.dirname(file));data=store.load()
 if(installing){
  const expected=fs.readFileSync(path.join(installDir,'upgrade.digest'),'utf8')
  if(require('./upgrade.cjs').taskDigest(data?.tasks||[])!==expected)throw Error('快照與目前待辦不同')
 }
 if(!installing){registerProtocol();try{shortcut()}catch{}}
 tray=new Tray(icon)
 tray.setToolTip('日序 Daylist')
 tray.on('click',open)
 tray.on('balloon-click',open)
 tray.setContextMenu(Menu.buildFromTemplate([
  {label:'開啟日序',click:open},
  {label:'Copilot 匯入中心',click:()=>open('import')},
  {label:'快速新增',click:openQuick},
  {label:'桌面便利貼',type:'checkbox',click:item=>{
   mini=item.checked
   if(win){win.setAlwaysOnTop(mini);win.setSize(...(mini?[440,620]:[1120,820]))}
   open()
  }},
  {label:'測試通知',click:()=>notify('這是測試通知',data?.sound!==false)},
  {type:'separator'},
  {label:'結束日序並停止提醒',click:()=>app.quit()}
 ]))
 let autoStart=installing?(data?.autoStart??true):
  data?app.getLoginItemSettings(login).openAtLogin:startup(true)
 if(!installing&&data&&!autoStart&&data.autoStart===true&&app.getLoginItemSettings().openAtLogin)autoStart=startup(true)
 if(data)data.autoStart=autoStart
 ipcMain.on('load',e=>{e.returnValue={data,revision,autoStart:data?.autoStart??autoStart}})
 ipcMain.on('uiReady',(e,count)=>{
  if(installing&&e.sender===win?.webContents){renderedCount=count;confirmInstall()}
 })
 ipcMain.on('appendTask',(e,name)=>{
  if(e.sender!==quickWin?.webContents||typeof name!=='string'||!name.trim()||name.length>100||!data?.lists?.length){
   e.returnValue='無法加入，請開啟主視窗確認清單。';return
  }
  const task={id:require('node:crypto').randomUUID(),name:name.trim(),list:data.lists[0].id,times:[],done:false,created:Date.now()}
  try{persist({...data,tasks:[task,...data.tasks]})}
  catch{e.returnValue='儲存失敗，請確認磁碟空間後重試。';return}
  e.returnValue=''
  scheduleWake(Date.now())
  broadcastSync(e.sender)
 })
 ipcMain.on('save',(e,next,expected)=>{
  if(expected!==revision){
   broadcastSync(null)
   e.returnValue='待辦剛剛變更，請核對最新清單後重試。'
   return
  }
  try{
   if(next.autoStart!==(data?.autoStart??autoStart)&&startup(next.autoStart)!==next.autoStart)
    throw Error('無法變更自動啟動，請檢查 Windows 啟動應用程式設定。')
   const now=Date.now()
   const updated=update(data,next,now)
   const {sent,alerts}=collect(updated,now)
   persist({...updated,sent})
   configureShortcut()
   scheduleWake(now)
   deliver(alerts)
   broadcastSync(e.sender)
   e.returnValue={revision}
  }catch(err){e.returnValue='儲存失敗，請檢查磁碟空間與啟動設定。'+err.message}
 })
 ipcMain.handle('test',(_,sound)=>notify('這是測試通知',sound))
 ipcMain.handle('openLink',async(_,raw)=>{
  if(data?.enterprise)throw Error('企業安全模式已停用外部連結與路徑')
  const target=String(raw||'').trim()
  if(!target||target.length>500)throw Error('無效的連結或路徑')
  if(/^https?:\/\//i.test(target)){
   const u=new URL(target)
   if(u.protocol!=='http:'&&u.protocol!=='https:')throw Error('只支援 http/https 連結')
   await shell.openExternal(u.href)
   return
  }
  if(!fs.existsSync(target))throw Error('找不到指定的本機路徑')
  const st=fs.statSync(target)
  if(st.isDirectory()){
   const err=await shell.openPath(target)
   if(err)throw Error(err)
  }else{
   shell.showItemInFolder(target)
  }
 })
 ipcMain.on('openMain',(_,draft)=>{if(quickWin&&!quickWin.isDestroyed())quickWin.destroy();open(draft?'draft:'+draft:'quick')})
 ipcMain.on('closeQuick',()=>{if(quickWin&&!quickWin.isDestroyed())quickWin.destroy()})
 ipcMain.on('backupDays',e=>{e.returnValue=store.days()})
 ipcMain.on('backupData',(e,day)=>{e.returnValue=store.backup(day)||null})
 configureShortcut()
 if(!handleProtocol(process.argv)&&(!process.argv.includes('--tray')||!data))buildWindow()
 tick()
 powerMonitor.on('resume',tick)
 app.on('will-quit',()=>{clearTimeout(timer);clearTimeout(releaseTimer);globalShortcut.unregisterAll();store?.close()})
}
const closingCheck=process.argv.includes('--check-closed')
const checking=closingCheck||process.argv.includes('--check-upgrade')
if(!app.requestSingleInstanceLock())app.exit(checking?16:0)
else if(closingCheck)app.exit(0)
else if(checking){
 app.whenReady().then(()=>{
  const dir=app.getPath('userData')
  fs.mkdirSync(dir,{recursive:true})
  require('./upgrade.cjs').snapshot(dir,digest=>fs.writeFileSync(path.join(installDir,'upgrade.digest'),digest))
  app.exit(0)
 }).catch(err=>{
  dialog.showErrorBox('無法安全更新','原有資料未被取代。'+err.message)
  app.exit(17)
 })
}
else{
 app.on('window-all-closed',()=>{})
 app.on('second-instance',(_e,argv)=>{if(argv.includes('--check-closed'))return;if(!handleProtocol(argv))open()})
 app.on('before-quit',()=>quitting=true)
 if(installing)watchdog=setTimeout(failInstall,20000)
 app.whenReady().then(start).catch(err=>{if(installing)return failInstall();dialog.showErrorBox('日序無法啟動',err.message);app.quit()})
}
