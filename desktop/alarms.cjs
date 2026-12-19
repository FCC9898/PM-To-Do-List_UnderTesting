// Keep delivered stages alongside the saved tasks so reopening never replays them.
function stages(task){
 return [task.times[0],task.times[1],task.times[2],task.later,task.follow]
}
function collect(data,now){
 const sent={},alerts=[]
 for(const task of data.tasks){
  if(task.done)continue
  stages(task).forEach((time,i)=>{
   if(!time||time>now)return
   const original=time
   if(task.nag&&!task.ack&&i<3&&time===task.times.filter(Boolean).at(-1))
    time+=Math.floor((now-time)/600000)*600000
   const key=task.id+'-'+i+'-'+time
   sent[task.id+'-'+i+'-'+original]=true
   sent[key]=true
   if(data.enabled&&!data.sent?.[key]&&now-time<3600000)
    alerts.push({id:task.id,name:task.name,stage:i+1,time})
  })
 }
 return {sent,alerts:alerts.sort((a,b)=>a.time-b.time)}
}
function update(before,after,now){
 const active=new Set(after.tasks.filter(t=>!t.done).map(t=>t.id))
 const sent={}
 for(const [k,v] of Object.entries(before?.sent||{})){
  if(v&&active.has(k.replace(/-\d+-\d+$/,'')))sent[k]=v
 }
 const data={...after,sent}
 // Restoring a task or re-enabling alerts only schedules future stages.
 for(const task of data.tasks){
  if(task.done)continue
  const previous=before?.tasks.find(x=>x.id===task.id)
  const last=task.times.filter(Boolean).at(-1)
  stages(task).forEach((time,i)=>{
   if(time&&time<=now&&(!before?.enabled||previous?.done||!previous||time!==stages(previous)[i])){
    data.sent[task.id+'-'+i+'-'+time]=true
    if(task.nag&&!task.ack&&i<3&&time===last){
     const shifted=time+Math.floor((now-time)/600000)*600000
     data.sent[task.id+'-'+i+'-'+shifted]=true
    }
   }
  })
 }
 return data
}
module.exports={collect,update}
function nextWake(data,now){
 if(!data?.enabled)return null
 let next=Infinity
 for(const task of data.tasks){
  if(task.done)continue
  for(const d of stages(task))if(d>now)next=Math.min(next,d)
  const end=task.times.filter(Boolean).at(-1)
  if(task.nag&&!task.ack&&end&&end<=now)next=Math.min(next,end+(Math.floor((now-end)/600000)+1)*600000)
 }
 return Number.isFinite(next)?Math.min(2147483000,Math.max(1,next-now)):null
}
module.exports.nextWake=nextWake
