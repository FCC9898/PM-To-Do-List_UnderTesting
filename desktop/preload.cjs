const {contextBridge,ipcRenderer}=require('electron')
let revision=-1
contextBridge.exposeInMainWorld('daylistDesktop',{
 setLanguage:lang=>ipcRenderer.send('uiLanguage',lang),
 ready:count=>ipcRenderer.send('uiReady',count),
 appendTask:name=>ipcRenderer.sendSync('appendTask',name),
 onReminder:fn=>ipcRenderer.on('reminder',(_,id)=>fn(id)),
 onSync:fn=>ipcRenderer.on('sync',(_,payload,v)=>{if(v>revision){revision=v;fn(payload)}}),
 backupDays:()=>ipcRenderer.sendSync('backupDays'),
 backupData:day=>ipcRenderer.sendSync('backupData',day),
 load:()=>{const result=ipcRenderer.sendSync('load');revision=result.revision;return result},
 save:data=>{
  const result=ipcRenderer.sendSync('save',data,revision)
  if(typeof result==='string')return result
  revision=result.revision
  return ''
 },
 test:sound=>ipcRenderer.invoke('test',sound),
 openLink:target=>ipcRenderer.invoke('openLink',target),
 openMain:draft=>ipcRenderer.send('openMain',draft),
 closeQuick:()=>ipcRenderer.send('closeQuick')
})
