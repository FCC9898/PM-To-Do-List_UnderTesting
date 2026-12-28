import {tr,english} from './language.js'
import {processOffice} from './center.js'
export function metrics(tasks,year,month=0,now=Date.now()){
 const start=+new Date(year,month?month-1:0,1)
 const until=+new Date(year,month||12,1)
 const done=tasks.filter(t=>t.done&&t.completed>=start&&t.completed<until&&t.completed<=now).sort((a,b)=>b.completed-a.completed)
 const dated=done.filter(t=>t.deadline)
 const onTime=dated.filter(t=>t.completed<=t.deadline).length
 const projects=new Set(done.map(t=>t.project?.trim()).filter(Boolean))
 return {done,onTime,dated:dated.length,projects:projects.size,rate:dated.length?Math.round(onTime*100/dated.length)+'%':'—',important:done.filter(t=>t.high).length}
}
export function results({state,esc,act,show,toast},period){
 const {year,month,en=english}=period
 const m=metrics(state.tasks,year,month)
 const label=year+(month?'-'+String(month).padStart(2,'0'):'')
 const names=en?['Completed','Projects involved','Important','On time / dated','On-time rate']:['已完成','涉及專案','重要工作','準時／有期限','準時率']
 const values=[m.done.length,m.projects,m.important,m.onTime+'/'+m.dated,m.rate]
 const summary=names.map((name,i)=>name+'  '+values[i])
 const text=[label+' '+(en?'Work summary':'工作成果'),...summary,'',...m.done.map(t=>'- '+(t.project?'['+t.project+'] ':'')+t.name)].join('\n')
 const change=patch=>{Object.assign(period,patch);show('績效')}
 const options=(list,v)=>list.map(n=>`<option value="${n}" ${n===v?'selected':''}>${n||tr('全年')}</option>`).join('')
 const years=new Set([new Date().getFullYear(),...state.tasks.filter(t=>t.done&&t.completed).map(t=>new Date(t.completed).getFullYear())])
 const stamp=t=>t?new Date(t).toLocaleString('sv-SE'):''
 async function exportBook(){
  try{
   const rows=[names,values,[],en?['Project','Task','Owner','Completed','Deadline','On time','Important']:['專案','任務','負責人','完成時間','期限','準時','重要'],
    ...m.done.map(t=>[t.project,t.name,t.owner,stamp(t.completed),stamp(t.deadline),!t.deadline?'—':t.completed<=t.deadline?'✓':'×',t.high?'★':''])]
   const {blob}=await processOffice({performance:rows})
   const a=document.createElement('a')
   a.href=URL.createObjectURL(blob);a.download='Daylist-'+label+'.xlsx';a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }catch(e){toast(e.message)}
 }
 const copy=async prompt=>{
  const draft=(prompt?(en?'Draft a performance review based only on these records. Separate results and open questions.':'請依以下紀錄撰寫績效自評，區分可證實成果與待補充資訊，不要自行推算節省成本。')+'\n':'')+text
  const box=document.querySelector('#perfText')
  box.value=draft
  try{await navigator.clipboard.writeText(draft);toast(tr('已複製，分享前請核對內容'))}catch{box.select()}
 }
 return tr`<div class="pair"><label>年度<select id="perfYear">${options([...years].sort((a,b)=>b-a),year)}</select></label><label>月份<select id="perfMonth">${options(Array.from({length:13},(_,i)=>i),month)}</select></label></div>`+
 act('period',tr('套用期間'),()=>change({year:+document.querySelector('#perfYear').value,month:+document.querySelector('#perfMonth').value}),'primary')+
 tr`<div class="pmStats"><b>完成 ${m.done.length}</b><b>準時率 ${m.rate}</b><b>重要 ${m.important}</b></div><textarea readonly rows="8" id="perfText">${esc(text)}</textarea><div class="wrap">`+
 act('lang',en?'中文':'English',()=>change({en:!en}))+act('copyResult',tr('複製報告'),()=>copy(false))+act('prompt',tr('複製 Copilot 提示詞'),()=>copy(true))+act('book',tr('匯出 Excel'),exportBook)+tr('</div><p>依完成日期統計。準時率只計有明確期限的已完成任務，使用目前紀錄的期限。未記錄完成日期的項目不計入。提示詞只複製到剪貼簿。</p>')
}
