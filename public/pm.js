import {tr,english} from './language.js'
import {results} from './results.js'
import {portfolio} from './portfolio.js'
import {due,rank,overdue,daysWaiting,ownerGroups,ownerDigest,nextWorkday,deferTask} from './workflow.js'
const day=t=>new Date(t).toLocaleDateString('sv-SE')
const deadline=t=>t.deadline||due(t)
export const defaults=[1,3,5,7]
export function followLevel(days,rules=defaults){
 return [tr('等待中'),tr('提醒對方'),tr('再次催辦'),tr('建議升級'),tr('建議通知主管')][rules.filter(n=>days>=n).length]
}
export function assistantLine(tasks,name,now=Date.now()){
 let urgent=0,waiting=0,open=0
 for(const t of tasks)if(!t.done){
  open++
  if(overdue(t,now))urgent++
  if(t.waiting)waiting++
 }
 if(english){
  let message='All clear! Review your progress.'
  if(urgent)message=`${urgent} overdue. Start with the most urgent.`
  else if(waiting)message=`${waiting} awaiting replies. Draft a follow-up.`
  else if(open)message=new Date(now).getHours()>=17?'Time to plan tomorrow.':`${open} open. Start with your top three.`
  return name+' · '+message
 }
 return name+' · '+(!open?tr('清單已清空，來看看今天的成果！'):urgent?tr('有 ')+urgent+tr(' 項逾期，先處理最急的吧。'):waiting?tr('有 ')+waiting+tr(' 項等回覆，來整理催辦草稿。'):new Date(now).getHours()>=17?tr('準備下班了，來排明日優先順序。'):tr('還有 ')+open+tr(' 項待辦，今天先從前三項開始。'))
}
export function installPM(ctx){
 const {state,save,modal,toast,esc,uid,edit,desktop}=ctx
 const $=s=>document.querySelector(s)
 const button=(key,label,cls='')=>`<button type="button" class="${cls}" data-pm="${key}">${esc(label)}</button>`
 const period={year:new Date().getFullYear(),month:0}
 const tabs=['今日','催辦','決策','戰情','甘特圖','績效','設定']
 function show(tab,page=0){
  const now=Date.now(),today=day(now),cfg=state.pm??={},rules=cfg.rules||defaults
  const source=state.tasks
  const decisions=cfg.decisions||[]
  const actions={}
  const act=(id,label,fn,cls)=>{actions[id]=fn;return button(id,label,cls)}
  let pager=''
  const details=[]
  function paginate(items,size=40){
   if(items.length<=size)return items
   const pages=Math.ceil(items.length/size)
   page=Math.min(page,pages-1)
   pager='<div class="wrap">'+(page?act('prev',tr('上一頁'),()=>show(tab,page-1)):'')+
    tr('<span>第 ')+(page+1)+' / '+pages+tr(' 頁 · 共 ')+items.length+tr(' 項</span>')+
    (page+1<pages?act('next',tr('下一頁'),()=>show(tab,page+1)):'')+'</div>'
   return items.slice(page*size,(page+1)*size)
  }
  function draft(text){
   modal(tr('本機草稿'),tr`<textarea id="pmDraft" rows="12">${esc(text)}</textarea><div class="wrap">${button('copy',tr('複製草稿'),'primary')}${button('back',tr('返回'))}</div><p>僅產生草稿，不會寄信。</p>`)
   $('[data-pm=back]').onclick=()=>show(tab)
   $('[data-pm=copy]').onclick=async()=>{
    try{await navigator.clipboard.writeText($('#pmDraft').value);toast(tr('已複製'))}
    catch{$('#pmDraft').select();toast(tr('請按 Ctrl + C 複製'))}
   }
  }
  function persist(patch){
   state.pm={...state.pm,...patch}
   if(save()!==false)show(tab)
  }
  const field=(id,label,value='')=>`<label>${label}<input id="${id}" maxlength="300" value="${esc(value)}"></label>`
  const names=items=>items.map(t=>'- '+(t.project?'['+t.project+'] ':'')+t.name).join('\n')||tr('無')
  let content=''
  if(tab==='績效')content=results({state,esc,act,show,toast},period)
  else if(tab==='戰情'||tab==='甘特圖')content=portfolio({state,act,esc,edit,persist,tab,paginate,details})
  else if(tab==='今日'){
   const active=state.tasks.filter(t=>!t.done)
   const midnight=new Date(now)
   const start=midnight.setHours(0,0,0,0)
   const tomorrow=midnight.setDate(midnight.getDate()+1)
   const after=midnight.setDate(midnight.getDate()+1)
   const isToday=time=>time>=start&&time<tomorrow
   const tomorrowItems=active.filter(t=>deadline(t)>=tomorrow&&deadline(t)<after)
   const done=state.tasks.filter(t=>t.done&&isToday(t.completed))
   const top=[...active].sort((a,b)=>rank(b,now)-rank(a,now)||(deadline(a)||Infinity)-(deadline(b)||Infinity)).slice(0,3)
   const late=active.filter(t=>overdue(t,now)),dueToday=active.filter(t=>isToday(deadline(t)))
   content=tr`<div class="pmStats"><b>完成 ${done.length}</b><b>今日到期 ${dueToday.length}</b><b>逾期 ${late.length}</b></div><h3>優先處理</h3>`+
    (top.map((t,i)=>act('task'+i,(i+1)+'　'+t.name+' · '+(t.blocked?tr('卡關'):t.waiting?tr('待回覆'):t.project||tr('待處理')),()=>edit(t),'pmTask')).join('')||tr('<p>已清空所有待辦。</p>'))+
    tr('<h3>下班整理</h3><p>明日到期 ')+tomorrowItems.length+tr(' 項 · 待回覆 ')+active.filter(t=>t.waiting).length+tr(' 項</p><div class="wrap">')+act('daily',tr('產生日報'),()=>draft(tr('工作日報 ')+today+tr('\n今日完成\n')+names(done)+tr('\n逾期\n')+names(late)+tr('\n待回覆\n')+names(active.filter(t=>t.waiting))+tr('\n明日到期\n')+names(tomorrowItems)+tr('\n接下來的優先事項\n')+names(top)))+
    act('plan',tr('安排下個工作日'),()=>{
     const items=active.filter(t=>overdue(t,now)||isToday(deadline(t)))
     if(!items.length)return toast(tr('沒有逾期或今日到期的待辦'))
     if(!confirm(tr('將以下項目順延至下個工作日 09:00？\n')+names(items)))return
     for(const t of items)deferTask(t,nextWorkday(now), tr('下班整理'))
     save();show(tab)
    })+tr('</div><p>晨間與下班整理通知可在 Windows 通知設定中開啟。</p>')
  }else if(tab==='催辦'){
   const groups=ownerGroups(state.tasks.filter(t=>!t.done&&t.waiting),now)
   content=tr('<p>依等待天數建議下一步。實際寄出後再記錄催辦。</p>')+ (paginate(groups).map((g,i)=>{
    const count=g.tasks.reduce((n,t)=>n+(t.history||[]).filter(h=>h.note==='PM 催辦已送出').length,0)
    return tr`<section class="pmCard"><b>${esc(g.owner)} · ${followLevel(g.maxDays,rules)}</b><p>${g.tasks.length} 項 · 最久 ${g.maxDays} 天 · 已催辦 ${count} 項次</p><div class="wrap">`+
     act('draft'+i,tr('中英文草稿'),()=>draft(ownerDigest(g.tasks,g.owner,now,{escalate:g.maxDays>=rules[2]})))+
     act('log'+i,tr('記錄已催辦'),()=>{
      if(!confirm(tr('已向 ')+g.owner+tr(' 催辦這 ')+g.tasks.length+tr(' 項？')))return
      for(const t of g.tasks)(t.history??=[]).unshift({at:Date.now(),note:'PM 催辦已送出'})
      save();show(tab)
     })+'</div></section>'
   }).join('')||tr('<p>沒有指定負責人的待回覆事項。</p>'))
  }else if(tab==='決策'){
   function entry(old={}){
    const fields=[['project',tr('專案')],['title',tr('決策內容')],['owner',tr('決策者')],['reason',tr('原因與背景')],['impact',tr('影響範圍')],['people',tr('參與者')],['original',tr('原交期')],['revised',tr('新交期')],['link',tr('郵件連結')],['next',tr('後續行動')]]
    modal(tr('決策紀錄'),tr`<label>日期<input type="date" id="pmDate" value="${esc(old.date||today)}"></label>`+fields.map(([k,label])=>field('pm'+k,label,old[k])).join('')+tr('<label><input type="checkbox" id="pmFollow"> 後續行動另建待辦</label>'),()=>{
     const row={id:old.id||uid(),date:$('#pmDate').value}
     for(const [k] of fields)row[k]=$('#pm'+k).value.trim()
     if(!row.date||!row.title||!row.project)throw Error(tr('請填寫日期、專案及決策內容'))
     if($('#pmFollow').checked){
      if(!row.next||row.next.length>100)throw Error(tr('後續行動須為 1 至 100 字'))
      state.tasks.unshift({id:uid(),name:row.next,project:row.project,link:row.link,list:state.lists[0].id,created:Date.now(),times:[],done:false})
     }
     persist({decisions:[row,...decisions.filter(d=>d.id!==row.id)]})
     return false
    })
   }
   content=act('new',tr('＋ 新增決策'),()=>entry(),'primary')+paginate(decisions).map((d,i)=>`<section class="pmCard"><small>${esc(d.date)} · ${esc(d.project)} · ${esc(d.owner)}</small><b>${esc(d.title)}</b><p>${esc(d.reason)}　${esc(d.impact)}</p><div class="wrap">`+act('edit'+i,tr('查看與編輯'),()=>entry(d))+act('del'+i,tr('刪除'),()=>{if(confirm(tr('刪除此決策？')))persist({decisions:decisions.filter(x=>x!==d)})})+'</div></section>').join('')
  }else if(tab==='設定'){
   content=tr('<h3>催辦門檻（天）</h3><div class="pair">')+[tr('首次提醒'),tr('再次催辦'),tr('建議升級'),tr('通知主管')].map((t,i)=>field('rule'+i,t,rules[i])).join('')+'</div>'+act('rules',tr('保存設定'),()=>{
    const values=rules.map((_,i)=>Number($('#rule'+i).value))
    if(values.some((x,i)=>!Number.isInteger(x)||x<1||x>365||i&&x<=values[i-1]))return $('#error').textContent=tr('請輸入 1 至 365 之間遞增的整數')
    persist({rules:values})
   },'primary')
  }
  modal(tr('PM 工作助手'),`<div class="pmNav">${tabs.map(t=>act(t,tr(t),()=>show(t),tab===t?'primary':'')).join('')}</div><div id="pmBody">${content}${pager}</div>`)
  for(const section of document.querySelectorAll('#pmBody [data-risk]')){
   const hits=details[section.dataset.risk]
   const body=section.querySelector('div')
   section.ontoggle=()=>{
    body.replaceChildren()
    if(!section.open)return
    for(const task of hits){
     const item=document.createElement('button')
     item.type='button'
     item.className='pmTask'
     item.textContent=task.name
     item.onclick=()=>source===state.tasks?edit(task):show(tab)
     body.append(item)
    }
   }
  }
  $('#fields').onclick=e=>{
   const key=e.target.closest('[data-pm]')?.dataset.pm
   if(!key)return
   if(source!==state.tasks){show(tab);return}
   actions[key]?.()
  }
 }
 return show
}
