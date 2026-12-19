export const cycles={none:'不重複',day:'每天',week:'每週',month:'每月',custom:'自訂天數'}
export const due=t=>t.times.filter(Boolean).at(-1)||0
export const schedule=t=>[...t.times.slice(0,3),...Array(Math.max(0,3-t.times.length)).fill(null),t.later,t.follow]
export const overdue=(t,now=Date.now())=>!t.done&&[t.deadline||due(t),t.follow].some(x=>x&&x<=now)
export const daysWaiting=(t,now=Date.now())=>Math.max(0,Math.floor((now-(t.since||now))/86400000))
export function rank(t,now=Date.now()){
 return (overdue(t,now)?100:0)+(t.high?30:0)+(t.waiting?Math.min(20,daysWaiting(t,now)):0)
}
export function roll(time,mode,count,anchor){
 const d=new Date(time)
 if(mode==='month'){
  d.setMonth(d.getMonth()+1,1)
  d.setDate(Math.min(anchor||new Date(time).getDate(),new Date(d.getFullYear(),d.getMonth()+1,0).getDate()))
 }else d.setDate(d.getDate()+(mode==='week'?7:mode==='custom'?Math.max(1,Number(count)||1):1))
 return +d
}
export function toggle(tasks,t,now,id){
 if(t.done){
  const child=tasks.find(x=>x.origin===t.id)
  if(child)throw Error('下一期已建立。若要還原，請先移除下一期。')
  t.done=false;t.completed=null
  return
 }
 if(t.cycle&&t.cycle!=='none'&&due(t)){
  const base=due(t),anchor=t.anchor||new Date(base).getDate()
  let target=base
  do{target=roll(target,t.cycle,t.count,anchor)}while(target<=now)
  const times=t.times.map(x=>x?target-(base-x):null)
  tasks.unshift({...t,id,origin:t.id,anchor,times,deadline:t.deadline?target+(t.deadline-base):null,sourceId:null,created:now,since:t.waiting?now:null,follow:null,
   steps:(t.steps||[]).map(s=>({...s,done:false})),history:[],later:null,ack:false})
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
 if(/每天|每日/.test(text))result.cycle='day'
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
   const label=['準備','跟進','最後提醒','延後提醒','追蹤回覆'][i]
   if(dueAt>now)jobs.push({tag:t.id+'-'+i,due:dueAt,body:t.name+' · '+label,repeat})
  })
 }
 return jobs
}
export function readBackup(raw){
 const check=x=>{if(!x)throw Error('備份格式錯誤或資料不完整，未套用。')}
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
  check(!t.owner||string(t.owner,50))
  check(!t.cycle||Object.hasOwn(cycles,t.cycle))
  check(t.count==null||(Number.isInteger(t.count)&&t.count>0&&t.count<=3650))
  check(!t.anchor||(Number.isInteger(t.anchor)&&t.anchor>0&&t.anchor<=31))
  check(!t.steps||(Array.isArray(t.steps)&&t.steps.every(s=>s&&typeof s==='object'&&string(s.name,160)&&typeof s.done==='boolean')))
  check(!t.history||(Array.isArray(t.history)&&t.history.every(h=>h&&typeof h==='object'&&date(h.at)&&string(h.note))))
 }
 return {lists,tasks,bundles,templates,presets,form:Number.isInteger(raw.form)?raw.form:null,outfit:typeof raw.outfit==="string"?raw.outfit:"auto",...(typeof raw.buddy==='string'?{buddy:raw.buddy}:{})}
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
 for(const t of completed){
  if(!t.completed||t.completed>now)continue
  const key=new Date(t.completed).toDateString()
  if(!days.has(key))days.set(key,{count:0,lists:new Set()})
  const day=days.get(key)
  day.count++
  day.lists.add(t.list)
 }
 const today=days.get(new Date(now).toDateString())
 const n=today?.count||0
 let best=0,span=0
 for(const day of days.values()){
  best=Math.max(best,day.count)
  span=Math.max(span,day.lists.size)
 }
 return {done,form:done>=24?2:done>=12?1:0,
  quests:[['晨光起步','完成一項待辦',n,1],['穩定前進','完成三項待辦',n,3],['雙線出擊','在兩個清單各完成一項',today?.lists.size||0,2]],
  badges:[['sun','初次出發','完成首項待辦',done>=1],['star','一鼓作氣','一天完成三項',best>=3],['list','左右開弓','同日完成兩份清單的待辦',span>=2],['calendar-days','日積月累','累積七天完成待辦',days.size>=7],['circle-check','森林守護','完成 12 項',done>=12],['star','星空領航','完成 24 項',done>=24]],
  gear:[['scarf','綠巾',done>=3,'完成 3 項'],['star','星徽',done>=6,'完成 6 項'],['crown','皇冠',done>=9,'完成 9 項'],['bow','紅結',best>=3,'一天完成 3 項'],['leaf','新芽',span>=2,'同日完成兩份清單的待辦'],['moon','月冠',days.size>=7,'累積 7 天完成待辦']]}
}
