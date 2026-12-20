import {installCenter} from './center.js'
import {journey,growth,readBackup,alerts,schedule,cycles,due,overdue,rank,daysWaiting,toggle,quickParse,todayAt,nextWorkday,nextMonday,ownerGroups,projectGroups,ownerDigest,deferTask,pruneTrash,buildReport,recordSlip,projectHealth,projectSummaryText,lookahead,parseMeetingNotes} from './workflow.js'
import icons from './icons.js'
const $=s=>document.querySelector(s)
const icon=n=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[n]}</svg>`
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const uid=()=>crypto.randomUUID?.()??Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
const fmt=d=>new Date(d).toLocaleString('zh-TW',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})
const local=d=>d?new Date(d-new Date(d).getTimezoneOffset()*60000).toISOString().slice(0,16):''
const colors=['#47a18b','#ec9a5d','#8290ce','#d97c91','#d3b043']
const views={all:['inbox','全部待辦'],today:['sun','今天'],late:['alarm-clock','已逾期'],waiting:['clock','等待回覆'],high:['star','重要事項'],future:['calendar-days','即將到來'],done:['circle-check','已完成']}
const desktop=window.daylistDesktop
const initial=desktop?.load()
const animalBuddies={fox:'小狐',cat:'小貓',panda:'熊貓',bunny:'小兔',bear:'小熊',owl:'小鴞'}
const robotBuddies={bit:'小比',nova:'諾娃',gear:'齒輪',volt:'伏特',echo:'回音',aegis:'神盾'}
const animeBuddies={momo:'桃桃',sora:'晴空',yuna:'柚奈',ren:'蓮',haru:'晴陽',kuro:'黑羽'}
const buddies={...animalBuddies,...robotBuddies,...animeBuddies}
const customFaceKeys=new Set([...Object.keys(robotBuddies),...Object.keys(animeBuddies)])
const buddyKey=()=>Object.hasOwn(buddies,state.buddy)?state.buddy:'fox'
function loadLocal(){
 try{const raw=localStorage.getItem('daylist');return raw?JSON.parse(raw):null}catch{return null}
}
const state=(desktop?initial.data:loadLocal())||{tasks:[],lists:['個人','工作','生活'].map((name,i)=>({name,id:uid(),color:colors[i]})),templates:['喝水','運動','買日用品'],enabled:false}
if(desktop){
 state.autoStart=initial.autoStart
 state.sound??=true
 if(!initial.data)state.enabled=true
}
state.company??=!!desktop
state.bundles??=[
 {name:'缺陷追蹤',steps:['確認問題描述與重現步驟','確認負責人','收集 Log','分析根本原因','確認修正計畫','安排回歸測試','確認結案']},
 {name:'會議管理',steps:['準備議程','確認與會者','整理會議紀錄','分派行動項目','追蹤結果']},
 {name:'驗證計畫',steps:['確認測試配置','檢查線材與連接埠覆蓋率','安排測試','彙整結果']}
]
state.presets??=[{name:'會議',a:60,b:15},{name:'交付',a:1440,b:120}]
state.theme??=localStorage.getItem('daylistTheme')||'auto'
state.quiet??={enabled:false,start:'18:30',end:'08:30',weekends:true}
state.morning??={enabled:false,time:'09:00'}
state.trash=pruneTrash(state.trash)
let current='all',chosen=state.lists[0].id,draft=[],byTime=false,timer,recognition,batchMode=false,selectedIds=new Set(),filterOpen=false,filterProject='',filterOwner='',filterState='',presenting=false
const isPersonalList=l=>/^(個人|生活|personal|life)$/i.test((l?.name||'').trim())
function applyTheme(){
 const t=state.theme||'auto'
 if(t==='auto')delete document.documentElement.dataset.theme
 else document.documentElement.dataset.theme=t
 const btn=$('#themeBtn')
 if(btn){
  btn.innerHTML=icon(t==='dark'?'sun':'moon')
  btn.title={auto:'主題：跟隨系統',dark:'主題：深色模式',light:'主題：淺色模式'}[t]||'切換深淺主題'
 }
}
applyTheme()
const list=id=>state.lists.find(l=>l.id===id)
const dot=l=>`<i class="dot" style="background:${l.color}"></i>`
const btn=(a,n,label)=>`<button type="button" data-action="${a}" aria-label="${label}">${icon(n)}</button>`
document.querySelectorAll('[data-icon]').forEach(e=>e.innerHTML=icon(e.dataset.icon))
function toast(msg,actionLabel='',onAction=null){
 const el=$('#toast')
 el.replaceChildren()
 el.textContent=msg
 if(actionLabel&&onAction){
  el.classList.add('hasAction')
  const b=document.createElement('button')
  b.type='button';b.className='toastUndo';b.textContent=actionLabel
  b.onclick=()=>{el.hidden=true;el.classList.remove('hasAction');clearTimeout(timer);onAction()}
  el.appendChild(b)
 }else{
  el.classList.remove('hasAction')
 }
 el.hidden=false
 clearTimeout(timer)
 timer=setTimeout(()=>{el.hidden=true;el.classList.remove('hasAction')},actionLabel?6500:4800)
}
function save(){
 if(desktop){
  const error=desktop.save(state)
  if(error){alert(error);location.reload();return false}
  refresh()
  return
 }
 if(state.enabled&&!state.company)state.pending=true
 localStorage.setItem('daylist',JSON.stringify(state))
 render()
 if(state.enabled||state.cancel)sync()
}
function matches(t,v){
 if(v==='done')return t.done
 if(t.done)return false
 if(v==='late')return overdue(t)
 if(v==='waiting')return t.waiting
 if(v==='high')return t.high
 if(v==='today')return [...schedule(t),t.deadline].some(d=>d&&local(d).slice(0,10)===local(Date.now()).slice(0,10))
 if(v==='future')return [...schedule(t),t.deadline].some(d=>d>Date.now())
 return v==='all'||t.list===v
}
function render(){
 $('#date').textContent=new Date().toLocaleDateString('zh-TW',{year:'numeric',month:'long',day:'numeric',weekday:'long'})
 const nav=(id,mark,label)=>`<button data-view="${id}" class="${id===current?'active':''}">${mark}<span>${esc(label)}</span><small>${state.tasks.filter(t=>matches(t,id)).length}</small></button>`
 $('#views').innerHTML=Object.entries(views).map(([id,[n,label]])=>nav(id,icon(n),label)).join('')
 $('#lists').innerHTML=state.lists.map(l=>`<button data-view="${l.id}" data-personal="${isPersonalList(l)?'1':'0'}" class="${l.id===current?'active':''}">${dot(l)}<span>${esc(l.name)}</span><small>${state.tasks.filter(t=>matches(t,l.id)).length}</small></button>`).join('')
 $('#stats').innerHTML=[['late','逾期'],['today','今日提醒'],['waiting','等待回覆']].map(([v,label])=>`<button data-view="${v}"><b>${state.tasks.filter(t=>matches(t,v)).length}</b>${label}</button>`).join('')
 const dayKey=local(Date.now()).slice(0,10)
 const top=state.tasks.filter(t=>!t.done).sort((a,b)=>rank(b)-rank(a)||(due(a)||Infinity)-(due(b)||Infinity))[0]
 $('#brief').hidden=!top||current!=='all'||localStorage.getItem('briefClosed')===dayKey
 if(!$('#brief').hidden){
  $('#brief').innerHTML=`<button data-action="summary"><strong>今日優先</strong><span>${esc(top.name)}</span></button><button id="dismiss" aria-label="今天不再顯示">${icon('x')}</button>`
  $('#dismiss').onclick=()=>{localStorage.setItem('briefClosed',dayKey);$('#brief').hidden=true}
 }
 const total=state.tasks.length,done=state.tasks.filter(t=>t.done).length
 $('#title').textContent=views[current]?.[1]||list(current)?.name||''
 companion(done)
 $('#progress').textContent=`全部 ${total} 項　·　已完成 ${done} 項`
 $('#bar').style.width=(total?done/total*100:0)+'%'
 $('#chosen').textContent=list(chosen)?.name||state.lists[0].name
 $('#alarm').textContent=draft.some(Boolean)?draft.filter(Boolean).length+' 階段提醒':'設定提醒'
 $('#chips').innerHTML=state.templates.map((s,i)=>`<button data-template="${i}">${esc(s)}</button>`).join('')||'<button data-action="templates">＋ 新增常用</button>'
 const q=$('#search').value.trim().toLowerCase()
 const allProjects=Array.from(new Set(state.tasks.map(t=>(t.project||'').trim()).filter(Boolean))).sort()
 const allOwners=Array.from(new Set(state.tasks.map(t=>(t.owner||'').trim()).filter(Boolean))).sort()
 if(filterProject&&!allProjects.includes(filterProject))filterProject=''
 if(filterOwner&&!allOwners.includes(filterOwner))filterOwner=''
 const activeFilterCount=[filterProject,filterOwner,filterState].filter(Boolean).length
 const fBtn=$('#filterBtn')
 if(fBtn){
  fBtn.setAttribute('aria-pressed',String(filterOpen||activeFilterCount>0))
  fBtn.querySelector('span').textContent=activeFilterCount?`篩選 (${activeFilterCount})`:'篩選'
 }
 const fBox=$('#filters')
 if(fBox){
  fBox.hidden=!filterOpen
  if(filterOpen){
   fBox.innerHTML=`<select id="fProj" aria-label="篩選專案"><option value="">全部專案</option>${allProjects.map(p=>`<option value="${esc(p)}" ${p===filterProject?'selected':''}>${esc(p)}</option>`).join('')}</select>
   <select id="fOwner" aria-label="篩選負責人"><option value="">全部負責人</option>${allOwners.map(o=>`<option value="${esc(o)}" ${o===filterOwner?'selected':''}>${esc(o)}</option>`).join('')}</select>
   <select id="fState" aria-label="篩選狀態"><option value="">全部狀態</option>${[['blocked','卡關 (Blocker)'],['slipped','曾延期'],['late','已逾期'],['waiting','等待回覆'],['high','重要']].map(([k,v])=>`<option value="${k}" ${k===filterState?'selected':''}>${v}</option>`).join('')}</select>
   ${activeFilterCount?'<button type="button" id="fClear">清除篩選</button>':''}`
  }
 }
 const pBar=$('#presentBar')
 if(pBar){
  document.body.classList.toggle('presenting',presenting)
  pBar.hidden=!presenting
  if(presenting){
   pBar.innerHTML=`<span>會議分享模式 · 已隱藏個人清單與角色</span><div class="row" style="gap:6px"><select id="pProj" aria-label="切換專案"><option value="">全部工作專案</option>${allProjects.map(p=>`<option value="${esc(p)}" ${p===filterProject?'selected':''}>${esc(p)}</option>`).join('')}</select><button type="button" id="exitPresent">結束分享</button></div>`
  }
 }
 const nonPersonalCount=state.lists.filter(l=>!isPersonalList(l)).length
 const tasks=state.tasks.filter(t=>{
  if(presenting&&nonPersonalCount>0&&isPersonalList(list(t.list)))return false
  if(filterProject&&(t.project||'').trim()!==filterProject)return false
  if(filterOwner&&(t.owner||'').trim()!==filterOwner)return false
  if(filterState==='blocked'&&!t.blocked)return false
  if(filterState==='slipped'&&!t.slips)return false
  if(filterState==='late'&&!overdue(t))return false
  if(filterState==='waiting'&&!t.waiting)return false
  if(filterState==='high'&&!t.high)return false
  return q?[t.name,t.owner,t.project,t.sender,t.nextStep,t.blockerNote,...(t.steps||[]).map(s=>s.name)].join(' ').toLowerCase().includes(q):matches(t,current)
 })
 const next=t=>Math.min(...schedule(t).filter(d=>d>Date.now()),Infinity)
 if(['waiting','late','high','today'].includes(current))tasks.sort((a,b)=>rank(b)-rank(a))
 if(byTime)tasks.sort((a,b)=>next(a)-next(b))
 $('#heading').textContent=(q?'搜尋結果':current==='done'?'已完成':'待處理')+' · '+tasks.length
 $('#sort span').textContent=byTime?'提醒時間':'新增順序'
 const batchBtn=$('#batchBtn')
 if(batchBtn)batchBtn.setAttribute('aria-pressed',String(batchMode))
 const bar=$('#batchBar')
 if(bar){
  const visibleIds=tasks.filter(t=>!t.done).map(t=>t.id)
  const validSelected=Array.from(selectedIds).filter(id=>visibleIds.includes(id))
  selectedIds=new Set(validSelected)
  const showLateDefer=current==='late'&&visibleIds.length>0&&!batchMode
  bar.hidden=!batchMode&&!showLateDefer
  if(showLateDefer){
   bar.innerHTML=`<span>共 ${visibleIds.length} 項逾期</span><button type="button" class="primary" data-batch="deferLate">全部順延至下個工作日</button>`
  }else if(batchMode){
   bar.innerHTML=`<b>已選 ${selectedIds.size} 項</b><button type="button" data-batch="all">全選</button><button type="button" data-batch="none">清除</button>`+
    (selectedIds.size?`<button type="button" data-batch="today17">順延今天 17:00</button><button type="button" data-batch="workday">順延下個工作日</button><select id="batchList" aria-label="目標清單">${state.lists.map(l=>`<option value="${l.id}">${esc(l.name)}</option>`).join('')}</select><button type="button" data-batch="move">移動</button><button type="button" class="primary" data-batch="complete">完成</button>`:'')
  }
 }
 $('#tasks').innerHTML=tasks.map(t=>{
  const l=list(t.list)||state.lists[0],times=t.times.filter(Boolean),d=next(t)
  const checked=selectedIds.has(t.id)
  return `<article class="row task ${t.done?'done':''}" data-id="${t.id}">
   ${batchMode&&!t.done?`<input type="checkbox" class="batchPick" aria-label="選取待辦" ${checked?'checked':''}>`:''}
   <button class="tick" data-action="toggle" aria-label="${t.done?'還原待辦':'完成待辦'}">${t.done?icon('check'):''}</button>
   <button class="info" data-action="edit"><strong>${esc(t.name)}</strong>${details(t)}<small>${dot(l)} ${esc(l.name)}
   ${times.length||d!==Infinity?icon('alarm-clock')+(d===Infinity?'已到期':fmt(d))+(times.length?' · '+times.length+' 階段':''):''}</small></button>
   ${t.link?btn('openLink','external-link','開啟連結'):''}${!t.done&&t.waiting?btn('track','clock','記錄追蹤'):''}${!t.done?btn('later','alarm-clock','提醒操作'):''}${btn('edit','pencil','編輯待辦')}</article>`
 }).join('')||`<div class="empty">${icon(q?'search':current==='done'?'circle-check':'notebook-pen')}<strong>${q?'找不到符合的待辦':current==='done'?'還沒有完成紀錄':current==='today'?'今天沒有安排提醒':current==='future'?'沒有即將到來的提醒':'清單是空的'}</strong>${q?'換個關鍵字試試看':current==='done'?'勾選完成的待辦會出現在這裡':'輸入待辦、使用語音，或點選常用項目加入'}</div>`
}
const dialog=$('dialog')
function modal(title,html,onSave,label='儲存',extra=''){
 $('#fields').onclick=null;$('#modalTitle').textContent=title
 $('#fields').innerHTML=html
 $('#error').textContent=''
 $('#actions').innerHTML=extra+(onSave?`<button class="primary">${label}</button>`:'')
 $('#editor').onsubmit=async e=>{
  e.preventDefault()
  try{if(onSave&&await onSave()!==false)dialog.close()}
  catch(err){$('#error').textContent=err.message}
 }
 if(!dialog.open)dialog.showModal();dialog.scrollTop=0
}
$('#close').onclick=()=>dialog.close()
function reminders(arr){
 return presets()+'<p>依時間先後設定，空白的階段不會提醒。使用裝置當地時間。</p>'+[0,1,2].map(i=>`<label for="r${i}">第 ${i+1} 階段 · ${['準備','跟進','最後提醒'][i]}</label><div class="row"><input type="datetime-local" id="r${i}" value="${local(arr[i])}">${btn('clear'+i,'x','清除第'+(i+1)+'階段')}</div>`).join('')+(!state.enabled?'<p>尚未開啟通知。請至「通知設定」啟用提醒。</p>':'')
}
function readDate(val){
 if(!val)return null
 const d=new Date(val).getTime()
 if(!Number.isFinite(d)||d<=0||d>=253402300800000||local(d)!==val)throw Error('請選擇有效的日期及時間')
 return d
}
function readTimes(old=[]){
 let prev=0
 return [0,1,2].map(i=>{
  const d=readDate($('#r'+i).value)
  if(d===null)return null
  if(d<=prev)throw Error('下一階段必須晚於前一階段')
  if(d<=Date.now()&&!old.includes(d))throw Error('請選擇未來的時間')
  prev=d
  return d
 })
}
$('#time').onclick=()=>modal('三階段提醒',reminders(draft),()=>{draft=readTimes();render()},'套用')
$('#pick').onclick=()=>modal('選擇清單',state.lists.map(l=>`<button type="button" data-pick="${l.id}">${dot(l)}${esc(l.name)}${l.id===chosen?icon('check'):''}</button>`).join('')+'<button type="button" data-action="lists">＋ 管理清單</button>')
function manage(type,index=-1){
 const groups=type==='lists',arr=state[type],name=x=>groups?x.name:x
 modal(groups?'管理清單':'管理常用項目',arr.map((x,i)=>`<div class="row">${groups?dot(x):''}<span>${esc(name(x))}</span>${btn('rename'+i,'pencil','重新命名')}${btn('remove'+i,'trash-2','移除')}</div>`).join('')+`<label for="newName">${index<0?'新增':'修改'}${groups?'清單':'常用項目'}</label><input id="newName" maxlength="24" required value="${index<0?'':esc(name(arr[index]))}">`,()=>{
  const v=$('#newName').value.trim()
  if(!v||arr.some((x,i)=>i!==index&&name(x)===v))throw Error('名稱不能空白或重複')
  if(index<0)arr.push(groups?{id:uid(),name:v,color:colors[arr.length%colors.length]}:v)
  else if(groups)arr[index].name=v
  else arr[index]=v
  save()
 },index<0?'新增':'儲存')
 $('#fields').onclick=e=>{
  const a=e.target.dataset.action||'',i=Number(a.slice(6))
  if(a.startsWith('rename'))manage(type,i)
  if(a.startsWith('remove')){
   if(groups&&(arr.length===1||state.tasks.some(t=>t.list===arr[i].id))){
    $('#error').textContent='請至少保留一份清單，且只能移除空清單（含已完成項目）。'
    return
   }
   if(!confirm('移除「'+name(arr[i])+'」？'))return
   const [removed]=arr.splice(i,1)
   if(groups&&removed.id===chosen)chosen=arr[0].id
   if(groups&&removed.id===current)current='all'
   if(save()===false)return;manage(type)
  }
 }
}
function add(name){
 name=name.trim()
 if(!name){toast('請輸入待辦名稱');return false}
 if(draft.some(d=>d&&d<=Date.now())){toast('提醒時間已過，請重新設定');return false}
 const parsed=quickParse(name)
 if(!draft.length&&(parsed.times.length||parsed.owner||parsed.cycle)){edit({...parsed,list:chosen},true);return true}
 const t={id:uid(),name,list:chosen,times:draft,done:false,created:Date.now()}
 state.tasks.unshift(t)
 if(!matches(t,current))current='all'
 $('#search').value=''
 if(t.times.some(Boolean)&&!state.enabled)toast('已儲存時間。請開啟通知設定以接收提醒')
 draft=[]
 save()
 return true
}
$('#quick').onsubmit=e=>{e.preventDefault();if(add($('#task').value)&&!dialog.open)$('#task').value=''}
$('#menu').onclick=()=>document.body.classList.add('open')
$('#shade').onclick=()=>document.body.classList.remove('open')
$('#sort').onclick=()=>{byTime=!byTime;render()}
$('#search').oninput=render
$('#searchBtn').onclick=()=>{
 const s=$('#search')
 s.hidden=!s.hidden;s.value=''
 if(!s.hidden)s.focus()
 render()
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button')
 if(!b)return
 const {view,action:a,pick,template}=b.dataset
 if(b.closest('aside'))document.body.classList.remove('open')
 if(view){
  current=view
  if(list(view))chosen=view
  $('#search').value=''
  render()
 }
 if(pick){chosen=pick;dialog.close();render()}
 if(template!==undefined)add(state.templates[template])
 if(a?.startsWith('clear'))$('#r'+a.slice(-1)).value=''
 if(a==='lists'||a==='templates')manage(a)
 if(a==='help')help()
 if(a==='notify')notifications()
 const t=state.tasks.find(x=>x.id===b.closest('[data-id]')?.dataset.id)
 if(a==='toggle')finish(t)
 if(a==='track')track(t)
 if(a==='later')later(t)
 if(a==='summary')summary()
 if(a==='agenda')agenda()
 if(a==='weekly')report()
 if(a==='owners')owners()
 if(a==='present'){presenting=!presenting;render()}
 if(a==='meeting')meetingCapture()
 if(a==='trash')trashModal()
 if(a==='bundles')bundles()
 if(a==='openLink'&&t?.link)openTaskLink(t.link)
 if(a==='advanced')edit({...quickParse($('#task').value),list:chosen,...(draft.length?{times:draft}:{})},true)
 if(a==='edit')edit(t)
 if(a==='delete'&&confirm('刪除這項待辦和所有提醒？')){
  const backup=structuredClone(t)
  state.trash=pruneTrash([{task:backup,deletedAt:Date.now()},...(state.trash||[])])
  state.tasks=state.tasks.filter(x=>x!==t);dialog.close();save()
  toast('已移至回收桶（保留 7 天）','復原',()=>restoreTrashed(backup.id))
 }
})
function openTaskLink(raw){
 const target=String(raw||'').trim()
 if(!target)return
 if(desktop?.openLink){
  desktop.openLink(target).catch(err=>toast('無法開啟：'+(err?.message||'請確認路徑或網址')))
  return
 }
 if(/^https?:\/\//i.test(target))window.open(target,'_blank','noopener,noreferrer')
 else navigator.clipboard?.writeText(target).then(()=>toast('已複製本機路徑')).catch(()=>toast(target))
}
function restoreTrashed(id){
 state.trash=pruneTrash(state.trash)
 const idx=state.trash.findIndex(e=>e.task.id===id)
 if(idx<0)return toast('找不到該項刪除紀錄')
 const [entry]=state.trash.splice(idx,1)
 if(!list(entry.task.list))entry.task.list=state.lists[0].id
 if(!state.tasks.some(x=>x.id===entry.task.id))state.tasks.unshift(entry.task)
 if(save()===false)return
 toast('已復原「'+entry.task.name+'」')
}
function trashModal(){
 state.trash=pruneTrash(state.trash)
 modal('回收桶（7 天內）',state.trash.map(e=>`<div class="trashRow"><span><b>${esc(e.task.name)}</b><br><small>${fmt(e.deletedAt)} 刪除</small></span><button type="button" data-restore="${e.task.id}">${icon('rotate-ccw')}復原</button></div>`).join('')||'<p>回收桶目前是空的。</p>',null,'',state.trash.length?'<button type="button" class="danger" id="emptyTrash">清空回收桶</button>':'')
 $('#fields').onclick=e=>{
  const b=e.target.closest('[data-restore]')
  if(b){restoreTrashed(b.dataset.restore);trashModal()}
 }
 if($('#emptyTrash'))$('#emptyTrash').onclick=()=>{
  if(!confirm('永久清空回收桶內全部項目？'))return
  state.trash=[];if(save()===false)return;dialog.close();toast('已清空回收桶')
 }
}
$('#themeBtn')?.addEventListener('click',()=>{
 const order=['auto','dark','light']
 state.theme=order[(order.indexOf(state.theme)+1)%order.length]
 localStorage.setItem('daylistTheme',state.theme)
 applyTheme()
 if(desktop)save()
 toast({auto:'主題：跟隨系統',dark:'主題：深色模式',light:'主題：淺色模式'}[state.theme])
})
$('#batchBtn')?.addEventListener('click',()=>{batchMode=!batchMode;selectedIds.clear();render()})
$('#tasks').addEventListener('change',e=>{
 if(!e.target.classList.contains('batchPick'))return
 const id=e.target.closest('[data-id]')?.dataset.id
 if(!id)return
 if(e.target.checked)selectedIds.add(id)
 else selectedIds.delete(id)
 render()
})
$('#batchBar')?.addEventListener('click',e=>{
 const b=e.target.closest('[data-batch]')
 if(!b)return
 const op=b.dataset.batch
 const q=$('#search').value.trim().toLowerCase()
 const visible=state.tasks.filter(t=>!t.done&&(q?[t.name,t.owner,t.project,t.sender,t.nextStep,...(t.steps||[]).map(s=>s.name)].join(' ').toLowerCase().includes(q):matches(t,current)))
 if(op==='all'){selectedIds=new Set(visible.map(t=>t.id));render();return}
 if(op==='none'){selectedIds.clear();render();return}
 if(op==='deferLate'){
  const lateTasks=state.tasks.filter(t=>overdue(t))
  if(!lateTasks.length)return
  const target=nextWorkday(Date.now(),9,0)
  for(const t of lateTasks)deferTask(t,target)
  if(save()===false)return
  toast(`已將 ${lateTasks.length} 項逾期任務順延至 ${fmt(target)}`)
  return
 }
 const targets=state.tasks.filter(t=>selectedIds.has(t.id)&&!t.done)
 if(!targets.length)return
 if(op==='today17'||op==='workday'){
  const now=Date.now()
  const base=todayAt(now,17,0)
  const target=op==='today17'&&base>now?base:nextWorkday(now,9,0)
  for(const t of targets)deferTask(t,target)
  selectedIds.clear();batchMode=false
  if(save()===false)return
  toast(`已順延 ${targets.length} 項至 ${fmt(target)}`)
 }else if(op==='move'){
  const dest=$('#batchList')?.value
  if(!dest||!list(dest))return
  for(const t of targets)t.list=dest
  selectedIds.clear();batchMode=false
  if(save()===false)return
  toast(`已移動 ${targets.length} 項至「${list(dest).name}」`)
 }else if(op==='complete'){
  if(!confirm(`確定將選取的 ${targets.length} 項標記完成？`))return
  const now=Date.now()
  for(const t of targets){try{toggle(state.tasks,t,now,uid())}catch{}}
  selectedIds.clear();batchMode=false
  if(save()===false)return
  toast(`已完成 ${targets.length} 項待辦`)
 }
})
document.addEventListener('keydown',e=>{
 if((e.ctrlKey||e.metaKey)&&e.shiftKey&&e.key.toLowerCase()==='p'){e.preventDefault();presenting=!presenting;render();toast(presenting?'已開啟會議分享模式':'已結束會議分享模式');return}
 if(!(e.ctrlKey||e.metaKey)||e.shiftKey)return
 if(e.key.toLowerCase()==='k'){e.preventDefault();if(!document.querySelector('dialog[open]'))$('#searchBtn').click()}
 if(e.key.toLowerCase()==='n'&&!document.querySelector('dialog[open]')){e.preventDefault();$('#task').focus()}
})
$('#filterBtn')?.addEventListener('click',()=>{filterOpen=!filterOpen;render()})
$('#filters')?.addEventListener('change',e=>{
 if(e.target.id==='fProj')filterProject=e.target.value
 if(e.target.id==='fOwner')filterOwner=e.target.value
 if(e.target.id==='fState')filterState=e.target.value
 render()
})
$('#filters')?.addEventListener('click',e=>{
 if(e.target.id==='fClear'){filterProject='';filterOwner='';filterState='';render()}
})
$('#presentBar')?.addEventListener('change',e=>{
 if(e.target.id==='pProj'){filterProject=e.target.value;render()}
})
$('#presentBar')?.addEventListener('click',e=>{
 if(e.target.id==='exitPresent'){presenting=false;render()}
})
function help(){
 if(desktop)return modal('日序 1.15.0 · Windows',`<p>按 Ctrl + Shift + V 匯入剪貼簿表格，或從側欄「Copilot 匯入」選取 Excel、Outlook 郵件或行事曆。公司模式下停用線上語音，其他本機功能可正常使用。</p><p>按一下輸入欄，再按 Windows 鍵 + H 以聽寫新增待辦。系統聽寫可能需要網路。</p>
 <p>提醒保存在這台電腦，不需連網。關閉或最小化視窗後，日序會留在右下角系統匣。按日序圖示即可開啟，按右鍵可完全結束。</p>
 <p>在鈴鐺設定中可測試通知、調整音效和登入時自動啟動。睡眠或關機期間無法準時通知，恢復執行後會補發未滿一小時的提醒。</p>
 <p>常用項目旁的鉛筆可以修改範本。點擊範本就會以所選分類和提醒時間加入待辦。</p>`)

 modal('使用說明',`<p>Windows 請用 Edge 開啟網站，從網址列或選單選擇安裝應用程式。iPhone 請用 Safari 分享 → 加入主畫面，再從主畫面開啟。</p>
 <p>點麥克風說出待辦，確認文字後按加入。辨識服務可能將音訊送至瀏覽器供應商。也可點文字欄使用 Windows 鍵 + H，或 iPhone 鍵盤上的麥克風。</p>
 <p>點清單旁的 ＋ 可自訂分類。常用項目旁的鉛筆可管理範本，點範本就會使用目前的清單與提醒直接新增。</p>
 <p>「今天」顯示今日有提醒的待辦，「即將到來」顯示還有未來提醒的待辦。勾選完成即取消後續提醒。</p>
 <p>資料僅存於這台裝置的瀏覽器，清除網站資料會遺失清單。清除前請先停用推播。</p>`)
}
$('#voice').onclick=()=>{
 if(state.company)return toast('公司模式已停用線上語音辨識。請使用文字輸入。')
 if(desktop){$('#task').focus();return toast('按 Windows 鍵 + H 開始語音輸入')}
 if(recognition){recognition.stop();return}
 const Speech=window.SpeechRecognition||window.webkitSpeechRecognition
 const fallback=()=>{toast('請點輸入欄，按 Windows 鍵 + H 或使用 iPhone 鍵盤的麥克風聽寫');$('#task').focus()}
 if(!Speech)return fallback()
 const stop=()=>{recognition=null;$('#voice').classList.remove('live');$('#task').placeholder='新增待辦事項…'}
 try{
  recognition=new Speech()
  recognition.lang='zh-TW'
  recognition.onresult=e=>{
   const field=$('#task')
   field.value=(field.value+e.results[0][0].transcript).slice(0,100)
   field.focus()
  }
  recognition.onerror=fallback
  recognition.onend=stop
  recognition.start()
  $('#voice').classList.add('live')
  $('#task').placeholder='聆聽中…'
 }catch{stop();fallback()}
}
const ready=!desktop&&'serviceWorker' in navigator?navigator.serviceWorker.register('/sw.js').then(()=>navigator.serviceWorker.ready).catch(()=>null):Promise.resolve(null)
let chain=Promise.resolve(),status='未啟用'
function mark(text,color){
 status=text
 $('#status').style.background=color
 $('#status').title=text
}
function sync(){
 chain=chain.then(async()=>{
  if(state.company)return false
  const reg=await ready
  const sub=await reg?.pushManager?.getSubscription()
  if(!sub||Notification.permission!=='granted')throw Error('請重新開啟通知')
  const snapshot=JSON.stringify(state)
  const jobs=state.enabled?alerts(state.tasks):[]
  const res=await fetch('/schedule',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sub,jobs}),signal:AbortSignal.timeout(12000)})
  if(!res.ok)throw Error('排程未儲存')
  if(snapshot!==localStorage.getItem('daylist'))return false
  if(!state.enabled){
   await sub.unsubscribe()
   delete state.cancel
   localStorage.setItem('daylist',JSON.stringify(state))
   mark('未啟用','#a4b3aa')
  }else{
   state.pending=false
   localStorage.setItem('daylist',JSON.stringify(state))
   mark('已啟用','#107867')
  }
  return true
 }).catch(()=>{
  mark('排程未同步','#c57937')
  toast('排程未同步，舊提醒可能仍會送出。請連線後開啟通知設定重試')
  return false
 })
 return chain
}
function desktopSettings(){
 const sw=(key,title,on)=>`<label class="switch"><span>${title}</span><input type="checkbox" id="${key}" ${on?'checked':''}></label>`
 const q=state.quiet||{enabled:false,start:'18:30',end:'08:30',weekends:true}
 const m=state.morning||{enabled:false,time:'09:00'}
 modal('Windows 通知設定',`
  ${sw('enabled','離線桌面提醒',state.enabled)}
  ${sw('sound','播放系統通知音效',state.sound)}
  ${sw('autoStart','登入 Windows 時自動啟動',state.autoStart)}
  <details ${q.enabled||m.enabled?'open':''}><summary>勿擾時段與晨間摘要</summary>
  ${sw('quietEnabled','非上班時段勿擾（靜音並暫停追提醒）',q.enabled)}
  <div class="pair"><label>開始<input type="time" id="quietStart" value="${esc(q.start)}"></label><label>結束<input type="time" id="quietEnd" value="${esc(q.end)}"></label></div>
  ${sw('quietWeekends','週末全日勿擾',q.weekends)}
  ${sw('morningEnabled','每日晨間摘要通知',m.enabled)}
  <label>晨間通知時間<input type="time" id="morningTime" value="${esc(m.time)}"></label>
  </details>
  <p>關閉或最小化視窗會保留日序在系統匣。完全結束後將停止提醒。</p>
  <p>若收不到測試通知，請檢查 Windows 的「系統 → 通知」、音效及勿擾模式。</p>`,()=>{
   for(const key of ['enabled','sound','autoStart'])state[key]=$('#'+key).checked
   state.quiet={enabled:$('#quietEnabled').checked,start:$('#quietStart').value||'18:30',end:$('#quietEnd').value||'08:30',weekends:$('#quietWeekends').checked}
   state.morning={enabled:$('#morningEnabled').checked,time:$('#morningTime').value||'09:00'}
   save()
 },'儲存','<button id="testAlert" type="button">測試通知</button>')
 $('#testAlert').onclick=async()=>{
  try{await desktop.test($('#sound').checked)}
  catch{$('#error').textContent='無法發送通知，請檢查系統權限。'}
 }
}
function notifications(){
 if(desktop)return desktopSettings()
 if(state.company)return toast('公司模式已停用網頁推播。可在匯入中心調整。')
 modal('通知設定',`<strong>${status}</strong>
 <p>iPhone 需要 iOS 16.4 以上，請從主畫面開啟。Windows 建議使用 Edge。請允許瀏覽器及系統通知。</p>
 <p>啟用後會將未完成的提醒文字、時間與推播訂閱資料送至本站伺服器。需要網路與持續運作的伺服器，通知可能因系統設定或網路而延遲。</p>
 <p>離線修改後，請重新連線並開啟日序更新排程。</p>`,async()=>{
  if(!('Notification' in window && 'PushManager' in window && window.isSecureContext))throw Error('請使用 HTTPS 網站或 localhost。iPhone 請先加入主畫面。')
  const permission=await Notification.requestPermission()
  if(permission!=='granted')throw Error('請至系統或瀏覽器設定允許通知')
  const reg=await ready
  if(!reg)throw Error('通知服務未就緒，請重新整理')
  try{
   const key=await (await fetch('/key')).text()
   const raw=Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))
   await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:raw})
  }catch{throw Error('無法訂閱推播，請確認網路與通知權限')}
  state.pending=true
  state.enabled=true
  delete state.cancel
  localStorage.setItem('daylist',JSON.stringify(state))
  if(!await sync())throw Error('同步失敗，請確認網路並重試')
  await reg.showNotification('日序',{body:'通知已啟用',icon:'/192.png'})
  toast(status)
 },state.enabled?'同步並測試':'啟用通知',state.enabled||state.cancel?'<button type="button" class="danger" id="disable">停用通知</button>':'')
 if($('#disable'))$('#disable').onclick=async()=>{
  state.enabled=false;state.cancel=true
  localStorage.setItem('daylist',JSON.stringify(state))
  if(await sync()){dialog.close();toast('通知已停用')}
  else $('#error').textContent='停用尚未同步，請連線後重試'
 }
}
function refresh(){
 render()
 if(desktop)return mark(state.enabled?'已啟用離線通知':'已停用',state.enabled?'#107867':'#a4b3aa')
 if(state.cancel||(state.enabled&&state.pending))sync()
 else if(state.enabled){
  if(window.Notification?.permission==='granted')mark('已啟用','#107867')
  else mark('請重新啟用通知','#c57937')
 }
}
window.addEventListener('online',refresh)
window.addEventListener('storage',e=>{if(e.key==='daylist'&&e.newValue){delete state.cancel;Object.assign(state,JSON.parse(e.newValue));if(!list(chosen))chosen=state.lists[0].id;if(!views[current]&&!list(current))current='all';render()}})
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})


function details(t){
 const tags=[]
 if(t.project)tags.push(esc(t.project))
 if(t.blocked&&!t.done)tags.push('卡關'+(t.blockerNote?'：'+esc(t.blockerNote):''))
 if(t.high)tags.push('重要')
 if(t.priority==='Low')tags.push('低優先')
 if(t.status&&!t.done&&!t.waiting)tags.push(esc(t.status))
 if(t.deadline)tags.push('期限 '+fmt(t.deadline))
 if(overdue(t))tags.push('已逾期')
 if(t.slips&&!t.done)tags.push('已延期 '+t.slips+' 次')
 if(t.owner)tags.push(esc(t.owner))
 if(t.waiting&&!t.done)tags.push('等待 '+daysWaiting(t)+' 天'+(daysWaiting(t)>=3?' · 建議升級處理':''))
 if(t.follow&&!t.done)tags.push('追蹤 '+fmt(t.follow))
 if(t.cycle&&t.cycle!=='none')tags.push(t.cycle==='custom'?'每 '+t.count+' 天':cycles[t.cycle])
 if(t.steps?.length)tags.push('子任務 '+t.steps.filter(s=>s.done).length+'/'+t.steps.length)
 if(t.done&&t.completed)tags.push(fmt(t.completed)+' 完成')
 return tags.length?'<small class="tags">'+tags.map(x=>`<span class="${(x==='已逾期'||x.startsWith('卡關')||(t.slips>=2&&x.startsWith('已延期')))?'red':x.startsWith('已延期')?'amber':''}">${x}</span>`).join('')+'</small>':''
}
function presets(){
 return `<div class="presets"><p>先選第 3 階段時間，再套用提前提醒</p><div class="wrap">${state.presets.map((p,i)=>`<button type="button" data-preset="${i}">${esc(p.name)} · ${p.a} / ${p.b} 分</button>`).join('')}</div><details><summary>自訂提前時間</summary><input id="presetName" placeholder="組合名稱，同名可覆寫" maxlength="40"><div class="pair"><label>第一次提前（分）<input type="number" id="minutesA" value="60"></label><label>第二次提前（分）<input type="number" id="minutesB" value="15"></label></div><button type="button" id="newPreset">儲存組合</button></details></div>`
}
function presetClick(b){
 const end=+new Date($('#r2').value)
 if(b.id==='newPreset'){
  const name=$('#presetName').value.trim().slice(0,40)
  if(!name)return alert('請輸入組合名稱')
  const a=Number($('#minutesA').value),b=Number($('#minutesB').value)
  if(!Number.isInteger(a)||!Number.isInteger(b)||a<=b||b<1||a>525600)return alert('請輸入正整數，第一階段須提前更多分鐘，最多一年。')
  state.presets=state.presets.filter(p=>p.name!==name)
  state.presets.push({name,a,b})
  save();$('.presets').outerHTML=presets()
  return
 }
 if(!end){$('#r2').focus();return alert('請先選第 3 階段時間')}
 const p=state.presets[b.dataset.preset]
 if(end-p.a*60000<=Date.now())return alert('第 1 階段已過，請選擇更晚的時間或更短的提前量。')
 $('#r0').value=local(end-p.a*60000);$('#r1').value=local(end-p.b*60000)
}
const check=(key,title,on)=>`<label class="switch"><span>${title}</span><input type="checkbox" id="${key}" ${on?'checked':''}></label>`
const lines=value=>value.split('\n').map(x=>x.trim()).filter(Boolean)
function edit(t,fresh=false){
 const steps=t.steps||[]
 modal(fresh?'確認新增待辦':'編輯待辦',`
 <label for="name">待辦名稱</label><input required maxlength="100" id="name" value="${esc(t.name)}">
 <div class="pair"><label>清單<select id="group">${state.lists.map(l=>`<option value="${l.id}" ${t.list===l.id?'selected':''}>${esc(l.name)}</option>`).join('')}</select></label>
 <label>負責人<input maxlength="50" placeholder="姓名或團隊" id="owner" value="${esc(t.owner||'')}"></label></div>
 <details ${t.source?'open':''}><summary>專案與下一步</summary>
 <div class="pair"><label>專案<input maxlength="120" id="project" value="${esc(t.project||'')}"></label><label>狀態<input id="workStatus" maxlength="80" value="${esc(t.status||'')}"></label></div>
 <label>交付期限（與提醒分開）<input type="datetime-local" id="deadline" value="${local(t.deadline)}"></label>
 <label>下一步<textarea maxlength="1000" id="nextStep">${esc(t.nextStep||'')}</textarea></label>
 <label>相關連結或本機路徑<input maxlength="500" id="link" placeholder="https://... 或 C:\\Logs\\..." value="${esc(t.link||'')}"></label>
 ${t.source?'<p>來源 · '+esc(t.source)+' '+esc(t.sender||'')+'</p>':''}</details>
 <div class="pair">${check('high','重要',t.high)}${check('waiting','等待回覆',t.waiting)}</div>
 ${check('blocked','已卡關（Blocker）',t.blocked)}
 <label id="blockerLabel">卡關原因<input maxlength="200" id="blockerNote" placeholder="例如：等客戶規格、缺料、測試環境維護" value="${esc(t.blockerNote||'')}"></label>
 <label id="followLabel">下次追蹤<input type="datetime-local" id="follow" value="${local(t.follow)}"></label>
 <details ${steps.length?'open':''}><summary>子任務 · ${steps.length}</summary>
 <div id="stepRows">${steps.map(s=>stepRow(s)).join('')}</div>
 <button type="button" id="addStep">＋ 新增子任務</button></details>
 <details open><summary>提醒與重複</summary>
 <div class="pair"><label>重複週期<select id="cycle">${Object.entries(cycles).map(([k,v])=>`<option value="${k}" ${k===t.cycle?'selected':''}>${v}</option>`).join('')}</select></label>
 <label id="interval">間隔天數<input type="number" min="1" max="3650" id="count" value="${t.count||2}"></label></div>
 <p>完成後建立下一期，以最後提醒為基準。</p>
 ${reminders(t.times)}
 ${check('nag','最後提醒後每 10 分鐘提醒至確認',t.nag&&!t.ack)}
 </details>
 ${t.history?.length?'<details><summary>追蹤紀錄</summary>'+t.history.map(h=>`<p>${fmt(h.at)} · ${esc(h.note)}</p>`).join('')+'</details>':''}
 ${!fresh&&t.waiting?'<p>從清單的時鐘按鈕可查看追蹤紀錄、產生催信草稿。</p>':''}`,()=>{
  const name=$('#name').value.trim(),times=readTimes(t.times),cycle=$('#cycle').value,owner=$('#owner').value.trim()
  const waiting=$('#waiting').checked,follow=waiting?readDate($('#follow').value):null
  const deadline=readDate($('#deadline').value)
  const nag=$('#nag').checked
  if(!name)throw Error('請輸入待辦名稱')
  if(waiting&&!owner)throw Error('請填寫正在等待回覆的負責人')
  if(follow&&follow!==t.follow&&follow<=Date.now())throw Error('請設定未來的追蹤時間')
  if((cycle!=='none'||nag)&&!times.some(Boolean))throw Error('重複或持續提醒需要至少一個提醒時間')
  if(due(t)!==due({times}))delete t.anchor
  const oldDeadline=t.deadline
  const blocked=$('#blocked').checked
  const blockerNote=blocked?$('#blockerNote').value.trim():''
  if(!fresh&&deadline&&oldDeadline&&deadline>oldDeadline)recordSlip(t,oldDeadline,deadline,'手動改期')
  Object.assign(t,{project:$('#project').value.trim(),status:$('#workStatus').value.trim(),nextStep:$('#nextStep').value.trim(),link:$('#link').value.trim(),blocked,blockerNote,deadline,priority:$('#high').checked?'High':t.priority==='High'?'Medium':t.priority||'',name,list:$('#group').value,times,cycle,count:Number($('#count').value)||2,owner,waiting,follow,
   since:waiting&&t.waiting&&owner===t.owner&&t.since?t.since:waiting?Date.now():null,high:$('#high').checked,nag,ack:false,
   steps:Array.from(document.querySelectorAll('.step')).map(row=>({name:row.lastElementChild.value.trim(),done:row.firstElementChild.checked})).filter(s=>s.name)})
  if(fresh){
   Object.assign(t,{id:uid(),done:false,created:Date.now()})
   state.tasks.unshift(t);draft=[];$('#task').value='';$('#search').value=''
  }
  if(!matches(t,current))current=t.done?'done':'all'
  save()
 },fresh?'加入':'儲存',fresh?'':`<button type="button" class="danger" data-action="delete" data-id="${t.id}">刪除待辦</button>`)
 function stepRow(s){return `<div class="step row"><input type="checkbox" aria-label="子任務完成" ${s.done?'checked':''}><input maxlength="160" placeholder="清空文字可移除" value="${esc(s.name)}"></div>`}
 $('#addStep').onclick=()=>{$('#stepRows').insertAdjacentHTML('beforeend',stepRow({name:''}));$('#stepRows').lastElementChild.lastElementChild.focus()}
 const fields=()=>{
  $('#followLabel').hidden=!$('#waiting').checked
  $('#blockerLabel').hidden=!$('#blocked').checked
  $('#interval').hidden=$('#cycle').value!=='custom'
 }
 $('#waiting').onchange=$('#blocked').onchange=$('#cycle').onchange=fields;fields()
}
function finish(t){
 if(!t.done&&t.steps?.some(s=>!s.done)&&!confirm('還有未完成的子任務，確定完成整項待辦？'))return
 try{
  const before=journey(state.tasks)
  toggle(state.tasks,t,Date.now(),uid())
  if(save()===false)return
  dialog.close()
  const {level,xp,remaining}=growth(state.tasks.filter(x=>x.done).length)
  const after=journey(state.tasks)
  const reward=after.gear.filter((item,i)=>item[2]&&!before.gear[i][2]).map(item=>item[1])
  const newBadges=after.badges.filter((item,i)=>item[3]&&!before.badges[i][3]).map(item=>item[1])
  if(after.form>before.form)reward.push(after.form===1?'森翼':'星耀')
  toast((!t.done?'已還原待辦 · −10 XP':xp===0?'升級了！'+buddies[buddyKey()]+'達到 Lv. '+level+' · +10 XP':'+10 XP · 再完成 '+remaining+' 項就升級')+(newBadges.length?' · 成就：'+newBadges.join('、'):'')+(reward.length?' · 獲得道具：'+reward.join('、'):''))
 }
 catch(e){alert(e.message)}
}
function later(t){
 const now=Date.now()
 const endToday=todayAt(now,17,0)
 const smart=[
  ...(endToday>now?[['今天 17:00',endToday]]:[]),
  ['下個工作日 09:00',nextWorkday(now,9,0)],
  ['下週一 09:00',nextMonday(now,9,0)]
 ]
 modal('提醒操作',`<h3>${esc(t.name)}</h3><p>原本的三階段時間會保留。延後會取代上次延後，並停止本次持續提醒。</p>
 <div class="wrap">${[5,30,1440].map((n,i)=>`<button type="button" data-delay="${n}">${['5 分鐘後','30 分鐘後','明天此時'][i]}</button>`).join('')}${smart.map(([label,ms])=>`<button type="button" data-at="${ms}">${label}</button>`).join('')}</div>
 ${t.later?'<p>延後提醒 '+fmt(t.later)+'</p>':''}
 <div class="wrap"><button type="button" id="ack">確認並停止追提醒</button><button type="button" id="complete" class="primary">完成待辦</button></div>`)
 $('#complete').onclick=()=>finish(t)
 $('#fields').onclick=e=>{
  const n=Number(e.target.dataset.delay)
  const at=Number(e.target.dataset.at)
  if(n||at||e.target.id==='ack'){
   t.later=at?at:n?Date.now()+n*60000:null;t.ack=true;if(save()===false)return;dialog.close()
   toast(t.later?'已延後至 '+fmt(t.later):'已確認，保留尚未到達的原始提醒')
  }
 }
}
function owners(tab='projects',scope=''){
 const health=projectHealth(state.tasks)
 const oGroups=ownerGroups(state.tasks)
 const ragText={red:'紅燈',amber:'黃燈',green:'綠燈'}
 let body=''
 if(tab==='projects'){
  body=health.map((g,i)=>{
   const pct=g.total?Math.round(g.done/g.total*100):0
   return `<div class="ownerCard"><div class="row"><b>${esc(g.project)}</b><span class="rag ${g.rag}">${ragText[g.rag]}</span></div>
    <div class="projBar"><div class="projFill" style="width:${pct}%"></div></div>
    <small>完成 ${g.done}/${g.total} (${pct}%) · 卡關 ${g.blocked} · 逾期 ${g.overdue} · 等待 ${g.waiting}${g.slips?' · 延期 '+g.slips+' 次':''}${g.nextMilestone?' · 近期 '+fmt(g.nextMilestone):''}</small>
    <div class="wrap"><button type="button" data-filter-proj="${esc(g.project)}">篩選清單</button><button type="button" data-proj-sum="${i}">專案摘要</button><button type="button" data-prep="p:${esc(g.project)}">開會檢核</button></div></div>`
  }).join('')||'<p>目前沒有設定專案欄位的待辦。可在任務編輯中填寫「專案」，或透過匯入帶入。</p>'
 }else if(tab==='owner'){
  body=oGroups.map((g,i)=>`<div class="ownerCard"><div class="row"><b>${esc(g.owner)}</b><small>${g.tasks.length} 項${g.overdue?' · 逾期 '+g.overdue:''}${g.waiting?' · 等待 '+g.waiting:''}</small></div>
   ${g.tasks.map(t=>`<button type="button" class="suggest" data-action="edit" data-id="${t.id}">${esc(t.name)}${t.blocked?'<small>卡關'+(t.blockerNote?'：'+esc(t.blockerNote):'')+'</small>':overdue(t)?'<small>已逾期</small>':''}</button>`).join('')}
   <div class="wrap"><button type="button" data-digest="${i}">一般催信</button><button type="button" class="danger" data-escalate="${i}">升級催信</button><button type="button" data-prep="o:${esc(g.owner)}">開會檢核</button></div></div>`).join('')||'<p>目前沒有指定負責人的待辦。</p>'
 }else{
  const options=[...health.map(g=>['p:'+g.project,'專案：'+g.project]),...oGroups.map(g=>['o:'+g.owner,'負責人：'+g.owner])]
  const activeScope=scope&&options.some(o=>o[0]===scope)?scope:(options[0]?.[0]||'')
  if(!activeScope){body='<p>請先在待辦填寫專案或負責人，即可產生開會檢核視圖。</p>'}
  else{
   const isProj=activeScope.startsWith('p:'),label=activeScope.slice(2)
   const pool=state.tasks.filter(t=>!t.done&&((isProj?t.project:t.owner)||'').trim().toLowerCase()===label.toLowerCase())
   const groups=[
    ['卡關 / Blocker',pool.filter(t=>t.blocked)],
    ['已逾期',pool.filter(t=>!t.blocked&&overdue(t))],
    ['等待回覆',pool.filter(t=>!t.blocked&&!overdue(t)&&t.waiting)],
    ['即將到期／進行中',pool.filter(t=>!t.blocked&&!overdue(t)&&!t.waiting)]
   ]
   body=`<select id="prepScope" aria-label="檢核對象">${options.map(([k,v])=>`<option value="${esc(k)}" ${k===activeScope?'selected':''}>${esc(v)}</option>`).join('')}</select>
   ${groups.map(([title,list])=>list.length?`<div class="prepGroup"><h4>${title} (${list.length})</h4>${list.map(t=>`<div class="trashRow"><span><b>${esc(t.name)}</b><small>${t.owner&&isProj?' · '+esc(t.owner):''}${t.project&&!isProj?' · '+esc(t.project):''}${t.slips?' · 延期 '+t.slips+' 次':''}${t.history?.length?'<br>上次：'+esc(t.history[0].note):''}</small></span><button type="button" data-prep-done="${t.id}">完成</button><button type="button" data-action="edit" data-id="${t.id}">編輯</button></div>`).join('')}</div>`:'').join('')}
   <button type="button" id="copyPrep">複製開會檢核清單</button>`
  }
 }
 modal('PM 專案工作台',`<div class="petTabs"><button type="button" data-otab="projects" aria-pressed="${tab==='projects'}">專案總覽</button><button type="button" data-otab="owner" aria-pressed="${tab==='owner'}">依負責人</button><button type="button" data-otab="prep" aria-pressed="${tab==='prep'}">開會檢核</button></div>${body}<textarea hidden id="digestBox" rows="8" readonly></textarea>`)
 const copyBox=async(text,label)=>{
  const box=$('#digestBox')
  box.hidden=false;box.value=text;box.select()
  try{await navigator.clipboard.writeText(text);toast(label)}
  catch{toast('已選取內容，請手動複製')}
 }
 if($('#prepScope'))$('#prepScope').onchange=e=>owners('prep',e.target.value)
 if($('#copyPrep'))$('#copyPrep').onclick=()=>{
  const sc=$('#prepScope')?.value||''
  const isProj=sc.startsWith('p:'),label=sc.slice(2)
  copyBox(isProj?projectSummaryText(state.tasks,label):ownerDigest(state.tasks,label,Date.now(),{escalate:false}),'已複製開會檢核內容')
 }
 $('#fields').onclick=async e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.dataset.otab)return owners(b.dataset.otab)
  if(b.dataset.prep)return owners('prep',b.dataset.prep)
  if(b.dataset.filterProj){filterProject=b.dataset.filterProj;filterOpen=true;dialog.close();render();return}
  if(b.dataset.projSum!==undefined){
   const g=health[Number(b.dataset.projSum)]
   if(g)await copyBox(projectSummaryText(state.tasks,g.project),'已複製 '+g.project+' 狀態摘要')
  }
  if(b.dataset.digest!==undefined||b.dataset.escalate!==undefined){
   const escalate=b.dataset.escalate!==undefined
   const g=oGroups[Number(escalate?b.dataset.escalate:b.dataset.digest)]
   if(g)await copyBox(ownerDigest(state.tasks,g.owner,Date.now(),{escalate}),'已複製 '+g.owner+(escalate?' 的升級催信':' 的合併催信'))
  }
  if(b.dataset.prepDone){
   const t=state.tasks.find(x=>x.id===b.dataset.prepDone)
   if(t){finish(t);owners('prep',$('#prepScope')?.value||scope)}
  }
 }
}
function meetingCapture(){
 let drafts=[]
 modal('會議快速拆解',`<p>貼上多行會議紀錄，每行一項。支援前置 <code>[專案名稱]</code>，自動辨識負責人、時間與重複週期。</p>
  <textarea id="meetingInput" rows="6" placeholder="- [BMC] 週五下午三點前請 Kevin 提供 Log&#10;- [Power] 重要：明天早上十點確認規格"></textarea>
  <div class="wrap"><button type="button" id="parseMeeting" class="primary">解析條列</button></div>
  <div id="meetingPreview"></div>`)
 $('#parseMeeting').onclick=()=>{
  drafts=parseMeetingNotes($('#meetingInput').value)
  if(!drafts.length){$('#meetingPreview').innerHTML='<p>找不到可拆解的條列文字。</p>';return}
  $('#meetingPreview').innerHTML=`<label>加入清單<select id="meetingList">${state.lists.map(l=>`<option value="${l.id}" ${l.id===chosen?'selected':''}>${esc(l.name)}</option>`).join('')}</select></label>`+
   drafts.map((d,i)=>`<div class="meetingRow"><input type="checkbox" data-mi="${i}" checked><div><b>${esc(d.name)}</b><small>${[d.project?'專案 '+d.project:'',d.owner?'負責人 '+d.owner:'',d.high?'重要':'',d.times.length?d.times.map(fmt).join(' / '):'',d.cycle!=='none'?cycles[d.cycle]:''].filter(Boolean).join(' · ')||'一般待辦'}</small></div></div>`).join('')+
   `<div class="wrap"><button type="button" id="commitMeeting" class="primary">一次建立（${drafts.length}）</button></div>`
  $('#commitMeeting').onclick=()=>{
   const picked=Array.from(document.querySelectorAll('[data-mi]')).filter(x=>x.checked).map(x=>drafts[Number(x.dataset.mi)])
   if(!picked.length)return toast('請至少勾選一項')
   const dest=$('#meetingList').value
   const now=Date.now()
   for(const d of picked.reverse()){
    state.tasks.unshift({id:uid(),name:d.name,list:dest,project:d.project,owner:d.owner,waiting:d.waiting,since:d.waiting?now:null,high:d.high,times:d.times,cycle:d.cycle,done:false,created:now})
   }
   if(save()===false)return
   dialog.close()
   toast(`已建立 ${picked.length} 項會議行動項目`)
  }
 }
}
function track(t){
 modal('追蹤回覆',`<h3>${esc(t.name)}</h3><p>${esc(t.owner)} · 已等待 ${daysWaiting(t)} 天${t.blocked?' · 卡關'+(t.blockerNote?'：'+esc(t.blockerNote):''):''}${t.slips?' · 已延期 '+t.slips+' 次':''}</p>
 <div class="wrap"><button type="button" id="mail">產生中英文催信</button><button type="button" class="danger" id="mailEscalate">升級催信</button></div>
 <textarea hidden id="message" rows="6" readonly></textarea>
 <label>本次追蹤結果<textarea rows="2" maxlength="500" id="note" placeholder="例如：已收到 Log，仍待確認原因"></textarea></label>
 <label>下次追蹤<input type="datetime-local" id="nextFollow" value="${local(t.follow)}"></label>
 ${check('received','已收到回覆，停止追蹤',false)}
 ${(t.history||[]).map(h=>`<p>${fmt(h.at)} · ${esc(h.note)}</p>`).join('')}`,()=>{
  const note=$('#note').value.trim(),received=$('#received').checked,next=received?null:readDate($('#nextFollow').value)
  if(!received&&next&&next!==t.follow&&next<=Date.now())throw Error('請選未來時間')
  if(note||received)(t.history??=[]).unshift({at:Date.now(),note:note||(received?'已回覆':'')})
  t.waiting=!received;t.follow=received?null:next;save()
 })
 $('#mail').onclick=()=>{
  const box=$('#message')
  box.hidden=false
  box.value=`${t.owner} 您好，想跟進「${t.name}」。請問目前進度、待解決的問題及預計完成時間為何？謝謝！\n\nHi ${t.owner}, could you share the latest progress, blockers and expected completion date for “${t.name}”? Thanks!`
  box.select()
 }
 $('#mailEscalate').onclick=()=>{
  const box=$('#message')
  box.hidden=false
  const recent=t.history?.[0]?.note?`\n前次紀錄：${t.history[0].note}`:''
  const blk=t.blocked?`\n卡關原因：${t.blockerNote||'待確認'}`:''
  box.value=`[升級追蹤 / Escalation] ${t.owner} 您好，「${t.name}」已等待 ${daysWaiting(t)} 天${t.slips?`且延期 ${t.slips} 次`:''}，影響專案時程。${blk}${recent}\n請協助確認解除阻塞計畫與明確完成時間，如需主管協調請告知，謝謝！\n\n[Escalation] Hi ${t.owner}, “${t.name}” has been waiting for ${daysWaiting(t)} day(s)${t.slips?` (slipped x${t.slips})`:''} and is impacting the schedule. Please share an unblock plan and firm ETA today. Thanks!`
  box.select()
 }
}
function bundles(i=0){
 const b=state.bundles[i]||{name:'',steps:[]}
 modal('工作範本',`<label>選取範本<select id="bundle">${state.bundles.map((x,k)=>`<option value="${k}" ${k===i?'selected':''}>${esc(x.name)}</option>`).join('')}<option value="-1" ${i===-1?'selected':''}>＋ 新增範本</option></select></label>
 <label>範本名稱<input maxlength="60" id="bundleName" value="${esc(b.name)}"></label>
 <label>子任務，每行一項<textarea rows="7" id="steps">${esc(b.steps.join('\n'))}</textarea></label>
 <p>套用後可修改本次名稱、清單、負責人與提醒。</p>`,()=>{
  const x=read()
  edit({name:$('#task').value.trim()||x.name,steps:x.steps.map(name=>({name,done:false})),list:chosen,times:draft},true)
  return false
 },'套用範本','<button type="button" id="storeBundle">儲存範本</button>'+(i>=0?btn('removeBundle','trash-2','刪除範本'):''))
 function read(){
  const name=$('#bundleName').value.trim(),steps=lines($('#steps').value)
  if(!name||!steps.length||steps.some(s=>s.length>160))throw Error('請填寫名稱與至少一項子任務，每行最多 160 字。')
  return {name,steps}
 }
 $('#bundle').onchange=e=>bundles(Number(e.target.value))
 $('#storeBundle').onclick=()=>{
  try{const n=i<0?state.bundles.length:i;state.bundles[n]=read();save();bundles(n);$('#error').textContent='已儲存'}
  catch(e){$('#error').textContent=e.message}
 }
 if(i>=0)$('[data-action="removeBundle"]').onclick=()=>{if(confirm('刪除範本？')){state.bundles.splice(i,1);save();bundles(state.bundles.length?0:-1)}}
}
function summary(){
 const tasks=state.tasks.filter(t=>!t.done).sort((a,b)=>rank(b)-rank(a)||(due(a)||Infinity)-(due(b)||Infinity))
 modal('每日工作摘要',`<p>${$('#date').textContent} · 待處理 ${tasks.length} 項</p>
 <div class="wrap">${['late','today','waiting','high'].map(k=>`<button type="button" data-view="${k}">${views[k][1]} ${tasks.filter(t=>matches(t,k)).length}</button>`).join('')}</div>
 <h3>建議先處理</h3>${tasks.slice(0,3).map(t=>`<button type="button" class="suggest" data-id="${t.id}" data-action="edit">${esc(t.name)}<small>${overdue(t)?'已逾期 · 確認進度':t.waiting?'跟進 '+esc(t.owner):t.high?'重要事項':due(t)?'最後提醒 '+fmt(due(t)):'安排下一步'}</small></button>`).join('')||'<p>目前沒有待辦。</p>'}
 <p>依逾期、重要性、等待天數與最後提醒排序。</p>
 <div class="wrap"><button type="button" data-action="weekly">本週報告</button><button type="button" data-action="owners">負責人彙整</button><button type="button" data-action="trash">回收桶 (${(state.trash||[]).length})</button><button type="button" id="export">匯出備份</button><button type="button" id="restore">還原備份</button><input type="file" hidden id="backup" accept=".json,application/json"></div>`)
 if(desktop?.backupDays){
  const dates=desktop.backupDays()
  if(dates.length){
   $('#fields').insertAdjacentHTML('beforeend',`<label>本機每日快照<select id="restoreDay">${dates.map(d=>'<option>'+esc(d)+'</option>').join('')}</select></label><button type="button" id="snapshot">從快照還原</button>`)
   $('#snapshot').onclick=()=>restore(new Blob([desktop.backupData($('#restoreDay').value)]))
  }
 }
 $('#restore').onclick=()=>$('#backup').click()
 $('#backup').onchange=e=>restore(e.target.files[0])
 $('#export').onclick=()=>{
  const a=document.createElement('a')
  const {tasks,lists,templates,presets,bundles}=state
  a.href=URL.createObjectURL(new Blob([JSON.stringify({tasks,lists,templates,presets,bundles,buddy:buddyKey(),outfit:state.outfit,form:state.form},null,2)],{type:'application/json'}))
  a.download='Daylist-'+local(Date.now()).slice(0,10)+'.json'
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)
 }
}
function report(){
 let listId='all',range='week',format='text'
 const initial=buildReport(state.tasks,{listId,range,format})
 modal('本週報告',`<div class="reportBar">
  <select id="repList" aria-label="篩選清單"><option value="all">全部清單</option>${state.lists.map(l=>`<option value="${l.id}">${esc(l.name)}</option>`).join('')}</select>
  <select id="repRange" aria-label="時間區間"><option value="week">本週（週一至今）</option><option value="7d">最近 7 天</option><option value="14d">最近 14 天</option><option value="month">本月</option></select>
  <select id="repFmt" aria-label="輸出格式"><option value="text">純文字</option><option value="markdown">Markdown</option><option value="table">表格</option></select>
 </div><p id="repMeta">起始 ${local(initial.start).slice(0,10)}。待辦可能同時逾期及等待回覆。</p><textarea id="weekly" rows="13">${esc(initial.text)}</textarea>`,async()=>{
  $('#weekly').select()
  try{await navigator.clipboard.writeText($('#weekly').value);toast('已複製報告')}
  catch{throw Error('已選取報告，請手動複製')}
 },'複製報告')
 const update=()=>{
  const res=buildReport(state.tasks,{listId:$('#repList').value,range:$('#repRange').value,format:$('#repFmt').value})
  $('#repMeta').textContent=`起始 ${local(res.start).slice(0,10)}。待辦可能同時逾期及等待回覆。`
  $('#weekly').value=res.text
 }
 $('#repList').onchange=$('#repRange').onchange=$('#repFmt').onchange=update
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button')
 if(!b)return
 if(b.dataset.preset!==undefined||b.id==='newPreset')presetClick(b)
 if(b.dataset.view&&dialog.open)dialog.close()
})
function showAlarm(id){
 if(document.querySelector('dialog[open]'))return
 if(id==='import')return $('.importLink').click()
 if(id==='summary')return summary()
 if(id==='quick'){$('#task').focus();return}
 if(typeof id==='string'&&id.startsWith('draft:')){
  const text=id.slice(6)
  edit({...quickParse(text),list:chosen},true)
  return
 }
 const t=state.tasks.find(t=>t.id===id&&!t.done)
 if(t)later(t)
}
desktop?.onReminder?.(showAlarm)
desktop?.onSync?.(next=>{
 if(next&&Array.isArray(next.tasks)){
  Object.assign(state,next)
  state.trash=pruneTrash(state.trash)
  applyTheme()
  render()
 }
})
navigator.serviceWorker?.addEventListener('message',e=>showAlarm(e.data?.task))
if(location.hash==='#quickbar'){
 document.body.classList.add('quickbar')
 $('#quickbar').hidden=false
 const inp=$('#quickbarInput')
 setTimeout(()=>inp.focus(),20)
 $('#quickbar').onsubmit=e=>{
  e.preventDefault()
  const v=inp.value.trim()
  if(!v){desktop?.closeQuick?.();return}
  const parsed=quickParse(v)
  if(parsed.times.length||parsed.owner||parsed.cycle){
   desktop?.openMain?.(v)
   return
  }
  state.tasks.unshift({id:uid(),name:v,list:state.lists[0].id,times:[],done:false,created:Date.now()})
  if(desktop)desktop.save(state)
  else localStorage.setItem('daylist',JSON.stringify(state))
  inp.value=''
  desktop?.closeQuick?.()
 }
 $('#quickbarExpand').onclick=()=>desktop?.openMain?.(inp.value.trim())
 inp.addEventListener('keydown',e=>{if(e.key==='Escape')desktop?.closeQuick?.()})
}
if(desktop&&!initial.data)save()
let lastDay=local(Date.now()).slice(0,10)
setInterval(()=>{
 if(document.hidden)return
 if(window.getSelection()?.toString()||$('#tasks').contains(document.activeElement))return
 render()
 const dayKey=local(Date.now()).slice(0,10)
 if(dayKey!==lastDay){
  lastDay=dayKey
  if(dialog.open&&document.querySelector('[data-pet-tab="每日"][aria-pressed=true]'))$('#buddy').showPet('每日')
 }
},60000)
refresh()
const fromReminder=location.hash.slice(1)
if(fromReminder&&fromReminder!=='quickbar')showAlarm(fromReminder)
function agenda(month=new Date(),tab='calendar'){
 const tabs=`<div class="petTabs"><button type="button" data-atab="calendar" aria-pressed="${tab==='calendar'}">月曆</button><button type="button" data-atab="lookahead" aria-pressed="${tab==='lookahead'}">14 天時間軸</button></div>`
 if(tab==='lookahead'){
  const {overdueItems,days}=lookahead(state.tasks,14)
  const lateHtml=overdueItems.length?`<div class="ownerCard"><div class="row"><b>已逾期（${overdueItems.length}）</b><span class="rag red">需處理</span></div>${overdueItems.map(t=>`<button type="button" class="suggest" data-action="edit" data-id="${t.id}">${esc(t.name)}${t.project?'<small>'+esc(t.project)+(t.owner?' · '+esc(t.owner):'')+'</small>':''}</button>`).join('')}</div>`:''
  const daysHtml=`<div class="timeline">${days.map(d=>`<div class="dayRow ${d.isWeekend?'weekend':''} ${d.items.length>=3?'busy':''}"><div class="dayHead"><span>${d.dateLabel}（${d.weekday}）</span>${d.items.length>=3?'<span class="busyBadge">交期密集 · '+d.items.length+' 項</span>':d.items.length?'<small>'+d.items.length+' 項</small>':'<small>—</small>'}</div>${d.items.map(({task:t,time})=>`<button type="button" class="suggest" data-action="edit" data-id="${t.id}">${local(time).slice(-5)} · ${esc(t.name)}${t.project||t.owner?'<small>'+esc([t.project,t.owner].filter(Boolean).join(' · '))+'</small>':''}</button>`).join('')}</div>`).join('')}</div>`
  modal('14 天交期時間軸',tabs+lateHtml+daysHtml)
  $('#fields').onclick=e=>{const b=e.target.closest('[data-atab]');if(b)agenda(month,b.dataset.atab)}
  return
 }
 const year=month.getFullYear(),m=month.getMonth()
 const first=new Date(year,m,1),last=new Date(year,m+1,0).getDate()
 const grouped={}
 for(const t of state.tasks){
  if(t.done)continue
  for(const time of schedule(t)){
   if(!time)continue
   const d=new Date(time)
   if(d.getFullYear()!==year||d.getMonth()!==m)continue
   ;(grouped[d.getDate()]??=[]).push({t,time})
  }
 }
 const today=new Date()
 const selected=year===today.getFullYear()&&m===today.getMonth()?today.getDate():1
 modal('提醒月曆',tabs+`<div class="row"><button type="button" id="prev">上個月</button><span style="text-align:center">${year} 年 ${m+1} 月</span><button type="button" id="nextMonth">下個月</button></div>
 <div class="calendar">${[...'日一二三四五六'].map(d=>'<small>'+d+'</small>').join('')}${'<span></span>'.repeat(first.getDay())}
 ${Array.from({length:last},(_,i)=>`<button type="button" data-day="${i+1}" class="${grouped[i+1]?'has':''}">${i+1}</button>`).join('')}</div><div id="agenda"></div>`)
 $('#prev').onclick=()=>agenda(new Date(year,m-1,1))
 $('#nextMonth').onclick=()=>agenda(new Date(year,m+1,1))
 $('#fields').onclick=e=>{const b=e.target.closest('[data-atab]');if(b)agenda(month,b.dataset.atab)}
 function select(day){
  document.querySelectorAll('[data-day]').forEach(b=>b.classList.toggle('selected',Number(b.dataset.day)===day))
  $('#agenda').innerHTML=(grouped[day]||[]).sort((a,b)=>a.time-b.time).map(({time,t})=>`<button type="button" class="suggest" data-action="edit" data-id="${t.id}">${local(time).slice(-5)} · ${esc(t.name)}</button>`).join('')||'<p>這天沒有待處理的提醒。</p>'
 }
 $('.calendar').onclick=e=>{if(e.target.dataset.day)select(Number(e.target.dataset.day))}
 select(selected)
}
async function restore(file){
 try{
  if(!file)return
  if(file.size>4000000)throw Error('請選擇小於 4 MB 的日序 JSON 備份。')
  const backup=readBackup(JSON.parse(await file.text()))
  if(!confirm('將以備份中的 '+backup.tasks.length+' 項待辦和 '+backup.lists.length+' 個清單取代本機資料與排程。請先保存目前的備份。確定還原？'))return
  Object.assign(state,backup)
  chosen=state.lists[0].id;current='all';draft=[];$('#search').value=''
  if(save()===false)return;dialog.close();toast('已還原本機資料')
 }catch(e){$('#error').textContent='無法還原。'+e.message}
}

installCenter({state,esc,toast,chosen:()=>chosen,desktop,mode:value=>{
 if(value&&!desktop&&(state.enabled||state.cancel)){alert('請先在通知設定停用推播，確認取消同步後再啟用公司模式。');return}
 if(value)recognition?.abort()
 state.company=value;save()
},commit:tasks=>{
 const prev=state.tasks
 state.tasks=tasks
 try{
  if(desktop){const error=desktop.save(state);if(error)throw Error(error)}
  else{
   if(state.enabled&&!state.company)state.pending=true
   localStorage.setItem('daylist',JSON.stringify(state))
  }
 }catch(e){state.tasks=prev;throw e}
 current='all';$('#search').value='';refresh()
}})

function avatar(key,stage,gear=null,form=0){
 const wears=(id,min)=>gear?gear.includes(id):stage>=min
 const chibi=({eye,mouth='smile',outfit,trim,backHair,frontHair,accent=''})=>`${backHair}
  <ellipse cx="46" cy="75" rx="19" ry="13" fill="${outfit}" stroke="${trim}" stroke-width="1.5"/>
  <ellipse cx="26" cy="73" rx="6" ry="4.5" fill="#fff0e4" stroke="#e2bba8" stroke-width="1"/>
  <ellipse cx="66" cy="73" rx="6" ry="4.5" fill="#fff0e4" stroke="#e2bba8" stroke-width="1"/>
  <ellipse cx="37" cy="86" rx="5.5" ry="3.5" fill="${trim}"/><ellipse cx="55" cy="86" rx="5.5" ry="3.5" fill="${trim}"/>
  <path d="M36 64Q46 70 56 64" fill="none" stroke="${trim}" stroke-width="2" stroke-linecap="round"/>
  <circle cx="46" cy="43" r="28" fill="#fff3ea" stroke="#e5c1ae" stroke-width="1.4"/>
  <g><ellipse cx="31" cy="44" rx="7.2" ry="8.4" fill="#2c2233"/><ellipse cx="61" cy="44" rx="7.2" ry="8.4" fill="#2c2233"/>
   <ellipse cx="31" cy="46.5" rx="5.6" ry="5" fill="${eye}"/><ellipse cx="61" cy="46.5" rx="5.6" ry="5" fill="${eye}"/>
   <circle cx="28.6" cy="40.5" r="2.6" fill="#fff"/><circle cx="58.6" cy="40.5" r="2.6" fill="#fff"/>
   <circle cx="33.5" cy="47.5" r="1.4" fill="#fff" opacity=".9"/><circle cx="63.5" cy="47.5" r="1.4" fill="#fff" opacity=".9"/></g>
  <ellipse cx="21" cy="52" rx="4.5" ry="2.6" fill="#ff9eb5" opacity=".55"/><ellipse cx="71" cy="52" rx="4.5" ry="2.6" fill="#ff9eb5" opacity=".55"/>
  ${mouth==='cat'?'<path d="M41.5 55.5Q43.8 59 46 56Q48.2 59 50.5 55.5" fill="none" stroke="#8a4f5e" stroke-width="1.8" stroke-linecap="round"/>':'<path d="M41 55.5Q46 60 51 55.5" fill="none" stroke="#8a4f5e" stroke-width="1.8" stroke-linecap="round"/>'}
  ${frontHair}${accent}`
 const shapes={
 bear:`<g fill="#a5613e"><circle cx="19" cy="25" r="14"/><circle cx="73" cy="25" r="14"/><rect x="21" y="55" width="50" height="36" rx="17"/></g>
 <g fill="#f6bb88"><circle cx="19" cy="25" r="8"/><circle cx="73" cy="25" r="8"/><ellipse cx="46" cy="78" rx="13" ry="11"/></g>
 <rect x="11" y="20" width="70" height="49" rx="24" fill="#cd8550"/><ellipse cx="46" cy="55" rx="14" ry="11" fill="#ffdfb0"/>`,
 owl:`<path fill="#53588e" d="M11 84Q13 52 46 45T81 84L66 80Q46 98 26 80Z"/>
 <ellipse cx="46" cy="72" rx="21" ry="17" fill="#fff0cb"/>
 <path d="M34 74l4 3 4-3m8 0 4 3 4-3m-16 6 4 3 4-3" fill="none" stroke="#cf9751" stroke-width="3"/>
 <path fill="#7975ae" d="M11 14L31 23Q46 17 61 23L81 14L77 34Q88 69 46 68Q4 69 15 34Z"/>
 <g fill="#fff4d5"><circle cx="30" cy="44" r="17"/><circle cx="62" cy="44" r="17"/></g>
 <path fill="#ffb039" d="M38 50L46 60L54 50L46 46Z"/>`,
 fox:` <path fill="#c66229" d="M56 84Q84 93 94 60Q70 51 64 72Z"/>
 <path fill="#fff1d9" d="M94 60Q83 55 77 61L80 66L75 69L87 73Z"/>
 <path fill="#ec893a" d="M26 83Q23 58 46 55Q68 54 68 84Q65 93 47 88Q24 93 26 83"/>
 <ellipse cx="47" cy="78" rx="11" ry="10" fill="#fff4df"/>
 <path fill="#ef8c3a" d="M14 46Q9 33 14 13Q17 7 35 24Q45 21 57 24Q76 6 79 14Q84 31 78 45L84 51Q76 69 46 69Q16 68 8 51Z"/>
 <path fill="#923f2b" d="M18 35L18 19L30 29ZM63 29L75 19L75 35Z"/>
 <path fill="#fff3dd" d="M9 51Q31 39 46 54Q60 39 83 51Q74 69 46 69Q20 69 9 51"/>
`,
 cat:`<path d="M61 82Q92 87 84 60" fill="none" stroke="#59647f" stroke-width="10" stroke-linecap="round"/>
 <path fill="#74819b" d="M24 82Q25 55 46 56T69 82Q69 93 46 88Q24 93 24 82"/>
 <ellipse cx="46" cy="79" rx="11" ry="10" fill="#fff9ef"/>
 <path fill="#8796b2" d="M13 40L14 14Q16 7 34 23Q46 20 58 23Q77 7 78 14L79 40Q87 69 46 69Q5 69 13 40"/>
 <path fill="#ffb3aa" d="M18 31L19 18L30 26ZM62 26L73 18L74 31Z"/>
 <path fill="#fff9ef" d="M14 54Q38 56 46 36Q54 56 78 54Q71 69 46 69Q21 69 14 54"/>
 <path d="M39 24l1 5m6-6v9m7-8-1 5M5 47l12 2M6 56l11-2M87 47l-12 2M86 56l-11-2" stroke="#4e5972" stroke-width="2.5" stroke-linecap="round"/>`,
 panda:`<g fill="#343946"><ellipse cx="46" cy="75" rx="26" ry="16"/><circle cx="20" cy="27" r="13"/><circle cx="72" cy="27" r="13"/></g>
 <ellipse cx="46" cy="78" rx="15" ry="11" fill="#fffdf5"/>
 <path fill="#fffdf5" stroke="#e1dcd1" d="M11 48Q14 18 46 18Q78 18 81 48Q81 69 46 69Q11 69 11 48"/>
 <g fill="#343946"><ellipse cx="28" cy="44" rx="10" ry="12" transform="rotate(32 28 44)"/><ellipse cx="64" cy="44" rx="10" ry="12" transform="rotate(-32 64 44)"/></g>`,
 bunny:`<circle cx="70" cy="77" r="10" fill="#fffdf7"/>
 <ellipse cx="46" cy="76" rx="23" ry="15" fill="#f3d3cc"/>
 <ellipse cx="46" cy="80" rx="12" ry="10" fill="#fffbf3"/>
 <path fill="#fff8ee" stroke="#e8c4bd" d="M20 35Q1 3 16 2Q28 1 35 28Q46 25 57 28Q64 1 76 2Q91 3 72 35Q92 68 46 69Q0 68 20 35Z"/>
 <path d="M18 10L26 28M74 10L66 28" stroke="#ffa9ac" stroke-width="7" stroke-linecap="round"/>`,
 bit:`<path d="M46 22V10" stroke="#0f766e" stroke-width="3.5" stroke-linecap="round"/><circle cx="46" cy="8" r="5" fill="#2dd4bf" stroke="#0f766e" stroke-width="1.5"/>
 <rect x="12" y="34" width="6" height="18" rx="3" fill="#0f766e"/><rect x="74" y="34" width="6" height="18" rx="3" fill="#0f766e"/>
 <rect x="24" y="64" width="44" height="24" rx="10" fill="#2a9d8f" stroke="#1b6b62" stroke-width="1.5"/>
 <rect x="38" y="70" width="16" height="10" rx="4" fill="#134e4a"/><circle cx="46" cy="75" r="3" fill="#5eead4"/>
 <rect x="17" y="21" width="58" height="44" rx="15" fill="#d8f3ee" stroke="#1b6b62" stroke-width="2"/>
 <rect x="23" y="30" width="46" height="26" rx="9" fill="#0f2926"/>
 <circle cx="34" cy="43" r="4" fill="#5eead4"/><circle cx="58" cy="43" r="4" fill="#5eead4"/>
 <path d="M40 50Q46 54 52 50" fill="none" stroke="#5eead4" stroke-width="2.2" stroke-linecap="round"/>`,
 nova:`<ellipse cx="46" cy="76" rx="22" ry="13" fill="#e2e8f0" stroke="#64748b" stroke-width="1.5"/>
 <rect x="36" y="70" width="20" height="8" rx="4" fill="#0ea5e9"/>
 <circle cx="15" cy="44" r="6" fill="#38bdf8" stroke="#0369a1" stroke-width="1.5"/><circle cx="77" cy="44" r="6" fill="#38bdf8" stroke="#0369a1" stroke-width="1.5"/>
 <rect x="17" y="19" width="58" height="47" rx="23" fill="#f8fafc" stroke="#64748b" stroke-width="1.8"/>
 <rect x="24" y="30" width="44" height="25" rx="12" fill="#0c4a6e"/>
 <path d="M30 43q4-6 8 0M54 43q4-6 8 0" fill="none" stroke="#7dd3fc" stroke-width="3" stroke-linecap="round"/>
 <circle cx="31" cy="36" r="2.2" fill="#e0f2fe" opacity=".7"/>`,
 gear:`<circle cx="15" cy="43" r="8" fill="#b45309" stroke="#78350f" stroke-width="1.5"/><circle cx="15" cy="43" r="3" fill="#fde68a"/>
 <circle cx="77" cy="43" r="8" fill="#b45309" stroke="#78350f" stroke-width="1.5"/><circle cx="77" cy="43" r="3" fill="#fde68a"/>
 <rect x="22" y="64" width="48" height="24" rx="8" fill="#92400e" stroke="#451a03" stroke-width="1.6"/>
 <circle cx="46" cy="76" r="6" fill="#fbbf24" stroke="#78350f" stroke-width="1.4"/><path d="M46 76l3-3" stroke="#451a03" stroke-width="1.6" stroke-linecap="round"/>
 <rect x="18" y="21" width="56" height="44" rx="11" fill="#d97706" stroke="#78350f" stroke-width="2"/>
 <rect x="24" y="31" width="44" height="24" rx="6" fill="#29180b"/>
 <circle cx="34" cy="43" r="4.5" fill="#fcd34d"/><circle cx="58" cy="43" r="4.5" fill="#fcd34d"/>
 <circle cx="34" cy="43" r="1.8" fill="#fffbeb"/><circle cx="58" cy="43" r="1.8" fill="#fffbeb"/>
 <path d="M40 50h12" stroke="#fbbf24" stroke-width="2.2" stroke-linecap="round"/>`,
 volt:`<path d="M28 22L18 8M64 22L74 8" stroke="#facc15" stroke-width="3.5" stroke-linecap="round"/>
 <circle cx="18" cy="8" r="3.5" fill="#fef08a"/><circle cx="74" cy="8" r="3.5" fill="#fef08a"/>
 <rect x="22" y="63" width="48" height="25" rx="9" fill="#334155" stroke="#0f172a" stroke-width="1.6"/>
 <path d="M48 67l-6 9h5l-3 9 8-11h-5z" fill="#facc15"/>
 <rect x="16" y="21" width="60" height="44" rx="12" fill="#475569" stroke="#1e293b" stroke-width="2"/>
 <rect x="22" y="31" width="48" height="23" rx="6" fill="#0f172a"/>
 <rect x="29" y="39" width="11" height="7" rx="2" fill="#fde047"/><rect x="52" y="39" width="11" height="7" rx="2" fill="#fde047"/>
 <path d="M39 50l4-2 3 2 3-2 4 2" fill="none" stroke="#facc15" stroke-width="1.8" stroke-linecap="round"/>`,
 echo:`<rect x="22" y="64" width="48" height="24" rx="12" fill="#a78bfa" stroke="#5b21b6" stroke-width="1.5"/>
 <path d="M34 78v-5m6 5v-8m6 8v-4m6 4v-9m6 9v-6" stroke="#f5d0fe" stroke-width="2.5" stroke-linecap="round"/>
 <path d="M16 42V34Q16 14 46 14T76 34V42" fill="none" stroke="#7c3aed" stroke-width="4.5" stroke-linecap="round"/>
 <rect x="9" y="33" width="10" height="22" rx="5" fill="#c4b5fd" stroke="#5b21b6" stroke-width="1.5"/>
 <rect x="73" y="33" width="10" height="22" rx="5" fill="#c4b5fd" stroke="#5b21b6" stroke-width="1.5"/>
 <rect x="18" y="22" width="56" height="43" rx="18" fill="#f3e8ff" stroke="#6d28d9" stroke-width="1.8"/>
 <rect x="24" y="31" width="44" height="25" rx="11" fill="#2e1065"/>
 <circle cx="35" cy="43" r="4" fill="#f472b6"/><circle cx="57" cy="43" r="4" fill="#f472b6"/>
 <path d="M40 50Q46 53 52 50" fill="none" stroke="#a7f3d0" stroke-width="2" stroke-linecap="round"/>`,
 aegis:`<rect x="12" y="61" width="16" height="16" rx="5" fill="#047857" stroke="#064e3b" stroke-width="1.5"/>
 <rect x="64" y="61" width="16" height="16" rx="5" fill="#047857" stroke="#064e3b" stroke-width="1.5"/>
 <path d="M22 62h48l-4 26H26z" fill="#334155" stroke="#0f172a" stroke-width="1.6"/>
 <polygon points="46,66 54,71 54,80 46,85 38,80 38,71" fill="#10b981" stroke="#a7f3d0" stroke-width="1.3"/>
 <path d="M22 22L46 15L70 22L74 52L62 64H30L18 52Z" fill="#cbd5e1" stroke="#334155" stroke-width="2"/>
 <path d="M25 34L46 31L67 34L64 50L46 54L28 50Z" fill="#064e3b"/>
 <polygon points="30,41 41,41 38,46 31,45" fill="#34d399"/><polygon points="62,41 51,41 54,46 61,45" fill="#34d399"/>`,
 momo:chibi({eye:'#ec4899',mouth:'cat',outfit:'#fdf2f8',trim:'#f472b6',
  backHair:`<ellipse cx="14" cy="52" rx="10" ry="19" transform="rotate(14 14 52)" fill="#f9a8d4" stroke="#db2777" stroke-width="1.3"/><ellipse cx="78" cy="52" rx="10" ry="19" transform="rotate(-14 78 52)" fill="#f9a8d4" stroke="#db2777" stroke-width="1.3"/>`,
  frontHair:`<path d="M16 40Q14 10 46 10Q78 10 76 40Q68 29 58 34Q52 24 46 35Q40 24 34 34Q24 29 16 40Z" fill="#fbcfe8" stroke="#ec4899" stroke-width="1.4"/>`,
  accent:`<path d="M19 31Q11 26 14 37L21 34Z" fill="#f43f5e"/><path d="M73 31Q81 26 78 37L71 34Z" fill="#f43f5e"/>`}),
 sora:chibi({eye:'#0284c7',mouth:'smile',outfit:'#e0f2fe',trim:'#0284c7',
  backHair:`<path d="M16 44Q12 66 26 69L66 69Q80 66 76 44Z" fill="#38bdf8" stroke="#0284c7" stroke-width="1.3"/>`,
  frontHair:`<path d="M16 42Q15 11 46 11Q77 11 76 42Q67 28 57 35Q46 21 34 35Q24 28 16 42Z" fill="#7dd3fc" stroke="#0284c7" stroke-width="1.4"/><path d="M46 12Q50 2 58 6Q52 10 49 14" fill="none" stroke="#0284c7" stroke-width="2.6" stroke-linecap="round"/>`,
  accent:`<path fill="#fde047" stroke="#ca8a04" stroke-width=".9" d="M64 25l2 4 4.5.5-3.3 3 1 4.5-4.2-2.2-4.2 2.2 1-4.5-3.3-3 4.5-.5Z"/>`}),
 yuna:chibi({eye:'#7c3aed',mouth:'cat',outfit:'#f5f3ff',trim:'#8b5cf6',
  backHair:`<path d="M14 40Q8 76 24 85L68 85Q84 76 78 40Z" fill="#c4b5fd" stroke="#7c3aed" stroke-width="1.3"/>`,
  frontHair:`<path d="M16 43Q16 10 46 10Q76 10 76 43Q67 26 53 35Q44 26 30 37Q22 30 16 43Z" fill="#ddd6fe" stroke="#7c3aed" stroke-width="1.4"/>`,
  accent:`<circle cx="25" cy="30" r="3.4" fill="#fde68a" stroke="#d97706" stroke-width=".9"/><circle cx="29" cy="27" r="2.2" fill="#fbcfe8"/>`}),
 ren:chibi({eye:'#2563eb',mouth:'smile',outfit:'#ccfbf1',trim:'#0f766e',
  backHair:`<path d="M16 40Q14 14 46 12Q78 14 76 40Z" fill="#2563eb"/>`,
  frontHair:`<path d="M15 41L19 25L29 14L44 10L62 12L74 23L77 41Q68 27 59 35L52 24L45 36L35 23L27 35Q21 29 15 41Z" fill="#3b82f6" stroke="#1d4ed8" stroke-width="1.4"/><path d="M44 11Q38 3 31 6" fill="none" stroke="#1d4ed8" stroke-width="2.6" stroke-linecap="round"/>`,
  accent:`<rect x="40" y="67" width="12" height="3.5" rx="1.6" fill="#0d9488"/>`}),
 haru:chibi({eye:'#d97706',mouth:'smile',outfit:'#ecfccb',trim:'#65a30d',
  backHair:`<circle cx="22" cy="29" r="11" fill="#f59e0b"/><circle cx="70" cy="29" r="11" fill="#f59e0b"/>`,
  frontHair:`<path d="M16 41Q12 22 27 16Q36 7 50 10Q67 8 74 21Q80 30 76 41Q66 28 57 35Q46 23 36 35Q25 27 16 41Z" fill="#fbbf24" stroke="#b45309" stroke-width="1.4"/>`,
  accent:`<path d="M35 67h22" stroke="#84cc16" stroke-width="2.2" stroke-linecap="round"/>`}),
 kuro:chibi({eye:'#06b6d4',mouth:'cat',outfit:'#1e293b',trim:'#14b8a6',
  backHair:`<path d="M15 44Q13 13 46 11Q79 13 77 44Z" fill="#0f172a"/>`,
  frontHair:`<path d="M15 42L21 20L36 12L50 11L68 18L77 42Q69 27 59 35L48 20L40 37L29 25Q22 30 15 42Z" fill="#334155" stroke="#0f172a" stroke-width="1.4"/>`,
  accent:`<path d="M40 65l6 6 6-6" fill="none" stroke="#2dd4bf" stroke-width="2.2" stroke-linecap="round"/>`})
 }
 return `<svg class="fox" viewBox="0 0 100 98" aria-hidden="true">
 <ellipse cx="51" cy="89" rx="39" ry="6" fill="#184c48" opacity=".2"/>
 ${form?'<g fill="'+(form===2?'#ffe590':'#b4efcc')+'" stroke="'+(form===2?'#cc883b':'#359780')+'" stroke-width="1.6"><path d="M30 84Q2 86 2 55L19 65L12 56Q31 58 30 84Z"/><path d="M61 84Q96 87 97 46L77 62L84 45Q58 56 61 84Z"/></g>':''}
 ${form===2?'<ellipse cx="46" cy="11" rx="32" ry="7" fill="none" stroke="#ffcf53" stroke-width="4"/><path fill="#fff5af" stroke="#eca130" d="M88 12l3 9 7 3-7 3-3 9-3-9-7-3 7-3Z"/>':''}
 ${gear?.includes('halo')?'<circle cx="46" cy="34" r="33" fill="none" stroke="#ffcf53" stroke-width="4" opacity=".9"/><path d="M46 -1v8M16 14l6 4M76 14l-6 4M8 36h8M84 36h-8" stroke="#f59e0b" stroke-width="2.6" stroke-linecap="round"/>':''}
 ${gear?.includes('galaxy')?'<path fill="#4c3d91" stroke="#c084fc" stroke-width="1.3" d="M12 88Q8 58 28 54L64 54Q84 58 80 88Q46 97 12 88Z"/><g fill="#fef08a"><circle cx="22" cy="70" r="1.8"/><circle cx="72" cy="68" r="1.6"/><circle cx="32" cy="81" r="1.4"/><circle cx="64" cy="82" r="2"/></g>':''}
 ${gear?.includes('cape')?'<path fill="#2d5fa1" stroke="#1e3a8a" stroke-width="1.2" d="M18 58Q6 72 8 88Q46 96 84 88Q86 72 74 58Z"/><path fill="#ffd458" d="M16 84Q46 91 76 84L75 88Q46 95 17 88Z"/>':''}
 ${gear?.includes('phoenix')?'<g stroke="#ea580c" stroke-width="1.2"><path fill="#f97316" d="M26 56Q2 42 8 18Q22 30 30 48Z"/><path fill="#fde047" d="M22 50Q8 40 12 24Q20 34 26 48Z"/><path fill="#f97316" d="M66 56Q90 42 84 18Q70 30 62 48Z"/><path fill="#fde047" d="M70 50Q84 40 80 24Q72 34 66 48Z"/></g>':''}
 ${shapes[key]}
 ${customFaceKeys.has(key)?'':`<g fill="${key==='panda'?'#fff':'#462e26'}"><ellipse cx="30" cy="44" rx="3" ry="4"/><ellipse cx="62" cy="44" rx="3" ry="4"/></g>${key==='panda'?'<g fill="#28212a"><circle cx="30" cy="45" r="2.2"/><circle cx="62" cy="45" r="2.2"/></g>':''}<g opacity="${key==='owl'?0:1}"><path fill="#462e26" d="M41 51Q46 48 51 51Q46 60 41 51"/>
 <path d="M38 56Q42 61 46 56Q50 61 54 56" fill="none" stroke="#693b2d" stroke-width="1.7"/></g>
 <path stroke="#f89876" stroke-width="4" stroke-linecap="round" d="M22 51h5m38 0h5"/>`}
 ${gear?.includes('glasses')?'<g fill="none" stroke="#eab308" stroke-width="2.4"><circle cx="30" cy="44" r="9.5" fill="#fffbeb" fill-opacity=".18"/><circle cx="62" cy="44" r="9.5" fill="#fffbeb" fill-opacity=".18"/><path d="M39.5 44h13M13 42l7.5 1.5M79 42l-7.5 1.5"/></g>':''}
 ${gear?.includes('hat')?'<g><ellipse cx="46" cy="24" rx="31" ry="6" fill="#8b5a2b"/><path fill="#a46c36" d="M25 23Q29 4 46 5Q63 4 67 23Z"/><rect x="25" y="18" width="42" height="4.5" rx="2" fill="#d99b52"/></g>':''}
 ${wears('scarf',1)?'<path fill="#087969" d="M24 63Q47 72 68 63L67 71L78 80L63 81L58 73Q38 76 24 70Z"/>':''}
 ${wears('star',2)?'<path fill="#ffd35b" d="M46 63l3 5 6 1-5 4 1 6-5-3-6 3 1-6-4-4 6-1Z"/>':''}
 ${wears('crown',3)?'<path fill="#ffce45" stroke="#bd732c" stroke-width="1.3" d="M33 24L29 9L40 15L46 3L52 15L63 9L59 24Z"/>':''}
 ${gear?.includes('bow')?'<path fill="#cd4256" d="M45 70Q22 55 28 81L46 75L64 81Q70 55 45 70"/><circle cx="46" cy="72" r="5" fill="#ff9c77"/>':''}
 ${gear?.includes('leaf')?'<path fill="#58b557" d="M46 23Q19 21 24 5Q45 4 46 23Q48 3 68 5Q66 22 46 23"/>':''}
 ${gear?.includes('moon')?'<path fill="#ffd458" stroke="#be7d29" d="M50 3A12 12 0 1 0 59 19Q41 23 50 3Z"/>':''}
 ${gear?.includes('emerald')?'<g><polygon points="46,60 55,69 46,81 37,69" fill="#10b981" stroke="#065f46" stroke-width="1.4"/><polygon points="46,63 51,69 46,74 41,69" fill="#a7f3d0"/></g>':''}
 ${gear?.includes('wand')?'<g><path d="M74 84L88 38" stroke="#b45309" stroke-width="3.2" stroke-linecap="round"/><path fill="#fde047" stroke="#ca8a04" stroke-width="1.2" d="M88 26l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1Z"/></g>':''}
 ${gear?.includes('shield')?'<g><path fill="#0f766e" stroke="#f59e0b" stroke-width="2" d="M6 56H24V68Q24 80 15 84Q6 80 6 68Z"/><path d="M15 61v17M10 68h10" stroke="#fde68a" stroke-width="2.2" stroke-linecap="round"/></g>':''}
 ${gear?.includes('banner')?'<g><path d="M78 86V22" stroke="#92400e" stroke-width="3" stroke-linecap="round"/><path fill="#107867" stroke="#fbbf24" stroke-width="1.4" d="M79 25L98 33L79 44Z"/><circle cx="78" cy="21" r="2.6" fill="#fbbf24"/></g>':''}</svg>`
}
function companion(done){
 const {level,xp,remaining,stage}=growth(done)
 const key=buddyKey()
 const info=journey(state.tasks)
 const worn=info.gear.find(([id,,ok])=>state.outfit===id&&ok)
 const gear=worn?[worn[0]]:state.outfit==='none'?[]:null
 const form=Number.isInteger(state.form)&&state.form>=0&&state.form<=info.form?state.form:info.form
 const title=(worn?.[1]||(gear?'湖畔':['湖畔','綠巾','星徽','皇冠'][stage]))+buddies[key]
 const face=avatar(key,stage,gear,form)
 $('#buddy').innerHTML=face+`<span class="xp"><b>Lv. ${level}　${title}</b><span class="xpTrack"><span style="width:${xp/30*100}%"></span></span>${xp} / 30 XP</span>`
 $('#buddy').onclick=()=>show('角色')
 function show(tab){
  const card=(attr,label,art,selected,locked='')=>`<button type="button" ${attr} aria-pressed="${selected}" ${locked?'disabled':''}>${art}<b>${label}</b>${locked?'<small>'+locked+'</small>':''}</button>`
  const options=(content)=>`<div class="buddies">${content}</div>`
  let content=''
  if(tab==='角色'){
   content='<h4 class="seriesTitle">動物夥伴</h4>'+options(Object.entries(animalBuddies).map(([id,name])=>card('data-buddy="'+id+'"',name,avatar(id,stage,gear,form),key===id)).join(''))+
   '<h4 class="seriesTitle">機器人系列</h4>'+options(Object.entries(robotBuddies).map(([id,name])=>card('data-buddy="'+id+'"',name,avatar(id,stage,gear,form),key===id)).join(''))+
   '<h4 class="seriesTitle">萌系動漫（女 3 · 男 3）</h4>'+options(Object.entries(animeBuddies).map(([id,name])=>card('data-buddy="'+id+'"',name,avatar(id,stage,gear,form),key===id)).join(''))+
   '<h3>角色進化</h3><div class="milestones">'+options(['湖畔','森翼','星耀'].map((name,i)=>card('data-form="'+i+'"',name,avatar(key,stage,gear,i),form===i,i>info.form?'完成 '+i*12+' 項':'')).join(''))+'</div><p>切換夥伴與型態會保留進度。每 3 項升一級，預設自動進化。</p>'
   if(Number.isInteger(state.form))content+='<button type="button" data-form="auto">恢復自動進化</button>'
   }else if(tab==='裝備'){
    content=`<h3>道具衣櫃　${info.gear.filter(g=>g[2]).length} / ${info.gear.length}</h3>`+options(info.gear.map(([id,name,ok,rule])=>card('data-gear="'+id+'"',name,avatar(key,stage,[id],form),worn?.[0]===id,ok?'':rule)).join(''))+
    `<div class="wrap"><button type="button" data-gear="auto" aria-pressed="${!gear}">自動搭配</button><button type="button" data-gear="none" aria-pressed="${gear?.length===0}">卸下裝備</button></div><p>選擇單件穿戴，或自動搭配等級解鎖的綠巾、星徽和皇冠。完成長期成就可解鎖更多限定道具。</p>`
   }else if(tab==='每日'){
    content='<h3>每日任務 · '+new Date().toLocaleDateString('zh-TW')+'</h3>'+info.quests.map(([name,rule,n,goal],i)=>`<div class="quest"><b>${name}</b><strong>${n>=goal?'✓ 完成':n+' / '+goal}</strong><small>${rule} · ${['初次出發徽章','紅結','新芽'][i]}</small><progress value="${Math.min(n,goal)}" max="${goal}"></progress></div>`).join('')+'<p>每天午夜重設。符合條件就會自動收藏獎勵，無須領取。累積 7 天完成待辦可獲得月冠。</p>'
   }else{
    content=`<h3>成就徽章　${info.badges.filter(b=>b[3]).length} / ${info.badges.length}</h3>
    <p class="medalStats">活躍 ${info.stats.days} 天 · 最長連擊 ${info.stats.bestStreak} 天 · 重要 ${info.stats.highDone} 項 · 專案 ${info.stats.projects} 個</p>
    <div class="medals">`+info.badges.map(([symbol,name,rule,ok,reward,cur,goal])=>`<div class="${ok?'unlocked':''}">${icon(symbol)}<b>${name}</b><small>${rule}</small>${goal?`<progress value="${cur}" max="${goal}"></progress><small>${cur} / ${goal}</small>`:''}${reward?`<span class="medalReward">道具：${reward}</span>`:''}<small>${ok?'✓ 已獲得':'尚未解鎖'}</small></div>`).join('')+'</div>'
   }
  modal('夥伴小屋',`<div class="portrait">${face}<strong>Lv. ${level} · ${title}</strong><span>累積 ${done*10} XP　再完成 ${remaining} 項升級</span></div>
   <div class="petTabs">${['角色','裝備','每日','徽章'].map(t=>`<button type="button" data-pet-tab="${t}" aria-pressed="${tab===t}">${t}</button>`).join('')}</div>
   ${content}<p>進度依保留的完成紀錄計算，刪除或還原待辦會重新計算獎勵。</p>`)
  $('#fields').onclick=e=>{
   const b=e.target.closest('button')
   if(!b||b.disabled)return
   const {buddy,petTab,form:chosen,gear:item}=b.dataset
   if(petTab)return show(petTab)
   if(buddy)state.buddy=buddy
   else if(chosen!=null)state.form=chosen==='auto'?null:Number(chosen)
   else if(item)state.outfit=item
   else return
   if(save()===false)return
   dialog.close()
   if(buddy)toast('已切換為'+buddies[buddy]+' · Lv. '+level)
   else $('#buddy').showPet(tab)
  }
 }
 $('#buddy').showPet=show
}
