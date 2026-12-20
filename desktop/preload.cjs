const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('daylistDesktop',{
 onReminder:fn=>ipcRenderer.on('reminder',(_,id)=>fn(id)),
 onSync:fn=>ipcRenderer.on('sync',(_,payload)=>fn(payload)),
 backupDays:()=>ipcRenderer.sendSync('backupDays'),
 backupData:day=>ipcRenderer.sendSync('backupData',day),
 load:()=>ipcRenderer.sendSync('load'),
 save:data=>ipcRenderer.sendSync('save',data),
 test:sound=>ipcRenderer.invoke('test',sound),
 openLink:target=>ipcRenderer.invoke('openLink',target),
 openMain:draft=>ipcRenderer.send('openMain',draft),
 closeQuick:()=>ipcRenderer.send('closeQuick')
})
