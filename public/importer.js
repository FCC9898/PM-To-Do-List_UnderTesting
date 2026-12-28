import {tr} from './language.js'
export const promptText=`請閱讀這封 Outlook 郵件與歷史往來，只列出仍未完成的行動項目，每項一列。請只回覆表格，使用下列七個欄位：
Project | Action Item | Owner | Deadline | Priority | Status | Next Step
日期請用 YYYY-MM-DD，已知時間時加上 HH:mm（24 小時制，當地時間）。優先度為 High、Medium、Low。狀態為 Open、In progress 或 Waiting。未知內容填 TBD，請勿猜測負責人或期限。不要包含郵件內文、簽名或額外說明。`
export const headings=['Project','Action Item','Owner','Deadline','Priority','Status','Next Step']
const fields=['project','name','owner','deadline','priority','status','nextStep']
const aliases=[
 'project|projectname|專案|專案名稱|項目名稱|项目|项目名称',
 'actionitem|actionitems|action|task|taskname|title|subject|待辦|待辦事項|任務|任務名稱|行動項目|行動事項|工作項目|主旨|行動|事项|待办事项|任务|行动项',
 'owner|assignee|assignedto|responsible|負責人|負責單位|承辦人|責任人|负责人',
 'deadline|due|duedate|dueby|date|截止日|截止時間|截止日期|到期日|期限|完成期限|預計完成日|截止日期時間',
 'priority|優先度|優先級|優先順序|優先程度|重要性|优先级',
 'status|state|狀態|進度|状态','nextstep|nextsteps|nextaction|下一步|下個動作|後續行動|下一步行動|后续行动']
export const norm=x=>String(x??'').normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ')
const key=x=>norm(x).replace(/[\s*_.#\-:()]/g,'')
const clean=x=>/^(?:tbd|tbc|n\/a|none|未定|待定|待確認|不詳|未知|無|[-—–]+)$/i.test(String(x).trim())?'':String(x??'').trim()
export const finished=s=>/^(done|closed|complete|completed|已完成|完成|結案|已結案|取消|已取消|cancelled|canceled)$/i.test(norm(s))
export const waiting=s=>/^(waiting|pending|waiting for reply|awaiting reply|待回覆|等待回覆|待回復|待追蹤)$/i.test(norm(s))
export function localText(ms){
 const d=new Date(ms)
 return new Date(ms-d.getTimezoneOffset()*60000).toISOString().slice(0,16)
}
export function dateText(value){
 if(value instanceof Date)return value.toISOString().slice(0,16).replace(/T00:00$/,'')
 const s=clean(value).normalize('NFKC')
 if(!s)return ''
 const match=s.match(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?(?:[ T]+(\d{1,2}):(\d\d)(?::\d\d)?)?$/)
 if(!match)return s
 const [,y,m,d,h,min]=match
 return [y,m.padStart(2,'0'),d.padStart(2,'0')].join('-')+(h?'T'+h.padStart(2,'0')+':'+min:'')
}
export function parseDeadline(value,hour='17:00'){
 if(!value)return null
 const s=dateText(value)
 if(!s)return null
 const text=s.length===10?s+'T'+hour:s
 const ms=Date.parse(text)
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text)||!Number.isFinite(ms)||ms<=0||localText(ms)!==text)return NaN
 return ms
}
export function normalizeRow(raw){
 const row=Object.fromEntries(fields.map(k=>[k,k==='deadline'?dateText(raw[k]):clean(raw[k])]))
 row.priority=({high:'High','高':'High','緊急':'High',urgent:'High',p0:'High',p1:'High',medium:'Medium','中':'Medium',normal:'Medium','一般':'Medium',p2:'Medium',low:'Low','低':'Low',p3:'Low'})[norm(row.priority)]||''
 return {...row,source:raw.source||'',sourceId:raw.sourceId||'',sender:raw.sender||'',note:raw.note||''}
}
export function fromTable(matrix,source='Copilot'){
 let headers,idx
 const result=[]
 for(const cells of matrix){
  if(!Array.isArray(cells)||cells.every(x=>x==null||!String(x).trim()))continue
  const map=cells.map(x=>fields[aliases.findIndex(set=>set.split('|').includes(key(x)))])
  if(map.includes('name')&&(!headers||map.filter(Boolean).length>1)){
   headers=map;idx=map.indexOf('name');continue
  }
  if(!headers||!cells[idx]||/^:?-{2,}:?$/.test(String(cells[idx]).trim()))continue
  if(cells.length===1&&headers.length>1)continue
  const obj={source}
  headers.forEach((h,i)=>{if(h)obj[h]=cells[i]})
  const row=normalizeRow(obj)
  if(row.name)result.push(row)
 }
 if(!result.length)throw Error(tr('找不到待辦。請保留 Action Item 或「待辦事項」欄位標題和至少一列內容。'))
 if(result.length>500)throw Error(tr('一次最多預覽 500 項，請分批匯入。'))
 return result
}
export function duplicates(row,existing){
 return existing.find(t=>{
  if(row.sourceId&&t.sourceId)return row.sourceId===t.sourceId
  return norm(t.name)===norm(row.name)&&(!row.project||!t.project||norm(row.project)===norm(t.project))
 })
}
export function classify(rows,existing){
 const seen=[]
 return rows.map(r=>{
  const match=duplicates(r,existing)
  const repeated=duplicates(r,seen)
  const skip=!!match||!!repeated||finished(r.status)||Number.isNaN(parseDeadline(r.deadline))
  if(!skip)seen.push(r)
  return {match,repeated:!!repeated,skip}
 })
}
export function makeTasks(rows,existing,{list,offsets=[],hour='17:00',at=Date.now(),uuid=()=>crypto.randomUUID()}){
 const adds=[],updates=new Map()
 for(const candidate of rows){
  if(!candidate.selected)continue
  const row={...candidate,...normalizeRow(candidate)}
  const old=duplicates(row,existing)
  const title=row.name.trim(),deadline=parseDeadline(row.deadline,hour)
  if(row.sourceId.length>4000||row.sender.length>4000)throw Error(tr('郵件識別碼或寄件人欄位過長。'))
  if(!title||title.length>100||row.owner.length>50||row.project.length>120||row.status.length>80||row.nextStep.length>1000)throw Error(tr('請檢查名稱（1–100 字）、負責人（50 字）、專案（120 字）、狀態（80 字）與下一步（1000 字）。'))
  if(Number.isNaN(deadline))throw Error(tr('請修正期限或填 TBD。日期須含年份。'))
  if(duplicates(row,[...adds,...updates.values()]))throw Error(tr('同一批次有重複項目，請取消其中一項。'))
  if(old&&(!row.update||old.id!==row.update))throw Error(tr('已有相符待辦，請選擇更新或取消勾選。'))
  if(row.update&&!old)throw Error(tr('比對結果已變更，請重新確認。'))
  if(old?.done||finished(row.status))throw Error(tr('已完成或取消的項目不會重新建立。'))
  if(old&&updates.has(old.id))throw Error(tr('同一筆待辦只能更新一次。'))
  const t=old?{...old}:{id:uuid(),list,created:at,done:false,times:[],steps:[],history:[]}
  t.name=title
  for(const k of ['project','owner','priority','status','nextStep','sourceId','sender'])if(row[k])t[k]=row[k]
  t.source=row.source
  if(row.priority)t.high=row.priority==='High'
  if(row.status){
   t.waiting=!!t.owner&&waiting(row.status)
   t.since=t.waiting?(old?.waiting&&old.owner===t.owner?old.since:at):null
   if(!t.waiting)t.follow=null
  }
  if(deadline){
   if(old?.deadline&&deadline>old.deadline){
    t.slips=(old.slips||0)+1
    t.history=[{at,note:tr`期限由 ${localText(old.deadline).slice(0,10)} 延至 ${localText(deadline).slice(0,10)}（匯入更新）`},...(old.history||[])]
   }
   t.deadline=deadline
   if(offsets.length){
    t.times=[null,null,null]
    offsets.forEach((minutes,i)=>{
     const time=deadline-minutes*60000
     if(time>at)t.times[3-offsets.length+i]=time
    })
    t.ack=false
    if(!t.times.some(Boolean))t.nag=false
   }
  }
  if(old)updates.set(t.id,t);else adds.push(t)
 }
 if(!adds.length&&!updates.size)throw Error(tr('請至少勾選一項可匯入的待辦。'))
 return {tasks:[...adds,...existing.map(t=>updates.get(t.id)||t)],added:adds.length,updated:updates.size}
}
