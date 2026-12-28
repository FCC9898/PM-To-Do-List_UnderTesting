import {tr} from './language.js'
export const cycles={none:'不重複',workday:'每個工作日',day:'每天',week:'每週',month:'每月',custom:'自訂天數'}
export const due=t=>t.times[2]||t.times[1]||t.times[0]||0
export const schedule=t=>[...t.times.slice(0,3),...Array(Math.max(0,3-t.times.length)).fill(null),t.later,t.follow]
export const overdue=(t,now=Date.now())=>!t.done&&[t.deadline||due(t),t.follow].some(x=>x&&x<=now)
export const daysWaiting=(t,now=Date.now())=>Math.max(0,Math.floor((now-(t.since||now))/86400000))
export function rank(t,now=Date.now()){
 return (t.blocked?120:0)+(overdue(t,now)?100:0)+(t.high?30:0)+(t.waiting?Math.min(20,daysWaiting(t,now)):0)
}
const ymd=ms=>{const d=new Date(ms);return new Date(ms-d.getTimezoneOffset()*60000).toISOString().slice(0,10)}
export function recordSlip(t,oldDeadline,newDeadline,reason='',now=Date.now()){
 if(!oldDeadline||!newDeadline||newDeadline<=oldDeadline)return false
 t.slips=(t.slips||0)+1
 ;(t.history??=[]).unshift({at:now,note:tr`期限由 ${ymd(oldDeadline)} 延至 ${ymd(newDeadline)}`+(reason?`（${reason}）`:'')})
 return true
}
export function roll(time,mode,count,anchor){
 const d=new Date(time)
 if(mode==='month'){
  d.setMonth(d.getMonth()+1,1)
  d.setDate(Math.min(anchor||new Date(time).getDate(),new Date(d.getFullYear(),d.getMonth()+1,0).getDate()))
 }else if(mode==='workday'){
  do{d.setDate(d.getDate()+1)}while(d.getDay()===0||d.getDay()===6)
 }else d.setDate(d.getDate()+(mode==='week'?7:mode==='custom'?Math.max(1,Number(count)||1):1))
 return +d
}
export function todayAt(now=Date.now(),hour=17,minute=0){
 const d=new Date(now);d.setHours(hour,minute,0,0);return +d
}
export function nextWorkday(now=Date.now(),hour=9,minute=0){
 const d=new Date(now)
 do{d.setDate(d.getDate()+1)}while(d.getDay()===0||d.getDay()===6)
 d.setHours(hour,minute,0,0)
 return +d
}
export function nextMonday(now=Date.now(),hour=9,minute=0){
 const d=new Date(now)
 const add=(8-d.getDay())%7||7
 d.setDate(d.getDate()+add)
 d.setHours(hour,minute,0,0)
 return +d
}
export function ownerGroups(tasks,now=Date.now()){
 const map=new Map()
 for(const t of tasks){
  if(t.done)continue
  const name=(t.owner||'').trim()
  if(!name)continue
  const k=name.toLowerCase()
  if(!map.has(k))map.set(k,{owner:name,tasks:[],waiting:0,overdue:0,maxDays:0})
  const g=map.get(k)
  g.tasks.push(t)
  if(t.waiting){g.waiting++;g.maxDays=Math.max(g.maxDays,daysWaiting(t,now))}
  if(overdue(t,now))g.overdue++
 }
 return Array.from(map.values()).sort((a,b)=>b.overdue-a.overdue||b.waiting-a.waiting||b.tasks.length-a.tasks.length)
}
export function projectGroups(tasks){
 const map=new Map()
 for(const t of tasks){
  if(t.done)continue
  const name=(t.project||'').trim()
  if(!name)continue
  const k=name.toLowerCase()
  if(!map.has(k))map.set(k,{project:name,tasks:[]})
  map.get(k).tasks.push(t)
 }
 return Array.from(map.values()).sort((a,b)=>b.tasks.length-a.tasks.length)
}
export function projectHealth(tasks,now=Date.now()){
 const map=new Map()
 const soonLimit=now+48*3600000
 for(const t of tasks){
  const name=(t.project||'').trim()
  if(!name)continue
  const k=name.toLowerCase()
  if(!map.has(k))map.set(k,{project:name,total:0,done:0,open:0,overdue:0,blocked:0,waiting:0,waiting3d:0,dueSoon:0,slips:0,nextMilestone:null,tasks:[]})
  const g=map.get(k)
  g.total++
  if(t.done){g.done++;continue}
  g.open++
  g.tasks.push(t)
  if(overdue(t,now))g.overdue++
  if(t.blocked)g.blocked++
  if(t.waiting){g.waiting++;if(daysWaiting(t,now)>=3)g.waiting3d++}
  const end=t.deadline||due(t)||0
  if(end>now&&end<=soonLimit)g.dueSoon++
  if(end>now&&(g.nextMilestone===null||end<g.nextMilestone))g.nextMilestone=end
  g.slips+=(t.slips||0)
 }
 const sev={red:0,amber:1,green:2}
 return Array.from(map.values()).map(g=>{
  g.rag=(g.overdue>0||g.blocked>0)?'red':(g.waiting3d>0||g.dueSoon>0||g.slips>=2)?'amber':'green'
  return g
 }).sort((a,b)=>sev[a.rag]-sev[b.rag]||b.open-a.open)
}
export function projectSummaryText(tasks,projectName,now=Date.now()){
 const target=(projectName||'').trim().toLowerCase()
 const g=projectHealth(tasks,now).find(x=>x.project.toLowerCase()===target)
 if(!g)return ''
 const ragLabel={red:'紅燈 / Red',amber:'黃燈 / Amber',green:'綠燈 / Green'}[g.rag]
 const blocked=g.tasks.filter(t=>t.blocked)
 const lateItems=g.tasks.filter(t=>overdue(t,now)&&!t.blocked)
 const upcoming=g.tasks.filter(t=>!t.blocked&&!overdue(t,now)&&(t.deadline||due(t))).sort((a,b)=>(a.deadline||due(a))-(b.deadline||due(b))).slice(0,3)
 const lines=[
  `[${g.project}] 專案狀態摘要 / Status Summary`,
  `健康燈號：${ragLabel}`,
  `進度：已完成 ${g.done} / ${g.total} 項（待處理 ${g.open}、卡關 ${g.blocked}、逾期 ${g.overdue}、等待回覆 ${g.waiting}、累計延期 ${g.slips} 次）`,
 ]
 if(blocked.length)lines.push('卡關 / Blockers：\n'+blocked.map(t=>`• ${t.name}`+(t.owner?' — '+t.owner:'')+(t.blockerNote?'：'+t.blockerNote:'')).join('\n'))
 if(lateItems.length)lines.push('逾期 / Overdue：\n'+lateItems.map(t=>`• ${t.name}`+(t.owner?' — '+t.owner:'')+(t.slips?`（延期 ${t.slips} 次）`:'')).join('\n'))
 if(upcoming.length)lines.push('近期里程碑 / Upcoming：\n'+upcoming.map(t=>`• ${ymd(t.deadline||due(t))} · ${t.name}`+(t.owner?' — '+t.owner:'')).join('\n'))
 return lines.join('\n')
}
export function lookahead(tasks,days=14,now=Date.now()){
 const start=new Date(now);start.setHours(0,0,0,0)
 const wk=[tr('日'),tr('一'),tr('二'),tr('三'),tr('四'),tr('五'),tr('六')]
 const buckets=[]
 const byKey=new Map()
 for(let i=0;i<days;i++){
  const d=new Date(+start);d.setDate(d.getDate()+i)
  const key=ymd(+d)
  const b={dayKey:key,dateLabel:`${d.getMonth()+1}/${d.getDate()}`,weekday:wk[d.getDay()],isWeekend:d.getDay()===0||d.getDay()===6,items:[]}
  buckets.push(b);byKey.set(key,b)
 }
 const overdueItems=[]
 for(const t of tasks){
  if(t.done)continue
  if(overdue(t,now)){overdueItems.push(t);continue}
  const target=t.deadline||due(t)||t.follow||t.later||0
  if(!target)continue
  const b=byKey.get(ymd(target))
  if(b)b.items.push({task:t,time:target})
 }
 for(const b of buckets)b.items.sort((a,b)=>a.time-b.time)
 return {overdueItems:overdueItems.sort((a,b)=>rank(b,now)-rank(a,now)),days:buckets}
}
export function parseMeetingNotes(text,now=Date.now()){
 const lines=String(text||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean).slice(0,50)
 const out=[]
 for(const raw of lines){
  let line=raw.replace(/^[-*•·]\s+/,'').replace(/^\d+[.)、]\s+/,'').replace(/^\[[ xX]?\]\s+/,'').trim()
  if(!line)continue
  let project=''
  const pm=line.match(/^[[【]([^\]】]{1,40})[\]】]\s*(.+)$/)
  if(pm){project=pm[1].trim();line=pm[2].trim()}
  const parsed=quickParse(line,now)
  out.push({name:line.slice(0,100),project,owner:parsed.owner||'',waiting:!!parsed.waiting,high:!!parsed.high,times:parsed.times||[],cycle:parsed.cycle||'none',selected:true})
 }
 return out
}
export function ownerDigest(tasks,owner,now=Date.now(),{escalate=false}={}){
 const target=(owner||'').trim().toLowerCase()
 const items=tasks.filter(t=>!t.done&&(t.owner||'').trim().toLowerCase()===target)
  .sort((a,b)=>rank(b,now)-rank(a,now)||(due(a)||Infinity)-(due(b)||Infinity))
 if(!items.length)return ''
 const label=items[0].owner.trim()
 const fmtDay=ms=>new Date(ms).toLocaleDateString('zh-TW',{month:'numeric',day:'numeric'})
 const zhLines=items.map((t,i)=>{
  const meta=[]
  if(t.project)meta.push(t.project)
  if(t.blocked)meta.push('卡關'+(t.blockerNote?'：'+t.blockerNote:''))
  if(overdue(t,now))meta.push('已逾期')
  else if(t.deadline)meta.push('期限 '+fmtDay(t.deadline))
  if(t.waiting)meta.push('等待 '+daysWaiting(t,now)+' 天')
  if(t.slips)meta.push('已延期 '+t.slips+' 次')
  if(t.nextStep)meta.push('下一步：'+t.nextStep)
  if(escalate&&t.history?.length)meta.push('最新紀錄：'+t.history[0].note)
  return `${i+1}. ${t.name}`+(meta.length?'（'+meta.join(' · ')+'）':'')
 }).join('\n')
 const enLines=items.map((t,i)=>{
  const meta=[]
  if(t.project)meta.push(t.project)
  if(t.blocked)meta.push('BLOCKED'+(t.blockerNote?': '+t.blockerNote:''))
  if(overdue(t,now))meta.push('Overdue')
  else if(t.deadline)meta.push('Due '+fmtDay(t.deadline))
  if(t.waiting)meta.push('Waiting '+daysWaiting(t,now)+'d')
  if(t.slips)meta.push('Slipped x'+t.slips)
  if(t.nextStep)meta.push('Next: '+t.nextStep)
  if(escalate&&t.history?.length)meta.push('Latest: '+t.history[0].note)
  return `${i+1}. ${t.name}`+(meta.length?' ('+meta.join(' · ')+')':'')
 }).join('\n')
 if(escalate){
  return `[升級追蹤 / Escalation] ${label} 您好，以下 ${items.length} 項事項已逾期／卡關或等待較久，影響專案時程，請優先確認解除阻塞計畫與明確完成時間，如需主管協調請直接告知，謝謝！\n${zhLines}\n\n[Escalation] Hi ${label}, the ${items.length} item(s) below are blocked, overdue, or waiting on feedback and are impacting the schedule. Please confirm an unblock plan and firm ETA today, or let me know if management support is needed. Thanks!\n${enLines}`
 }
 return `${label} 您好，整理以下 ${items.length} 項需跟進的事項，再請更新目前進度、卡關點及預計完成時間，謝謝！\n${zhLines}\n\nHi ${label}, could you share the latest status, blockers, and ETA for the ${items.length} item(s) below? Thanks!\n${enLines}`
}
export function deferTask(t,targetMs,reason=tr('批次順延'),now=Date.now()){
 const oldDeadline=t.deadline||due(t)||0
 if(t.deadline&&t.deadline<=targetMs)t.deadline=targetMs
 const times=(t.times||[]).slice(0,3)
 const lastIdx=times.reduce((acc,v,i)=>v?i:acc,-1)
 if(lastIdx>=0){
  const diff=targetMs-times[lastIdx]
  let prev=0
  t.times=times.map(v=>{
   if(!v)return null
   const shifted=v+diff
   const next=shifted>prev?shifted:prev+1000
   prev=next
   return next
  })
  // Ensure final non-null stage still lands at targetMs if clamping pushed earlier values.
  const endIdx=t.times.reduce((acc,v,i)=>v?i:acc,-1)
  if(endIdx>=0&&t.times[endIdx]>targetMs){
   t.times[endIdx]=targetMs
   for(let i=endIdx-1;i>=0;i--){
    if(t.times[i]&&t.times[i]>=t.times[i+1])t.times[i]=t.times[i+1]-1000
   }
  }
 }else{
  t.later=targetMs
 }
 if(t.follow&&t.follow<=targetMs)t.follow=targetMs
 if(t.deadline&&oldDeadline&&t.deadline>oldDeadline)recordSlip(t,oldDeadline,t.deadline,reason,now)
 t.ack=false
}
export function pruneTrash(trash=[],now=Date.now()){
 if(!Array.isArray(trash))return []
 const cutoff=now-7*86400000
 return trash.filter(e=>e&&typeof e==='object'&&e.task&&Number.isSafeInteger(e.deletedAt)&&e.deletedAt>=cutoff)
  .sort((a,b)=>b.deletedAt-a.deletedAt).slice(0,50)
}
export function buildReport(tasks,{listId='all',range='week',format='text',now=Date.now()}={}){
 const startDate=new Date(now)
 if(range==='week'){startDate.setDate(startDate.getDate()-(startDate.getDay()+6)%7);startDate.setHours(0,0,0,0)}
 else if(range==='7d')startDate.setTime(now-7*86400000)
 else if(range==='14d')startDate.setTime(now-14*86400000)
 else if(range==='month'){startDate.setDate(1);startDate.setHours(0,0,0,0)}
 const start=+startDate
 const pool=listId==='all'?tasks:tasks.filter(t=>t.list===listId)
 const grouped=[
  [tr('本週完成 / Completed'),t=>t.done&&t.completed>=start],
  [tr('逾期 / Overdue'),t=>overdue(t,now)],
  [tr('等待回覆 / Awaiting reply'),t=>!t.done&&t.waiting],
  [tr('其他待辦 / Other open items'),t=>!t.done&&!overdue(t,now)&&!t.waiting]
 ]
 let text
 if(format==='markdown'){
  text=grouped.map(([title,f])=>{
   const items=pool.filter(f)
   return `### ${title} (${items.length})\n`+(items.map(t=>`- ${t.project?'['+t.project+'] ':''}${t.name}`+(t.owner?' — '+t.owner:'')+(t.history?.length?' · '+t.history[0].note:'')).join('\n')||tr('- （無）'))
  }).join('\n\n')
 }else if(format==='table'){
  const clean=s=>String(s||'').replace(/\|/g,'/').replace(/\r?\n/g,' ')
  const lines=[tr('| 狀態 | 專案 | 待辦 | 負責人 | 備註 |'),'| --- | --- | --- | --- | --- |']
  for(const [title,f] of grouped){
   for(const t of pool.filter(f)){
    lines.push(`| ${clean(title.split(' / ')[0])} | ${clean(t.project)} | ${clean(t.name)} | ${clean(t.owner)} | ${clean(t.history?.[0]?.note||t.nextStep)} |`)
   }
  }
  text=lines.join('\n')
 }else{
  text=grouped.map(([title,f])=>{
   const items=pool.filter(f)
   return title+' ('+items.length+')\n'+items.map(t=>'• '+t.name+(t.owner?' — '+t.owner:'')+(t.history?.length?' · '+t.history[0].note:'')).join('\n')
  }).join('\n\n')
 }
 return {start,text}
}
export function toggle(tasks,t,now,id){
 if(t.done){
  const child=tasks.find(x=>x.origin===t.id)
  if(child)throw Error(tr('下一期已建立。若要還原，請先移除下一期。'))
  t.done=false;t.completed=null
  return
 }
 if(t.cycle&&t.cycle!=='none'&&due(t)){
  const base=due(t),anchor=t.anchor||new Date(base).getDate()
  let target=base
  do{target=roll(target,t.cycle,t.count,anchor)}while(target<=now)
  const times=t.times.map(x=>x?target-(base-x):null)
  tasks.unshift({...t,id,origin:t.id,anchor,times,deadline:t.deadline?target+(t.deadline-base):null,sourceId:null,created:now,since:t.waiting?now:null,follow:null,
   steps:(t.steps||[]).map(s=>({...s,done:false})),history:[],resolvedBlock:false,later:null,ack:false})
 }
 t.done=true;t.completed=now;t.later=null
}
export function quickParse(text,now=Date.now()){
 const result={name:text,times:[]}
 const owner=text.match(/(?:請|找|提醒|(?<![\w.-])@)\s*([a-zA-Z][\w.-]*|[\u4e00-\u9fff]{2,4}(?=確認|回覆|處理|提供))/)
 if(owner){result.owner=owner[1];result.waiting=true}
 if(/重要|緊急|優先/.test(text))result.high=true
 const day=text.includes('後天')?2:text.includes('明天')?1:0
 const digits='零一二三四五六七八九'
 const number=s=>{
  if(/^\d+$/.test(s))return Number(s)
  if(s==='兩')return 2
  if(s==='十')return 10
  if(s.startsWith('十'))return 10+digits.indexOf(s[1])
  return digits.indexOf(s)
 }
 for(const match of text.replace(/中午(?![\d一二兩三四五六七八九十])/g,'中午12點').matchAll(/(早上|上午|中午|下午|晚上)?\s*(十[一二]|[一二兩三四五六七八九十]|\d{1,2})(?:點(半|\d{1,2})?|[:：](\d\d)(?!\d))/g)){
  let h=number(match[2]),m=match[3]==='半'?30:Number(match[3]||match[4]||0),extraDay=0
  if(match[1]==='晚上'&&h===12){h=0;extraDay=1}
  else if(['中午','下午','晚上'].includes(match[1])&&h>=1&&h<12)h+=12
  else if(['早上','上午'].includes(match[1])&&h===12)h=0
  if(h<0||h>23||m>59)continue
  const d=new Date(now);d.setDate(d.getDate()+day+extraDay);d.setHours(h,m,0,0)
  if(+d>now&&!result.times.includes(+d))result.times.push(+d)
 }
 result.times.sort((a,b)=>a-b)
 result.times=result.times.slice(0,3)
 if(/每個工作日|工作日/.test(text))result.cycle='workday'
 else if(/每天|每日/.test(text))result.cycle='day'
 if(/每週|每周/.test(text))result.cycle='week'
 if(/每月/.test(text))result.cycle='month'
 return result
}
export function alerts(tasks,now=Date.now()){
 const jobs=[]
 for(const t of tasks){
  if(t.done)continue
  schedule(t).forEach((time,i)=>{
   if(!time)return
   const repeat=!!(t.nag&&!t.ack&&time===due(t)&&i<3)
   const dueAt=repeat&&time<=now?time+(Math.floor((now-time)/600000)+1)*600000:time
   const label=[tr('準備'),tr('跟進'),tr('最後提醒'),tr('延後提醒'),tr('追蹤回覆')][i]
   if(dueAt>now)jobs.push({tag:t.id+'-'+i,due:dueAt,body:t.name+' · '+label,repeat})
  })
 }
 return jobs
}
export function readBackup(raw){
 const check=x=>{if(!x)throw Error(tr('備份格式錯誤或資料不完整，未套用。'))}
 const string=(s,len=500)=>typeof s==='string'&&s.length<=len
 const id=s=>typeof s==='string'&&/^[a-f0-9-]{32,36}$/i.test(s)
 const date=d=>d==null||(Number.isSafeInteger(d)&&d>0&&d<253402300800000)
 const {lists,tasks,bundles,templates,presets}=raw
 check([lists,tasks,bundles,templates,presets].every(Array.isArray)&&lists.length)
 check(lists.every(l=>id(l.id)&&string(l.name,24)&&/^#[a-f0-9]{6}$/i.test(l.color)))
 check(new Set(lists.map(l=>l.id)).size===lists.length)
 check(templates.every(s=>string(s,24)))
 check(bundles.every(b=>string(b.name,60)&&Array.isArray(b.steps)&&b.steps.every(x=>string(x,160))))
 check(presets.every(p=>string(p.name)&&Number.isInteger(p.a)&&Number.isInteger(p.b)&&p.a>p.b&&p.b>0))
 check(new Set(tasks.map(t=>t.id)).size===tasks.length)
 for(const t of tasks){
  check(id(t.id)&&lists.some(l=>l.id===t.list)&&string(t.name,100)&&t.name.trim().length>0&&typeof t.done==='boolean')
  check(Array.isArray(t.times)&&t.times.length<=3&&[...t.times,t.later,t.follow,t.completed,t.since,t.deadline].every(date))
  const times=t.times.filter(Boolean)
  check(times.every((x,i)=>!i||x>times[i-1]))
  for(const k of ['project','nextStep','priority','status','source','sourceId','sender'])check(t[k]==null||string(t[k],4000))
  check(t.link==null||string(t.link,500))
  check(t.blocked==null||typeof t.blocked==='boolean')
  check(t.blockerNote==null||string(t.blockerNote,200))
  check(t.slips==null||(Number.isInteger(t.slips)&&t.slips>=0&&t.slips<=999))
  check(!t.owner||string(t.owner,50))
  check(!t.cycle||Object.hasOwn(cycles,t.cycle))
  check(t.count==null||(Number.isInteger(t.count)&&t.count>0&&t.count<=3650))
  check(!t.anchor||(Number.isInteger(t.anchor)&&t.anchor>0&&t.anchor<=31))
  check(!t.steps||(Array.isArray(t.steps)&&t.steps.every(s=>s&&typeof s==='object'&&string(s.name,160)&&typeof s.done==='boolean')))
  check(!t.history||(Array.isArray(t.history)&&t.history.every(h=>h&&typeof h==='object'&&date(h.at)&&string(h.note))))
 }
 const hhmm=s=>typeof s==='string'&&/^\d{2}:\d{2}$/.test(s)
 const quiet=raw.quiet&&typeof raw.quiet==='object'&&typeof raw.quiet.enabled==='boolean'&&hhmm(raw.quiet.start)&&hhmm(raw.quiet.end)?{enabled:raw.quiet.enabled,start:raw.quiet.start,end:raw.quiet.end,weekends:Boolean(raw.quiet.weekends)}:null
 const morning=raw.morning&&typeof raw.morning==='object'&&typeof raw.morning.enabled==='boolean'&&hhmm(raw.morning.time)?{enabled:raw.morning.enabled,time:raw.morning.time}:null
 const trash=pruneTrash(raw.trash).filter(e=>{
  const t=e.task
  return t&&id(t.id)&&lists.some(l=>l.id===t.list)&&string(t.name,100)&&Array.isArray(t.times)&&t.times.length<=3
 })
 const pm=raw.pm||{}
 check(typeof pm==='object'&&!Array.isArray(pm))
 if(pm.weights)check(Array.isArray(pm.weights)&&pm.weights.length===5&&pm.weights.every(x=>Number.isInteger(x)&&x>=0&&x<=100))
 if(pm.levels)check(Array.isArray(pm.levels)&&pm.levels.length===3&&pm.levels.every((x,i)=>Number.isInteger(x)&&x>0&&x<=100&&(!i||x>pm.levels[i-1])))
 if(pm.rules)check(Array.isArray(pm.rules)&&pm.rules.length===4&&pm.rules.every((x,i)=>Number.isInteger(x)&&x>0&&x<=365&&(!i||x>pm.rules[i-1])))
 if(pm.decisions)check(Array.isArray(pm.decisions)&&pm.decisions.every(d=>id(d.id)&&typeof d.title==='string'&&typeof d.project==='string'))
 const room=raw.room||{owned:[],display:[]}
 check([room.owned,room.display].every(arr=>Array.isArray(arr)&&arr.every(x=>string(x,30))))
 return {room,pm,lists,tasks,bundles,templates,presets,form:Number.isInteger(raw.form)?raw.form:null,outfit:typeof raw.outfit==="string"?raw.outfit:"auto",
  ...(typeof raw.buddy==='string'?{buddy:raw.buddy}:{}),
  ...(['auto','light','dark'].includes(raw.theme)?{theme:raw.theme}:{}),
  ...(quiet?{quiet}:{}),...(morning?{morning}:{}),
  ...(raw.trash!==undefined?{trash}:{})
 }
}

export function growth(done){
 const level=1+Math.floor(done/3)
 return {level,xp:10*(done%3),remaining:3-done%3,stage:Math.min(3,level-1)}
}

// Rewards are derived from retained completions, including restored backups.
export function journey(tasks,now=Date.now()){
 const completed=tasks.filter(t=>t.done)
 const done=completed.length
 const days=new Map()
 const projectSet=new Set()
 let highDone=0
 for(const t of completed){
  if(t.high)highDone++
  const proj=(t.project||'').trim().toLowerCase()
  if(proj)projectSet.add(proj)
  if(!t.completed||t.completed>now)continue
  const d=new Date(t.completed)
  const key=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
  if(!days.has(key))days.set(key,{count:0,lists:new Set()})
  const day=days.get(key)
  day.count++
  day.lists.add(t.list)
 }
 const td=new Date(now)
 const todayKey=`${td.getFullYear()}-${String(td.getMonth()+1).padStart(2,'0')}-${String(td.getDate()).padStart(2,'0')}`
 const today=days.get(todayKey)
 const n=today?.count||0
 let best=0,span=0
 for(const day of days.values()){
  best=Math.max(best,day.count)
  span=Math.max(span,day.lists.size)
 }
 // Compute longest consecutive-day streak using UTC day index so DST cannot break runs.
 const dayNums=Array.from(days.keys(),k=>{const [y,m,d]=k.split('-').map(Number);return Math.floor(Date.UTC(y,m-1,d)/86400000)}).sort((a,b)=>a-b)
 let bestStreak=0,run=0
 for(let i=0;i<dayNums.length;i++){
  run=i&&dayNums[i]===dayNums[i-1]+1?run+1:1
  if(run>bestStreak)bestStreak=run
 }
 const projects=projectSet.size
 const dayCount=days.size
 return {done,form:done>=24?2:done>=12?1:0,
  stats:{days:dayCount,bestStreak,highDone,projects},
  quests:[[tr('晨光起步'),tr('完成一項待辦'),n,1],[tr('穩定前進'),tr('完成三項待辦'),n,3],[tr('雙線出擊'),tr('在兩個清單各完成一項'),today?.lists.size||0,2]],
  badges:[
   ['sun',tr('初次出發'),tr('完成首項待辦'),done>=1,'',Math.min(done,1),1],
   ['star',tr('一鼓作氣'),tr('一天完成三項'),best>=3,tr('紅結'),Math.min(best,3),3],
   ['list',tr('左右開弓'),tr('同日完成兩份清單的待辦'),span>=2,tr('新芽'),Math.min(span,2),2],
   ['calendar-days',tr('日積月累'),tr('累積七天完成待辦'),dayCount>=7,tr('月冠'),Math.min(dayCount,7),7],
   ['circle-check',tr('森林守護'),tr('完成 12 項'),done>=12,tr('森翼進化'),Math.min(done,12),12],
   ['star',tr('星空領航'),tr('完成 24 項'),done>=24,tr('星耀進化'),Math.min(done,24),24],
   ['repeat',tr('七日連擊'),tr('連續 7 天完成待辦'),bestStreak>=7,tr('藍披風'),Math.min(bestStreak,7),7],
   ['calendar-days',tr('半月行者'),tr('累積 14 天完成待辦'),dayCount>=14,tr('探險帽'),Math.min(dayCount,14),14],
   ['calendar-days',tr('月度常勝'),tr('累積 30 天完成待辦'),dayCount>=30,tr('金眼鏡'),Math.min(dayCount,30),30],
   ['sun',tr('六十堅持'),tr('累積 60 天完成待辦'),dayCount>=60,tr('日輪光環'),Math.min(dayCount,60),60],
   ['repeat',tr('三十連勝'),tr('連續 30 天完成待辦'),bestStreak>=30,tr('火羽飾'),Math.min(bestStreak,30),30],
   ['circle-check',tr('五十里程'),tr('累積完成 50 項待辦'),done>=50,tr('翡翠徽章'),Math.min(done,50),50],
   ['star',tr('百項大師'),tr('累積完成 100 項待辦'),done>=100,tr('星辰權杖'),Math.min(done,100),100],
   ['star',tr('雙百傳奇'),tr('累積完成 200 項待辦'),done>=200,tr('銀河披肩'),Math.min(done,200),200],
   ['alarm-clock',tr('關鍵戰神'),tr('完成 10 項重要待辦'),highDone>=10,tr('勇者盾牌'),Math.min(highDone,10),10],
   ['users',tr('專案統帥'),tr('完成 3 個不同專案的待辦'),projects>=3,tr('指揮旗幟'),Math.min(projects,3),3]
  ],
  gear:[
   ['scarf',tr('綠巾'),done>=3,tr('完成 3 項')],
   ['star',tr('星徽'),done>=6,tr('完成 6 項')],
   ['crown',tr('皇冠'),done>=9,tr('完成 9 項')],
   ['bow',tr('紅結'),best>=3,tr('一天完成 3 項')],
   ['leaf',tr('新芽'),span>=2,tr('同日完成兩份清單的待辦')],
   ['moon',tr('月冠'),dayCount>=7,tr('累積 7 天完成待辦')],
   ['cape',tr('藍披風'),bestStreak>=7,tr('連續 7 天完成待辦')],
   ['hat',tr('探險帽'),dayCount>=14,tr('累積 14 天完成待辦')],
   ['glasses',tr('金眼鏡'),dayCount>=30,tr('累積 30 天完成待辦')],
   ['halo',tr('日輪光環'),dayCount>=60,tr('累積 60 天完成待辦')],
   ['phoenix',tr('火羽飾'),bestStreak>=30,tr('連續 30 天完成待辦')],
   ['emerald',tr('翡翠徽章'),done>=50,tr('累積完成 50 項待辦')],
   ['wand',tr('星辰權杖'),done>=100,tr('累積完成 100 項待辦')],
   ['galaxy',tr('銀河披肩'),done>=200,tr('累積完成 200 項待辦')],
   ['shield',tr('勇者盾牌'),highDone>=10,tr('完成 10 項重要待辦')],
   ['banner',tr('指揮旗幟'),projects>=3,tr('完成 3 個不同專案的待辦')]
  ]}
}
