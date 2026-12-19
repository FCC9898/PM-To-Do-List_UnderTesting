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
 const data={...after,sent:before?.sent||{}}
 // Restoring a task or re-enabling alerts only schedules future stages.
 for(const task of data.tasks){
  const previous=before?.tasks.find(x=>x.id===task.id)
  stages(task).forEach((time,i)=>{
   if(time&&time<=now&&(!before?.enabled||previous?.done||(!previous||time!==stages(previous)[i])))
    data.sent[task.id+'-'+i+'-'+time]=true
  })
 }
 return data
}
module.exports={collect,update}
