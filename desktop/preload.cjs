const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('daylistDesktop',{
 onReminder:fn=>ipcRenderer.on('reminder',(_,id)=>fn(id)),
 load:()=>ipcRenderer.sendSync('load'),
 save:data=>ipcRenderer.sendSync('save',data),
 test:sound=>ipcRenderer.invoke('test',sound)
})
