// Keep delivered stages alongside the saved tasks so reopening never replays them.
const crypto=require('node:crypto')
function stages(task){
 return [task.times[0],task.times[1],task.times[2],task.later,task.follow]
}
function parseHHMM(str,fallback){
 const m=/^(\d{2}):(\d{2})$/.exec(String(str||''))
 if(!m)return fallback
 const h=Number(m[1]),min=Number(m[2])
 if(h>23||min>59)return fallback
 return h*60+min
}
function dayKey(now){
 const d=new Date(now)
 return new Date(now-d.getTimezoneOffset()*60000).toISOString().slice(0,10)
}
function isQuiet(data,now){
 const q=data?.quiet
 if(!q?.enabled)return false
 const d=new Date(now)
 if(q.weekends&&(d.getDay()===0||d.getDay()===6))return true
 const start=parseHHMM(q.start,18*60+30),end=parseHHMM(q.end,8*60+30)
 const m=d.getHours()*60+d.getMinutes()
 if(start===end)return false
 return start>end?(m>=start||m<end):(m>=start&&m<end)
}
function nextQuietEnd(data,now){
 const q=data?.quiet
 if(!q?.enabled)return now
 const endMin=parseHHMM(q.end,8*60+30)
 const h=Math.floor(endMin/60),m=endMin%60
 const d=new Date(now)
 d.setHours(h,m,0,0)
 if(+d<=now)d.setDate(d.getDate()+1)
 for(let i=0;i<8;i++){
  if(!isQuiet(data,+d))return +d
  d.setDate(d.getDate()+1)
  d.setHours(h,m,0,0)
 }
 return +d
}
function morningTimestamp(data,now){
 const cfg=data?.morning
 if(!data?.enabled||!cfg?.enabled)return null
 const mins=parseHHMM(cfg.time,9*60)
 const d=new Date(now)
 if(data.quiet?.enabled&&data.quiet.weekends&&(d.getDay()===0||d.getDay()===6))return null
 d.setHours(Math.floor(mins/60),mins%60,0,0)
 return +d
}
function nextMorning(data,now){
 const cfg=data?.morning
 if(!data?.enabled||!cfg?.enabled)return Infinity
 const mins=parseHHMM(cfg.time,9*60)
 const d=new Date(now)
 d.setHours(Math.floor(mins/60),mins%60,0,0)
 if(+d<=now)d.setDate(d.getDate()+1)
 if(data.quiet?.enabled&&data.quiet.weekends){
  while(d.getDay()===0||d.getDay()===6)d.setDate(d.getDate()+1)
 }
 return +d
}
function collect(data,now,english=false){
 const sent={},alerts=[]
 const quiet=isQuiet(data,now)
 for(const task of data.tasks){
  if(task.done)continue
  const last=task.times.filter(Boolean).at(-1)
  stages(task).forEach((time,i)=>{
   if(!time||time>now)return
   const original=time
   let isNagRepeat=false
   if(task.nag&&!task.ack&&i<3&&time===last){
    const shifted=time+Math.floor((now-time)/600000)*600000
    isNagRepeat=shifted>original
    time=shifted
   }
   const key=task.id+'-'+i+'-'+time
   sent[task.id+'-'+i+'-'+original]=true
   if(isNagRepeat&&quiet)return
   sent[key]=true
   if(data.enabled&&!data.sent?.[key]&&now-time<3600000)
    alerts.push({id:task.id,name:task.name,stage:i+1,time,silent:quiet})
  })
 }
 // Preserve previously sent morning digest keys for today; emit digest once per day.
 const today=dayKey(now)
 const mKey='morning-'+today
 if(data.sent?.[mKey])sent[mKey]=true
 const mDue=morningTimestamp(data,now)
 if(mDue&&mDue<=now&&now-mDue<3600000){
  sent[mKey]=true
  if(!data.sent?.[mKey]){
   const open=data.tasks.filter(t=>!t.done)
   if(open.length){
    const overdueCount=open.filter(t=>[t.deadline||t.times.filter(Boolean).at(-1)||0,t.follow].some(x=>x&&x<=now)).length
    const todayCount=open.filter(t=>[...stages(t),t.deadline].some(x=>x&&dayKey(x)===today)).length
    const waitingCount=open.filter(t=>t.waiting).length
    alerts.push({id:'summary',name:english?`Morning brief · ${open.length} open (${overdueCount} overdue · ${todayCount} today · ${waitingCount} awaiting replies)`:`晨間摘要 · 待處理 ${open.length} 項（逾期 ${overdueCount} · 今日 ${todayCount} · 等待回覆 ${waitingCount}）`,stage:0,time:mDue,silent:quiet})
   }
  }
 }
 const wrap='wrapup-'+today
 if(data.sent?.[wrap])sent[wrap]=true
 const end=morningTimestamp({...data,morning:data.wrapup},now)
 if(end&&end<=now&&now-end<3600000&&!sent[wrap]){
  sent[wrap]=true
  alerts.push({id:'wrapup',name:english?'Wrap up · Review today and plan tomorrow':'下班前整理 · 確認今天的成果與明日優先事項',stage:0,time:end,silent:quiet})
 }
 return {sent,alerts:alerts.sort((a,b)=>a.time-b.time)}
}
function update(before,after,now){
 const prior=new Map((before?.tasks||[]).map(t=>[t.id,t]))
 const active=new Set(after.tasks.filter(t=>!t.done).map(t=>t.id))
 const date=dayKey(now),today='morning-'+date
 const sent={}
 for(const [k,v] of Object.entries(before?.sent||{})){
  if(!v)continue
  if(k===today||k==='wrapup-'+date||active.has(k.replace(/-\d+-\d+$/,'')))sent[k]=v
 }
 const data={...after,sent}
 // Restoring a task or re-enabling alerts only schedules future stages.
 for(const task of data.tasks){
  if(task.done)continue
  const previous=prior.get(task.id)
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
function nextWake(data,now){
 if(!data?.enabled)return null
 let next=Math.min(nextMorning(data,now),nextMorning({...data,morning:data.wrapup},now))
 const quiet=isQuiet(data,now)
 for(const task of data.tasks){
  if(task.done)continue
  const {times,later,follow}=task
  for(let i=0;i<3;i++)if(times[i]>now)next=Math.min(next,times[i])
  if(later>now)next=Math.min(next,later)
  if(follow>now)next=Math.min(next,follow)
  const end=times[2]||times[1]||times[0]
  if(task.nag&&!task.ack&&end&&end<=now){
   const candidate=end+(Math.floor((now-end)/600000)+1)*600000
   next=Math.min(next,quiet?nextQuietEnd(data,now):candidate)
  }
 }
 return Number.isFinite(next)?Math.min(2147483000,Math.max(1,next-now)):null
}
function rollNext(time,mode,count,anchor){
 const d=new Date(time)
 if(mode==='month'){
  d.setMonth(d.getMonth()+1,1)
  d.setDate(Math.min(anchor||new Date(time).getDate(),new Date(d.getFullYear(),d.getMonth()+1,0).getDate()))
 }else if(mode==='workday'){
  do{d.setDate(d.getDate()+1)}while(d.getDay()===0||d.getDay()===6)
 }else d.setDate(d.getDate()+(mode==='week'?7:mode==='custom'?Math.max(1,Number(count)||1):1))
 return +d
}
function applyAction(data,op,taskId,now){
 if(!data?.tasks)return null
 const idx=data.tasks.findIndex(t=>t.id===taskId&&!t.done)
 if(idx<0)return null
 const next=structuredClone(data)
 const t=next.tasks[idx]
 if(op==='snooze15'){
  t.later=now+15*60000
  t.ack=true
  return next
 }
 if(op==='done'){
  const base=(t.times||[]).filter(Boolean).at(-1)||0
  if(t.cycle&&t.cycle!=='none'&&base){
   const anchor=t.anchor||new Date(base).getDate()
   let target=base
   do{target=rollNext(target,t.cycle,t.count,anchor)}while(target<=now)
   const times=(t.times||[]).map(x=>x?target-(base-x):null)
   next.tasks.unshift({...t,id:crypto.randomUUID(),origin:t.id,anchor,times,
    deadline:t.deadline?target+(t.deadline-base):null,sourceId:null,created:now,
    since:t.waiting?now:null,follow:null,steps:(t.steps||[]).map(s=>({...s,done:false})),
    history:[],resolvedBlock:false,later:null,ack:false})
  }
  t.done=true;t.completed=now;t.later=null
  return next
 }
 return null
}
function xmlEsc(s){
 return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;')
}
function buildToastXml({title,body,taskId,sound,english=false}){
 const encId=encodeURIComponent(String(taskId||''))
 const launch=`daylist://action?op=open&id=${encId}`
 const snooze=`daylist://action?op=snooze15&id=${encId}`
 const done=`daylist://action?op=done&id=${encId}`
 return `<toast launch="${xmlEsc(launch)}" activationType="protocol"><visual><binding template="ToastGeneric"><text>${xmlEsc(title)}</text><text>${xmlEsc(body)}</text></binding></visual><actions><action content="${english?'Snooze 15 min':'延後 15 分'}" arguments="${xmlEsc(snooze)}" activationType="protocol"/><action content="${english?'Mark complete':'標記完成'}" arguments="${xmlEsc(done)}" activationType="protocol"/></actions>${sound?'':'<audio silent="true"/>'}</toast>`
}
module.exports={collect,update,nextWake,isQuiet,nextQuietEnd,applyAction,buildToastXml}
