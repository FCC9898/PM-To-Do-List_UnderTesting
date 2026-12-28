import {tr,english} from './language.js'
function clipboardTable(html){
 if(!html||html.length>2000000)return ''
 const inert=document.createElement('template')
 inert.innerHTML=html
 const table=inert.content.querySelector('table')
 if(!table)return ''
 return Array.from(table.rows,r=>Array.from(r.cells,c=>c.textContent.replace(/\s+/g,' ').trim()).join('\t')).join('\n')
}
async function clipboardText(){
 if(navigator.clipboard.read){
  const items=await navigator.clipboard.read()
  for(const item of items){
   if(item.types.includes('text/html')){
    const text=clipboardTable(await (await item.getType('text/html')).text())
    if(text)return text
   }
   if(item.types.includes('text/plain'))return (await item.getType('text/plain')).text()
  }
 }
 return navigator.clipboard.readText()
}
import {promptText as chinesePrompt,parseDeadline,localText,finished,duplicates,makeTasks,classify} from './importer.js'

export function processOffice(data){
 return new Promise((resolve,reject)=>{
  const worker=new Worker(new URL('./office-worker.js',import.meta.url),{type:'module'})
  const timeout=setTimeout(()=>finish({error:tr('檔案處理逾時，請縮小檔案或分批匯入。')}),30000)
  function finish(result){
   worker.terminate();clearTimeout(timeout)
   if(result.error)reject(Error(result.error))
   else resolve(result)
  }
  worker.onmessage=e=>finish(e.data)
  worker.onerror=()=>finish({error:tr('無法載入本機解析工具，請重新啟動日序。')})
  worker.postMessage(data)
 })
}

export function installCenter({state,esc,listLabel,presetLabel,commit,chosen,mode,desktop,toast}){
 const dlg=document.createElement('dialog')
 dlg.id='office'
 document.body.append(dlg)
 const $=s=>dlg.querySelector(s)
 let rows=[],session=0
 const close=()=>dlg.close()
 dlg.addEventListener('close',()=>{if(dlg.open)return;session++;rows=[];dlg.replaceChildren()})
 dlg.onclick=e=>e.stopPropagation()
 const say=text=>{$('#notice').textContent=text}
 function open(){
  const promptText=english?`Review this Outlook thread. Return only a table of open actions, one per row.
Project | Action Item | Owner | Deadline | Priority | Status | Next Step
Use YYYY-MM-DD and add HH:mm in local 24-hour time if known. Priority: High, Medium or Low. Status: Open, In progress or Waiting. Enter TBD for unknowns. Do not guess owners or dates. Exclude message bodies, signatures and commentary.`:chinesePrompt
  if(document.querySelector('dialog[open]'))return false
  session++;document.body.classList.remove('open')
  const projects=Array.from(new Set(state.tasks.map(t=>(t.project||'').trim()).filter(Boolean))).sort()
  dlg.innerHTML=tr`<div class="cap"><h2>Copilot 匯入中心</h2><button id="leave" aria-label="關閉匯入">✕</button></div>
   <section id="start">
   <div class="privacy"><label><input type="checkbox" id="company" ${state.company?'checked':''}>公司模式</label><span id="policy"></span></div>
   <h3>1　整理 Outlook 郵件</h3>
   <div class="tip"><span>複製提示詞，貼到 Outlook 內建 Copilot，再複製回覆表格。</span><button id="copyPrompt">複製提示詞</button></div>
   <details><summary>檢視提示詞</summary><textarea readonly rows="5">${esc(promptText)}</textarea></details>
   <h3>2　貼上表格或選擇檔案</h3>
   <textarea id="pasteArea" rows="5" aria-label="Copilot 表格" placeholder="貼上 Copilot 表格，保留欄位標題。支援 Markdown、Excel 複製內容和 CSV。"></textarea>
   <input type="file" hidden multiple id="officeFiles" accept=".eml,.msg,.ics,.xlsx,.csv,.tsv,.txt">
   <button id="dropzone">選擇或拖入檔案<span>MSG · EML · ICS · XLSX · CSV · TSV · TXT</span></button>
   <p>僅在本機解析。郵件只帶入主旨、寄件人與識別碼，不保存內文或附件。每檔上限 10 MB。</p>
   <div class="cap"><div class="row" style="gap:6px"><select id="excelProject" aria-label="匯出專案範圍"><option value="all">全部專案</option>${projects.map(p=>`<option value="${esc(p)}">${esc(p)}</option>`).join('')}</select><button id="excelOut">匯出 Excel Tracker</button></div><button class="primary" id="preview">預覽匯入</button></div>
   </section><section id="review" hidden></section><div id="notice" role="status"></div>`
  $('#leave').onclick=close
  const policy=()=>$('#policy').textContent=state.company?tr('已停用日序的外部 AI、線上語音與雲端同步。')+(desktop?tr('本機提醒照常運作。'):tr('網頁推播停用。')):tr('不會自動讀取信箱或剪貼簿。')+(!desktop&&state.enabled?tr('已開啟推播，提醒文字將傳送到排程伺服器。'):'')
  policy()
  $('#company').onchange=e=>{mode(e.target.checked);e.target.checked=!!state.company;policy()}
  $('#copyPrompt').onclick=async()=>{
   try{await navigator.clipboard.writeText(promptText);say(tr('提示詞已複製，請貼到 Outlook 的 Copilot。'))}
   catch{$('details').open=true;$('details textarea').select();say(tr('已選取提示詞，請手動複製。'))}
  }
  $('#pasteArea').onpaste=e=>{
   const table=clipboardTable(e.clipboardData.getData('text/html'))
   if(table){e.preventDefault();$('#pasteArea').value=table}
  }
  $('#preview').onclick=()=>run({text:$('#pasteArea').value})
  $('#officeFiles').onchange=e=>{files([...e.target.files]);e.target.value=''}
  $('#dropzone').onclick=()=>$('#officeFiles').click()
  $('#excelOut').onclick=()=>{
   const scope=$('#excelProject')?.value||'all'
   const list=scope==='all'?state.tasks:state.tasks.filter(t=>(t.project||'').trim()===scope)
   run({exportRows:list.map(t=>({...t,deadline:t.deadline||t.times.filter(Boolean).at(-1)})),exportCount:list.length,exportLabel:scope==='all'?'':scope+' '})
  }
  dlg.showModal()
  $('#pasteArea').focus()
  return true
 }
 function files(items){
  if(!items.length)return say(tr('未取得檔案，請先從 Outlook 另存郵件，再拖入檔案。'))
  if(items.length>50||items.reduce((sum,f)=>sum+f.size,0)>25*1024*1024)return say(tr('單批最多 50 個檔案，合計 25 MB。'))
  run({files:items})
 }
 async function run(data){
  const id=++session
  say(tr('正在本機處理…'))
  try{
   const result=await processOffice(data)
   if(id!==session||!dlg.open)return
   if(result.blob){
    const a=document.createElement('a')
    const tag=data.exportLabel?data.exportLabel.trim().replace(/[^\w\u4e00-\u9fff-]+/g,'_')+'-':''
    a.href=URL.createObjectURL(result.blob);a.download='Daylist-'+tag+localText(Date.now()).slice(0,10)+'.xlsx';a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);say(tr('已建立 Excel Tracker，包含 ')+(data.exportCount??state.tasks.length)+tr(' 筆待辦。'));return
   }
   rows=result.rows
   const flags=classify(rows,state.tasks)
   rows.forEach((r,i)=>r.selected=!flags[i].skip)
   renderReview()
  }catch(e){if(id===session&&dlg.open)say(e.message)}
 }
 function renderReview(){
  say('')
  $('#start').hidden=true
  const area=$('#review');area.hidden=false
  const field=(r,k,label,max)=>`<label>${label}<input data-k="${k}" maxlength="${max}" value="${esc(r[k])}" placeholder="TBD"></label>`
  area.innerHTML=tr`<div class="choices">
  <label>加入清單<select id="dest">${state.lists.map(l=>`<option value="${l.id}" ${l.id===chosen()?'selected':''}>${esc(listLabel(l))}</option>`).join('')}</select></label>
  <label>提醒方式<select id="pattern"><option value="single">期限當下</option><option value="none">不新增提醒</option>${state.presets.map((p,i)=>tr`<option value="${i}">${esc(presetLabel(p))} · 提前 ${p.a} / ${p.b} 分及當下</option>`).join('')}</select></label>
  <label>只有日期時<input id="fallback" type="time" value="17:00"></label></div>
  <p>當地時間。期限不明請填 TBD，已過時間不補發。更新保留清單、子任務和追蹤紀錄，選擇提醒會取代舊三階段。${state.enabled?'':tr('目前通知未開啟。')}</p>
  <div class="cap"><button id="allNew">選取全部新項目</button><button id="unselect">取消全選</button><b id="count"></b></div>
  <div id="items">${rows.map((r,i)=>tr`<article data-index="${i}">
   <div class="row"><input type="checkbox" aria-label="選取第 ${i+1} 項" class="pick" ${r.selected?'checked':''}><small>${i+1} · ${esc(r.source)}</small><b class="flag"></b><button class="merge" hidden>更新舊任務</button></div>
   <div class="sheet">${field(r,'name',tr('行動項目'),100)}${field(r,'owner',tr('負責人'),50)}${field(r,'deadline',tr('期限 YYYY-MM-DD HH:mm'),32)}
   ${field(r,'project',tr('專案'),120)}<label>優先度<select data-k="priority">${['','High','Medium','Low'].map((v,j)=>`<option value="${v}" ${r.priority===v?'selected':''}>${['TBD',tr('高'),tr('中'),tr('低')][j]}</option>`).join('')}</select></label>${field(r,'status',tr('狀態'),80)}</div>
   ${field(r,'nextStep',tr('下一步'),1000)}${r.note?'<small>'+esc(r.note)+'</small>':''}</article>`).join('')}</div>
  <div class="cap foot"><button id="back">返回</button><button class="primary" id="applyImport">批次建立待辦</button></div>`
  const nodes=Array.from(area.querySelectorAll('article'))
  function update(){
   const seen=[]
   let total=0
   for(const [i,r] of rows.entries()){
    const node=nodes[i],box=node.querySelector('.pick'),merge=node.querySelector('.merge')
    const match=duplicates(r,state.tasks),duplicate=duplicates(r,seen)
    const due=parseDeadline(r.deadline,$('#fallback').value)
    const issue=!r.name.trim()?tr('缺少任務名稱'):finished(r.status)||match?.done?tr('已完成或取消'):duplicate?tr('批次內重複'):Number.isNaN(due)?tr('請修正日期'):''
    if(!match||match.id!==r.update||issue)r.update=null
    merge.hidden=!match||!!issue
    merge.textContent=r.update?tr('取消更新'):tr('更新舊任務')
    merge.onclick=()=>{r.update=r.update?null:match.id;r.selected=!!r.update;update()}
    box.disabled=!!issue||!!match&&!r.update
    if(box.disabled)r.selected=false
    box.checked=r.selected
    if(r.selected){total++;seen.push(r)}
    node.classList.toggle('selected',r.selected)
    node.querySelector('.flag').textContent=issue||(match?(r.update?tr('將更新'):tr('已有相符待辦')):!due?tr('期限待定'):due<=Date.now()?tr('已逾期'):tr('新增'))
   }
   $('#count').textContent=total+' / '+rows.length+tr(' 已選')
   $('#applyImport').disabled=!total
  }
  area.oninput=e=>{
   const node=e.target.closest('article')
   if(node){
    const r=rows[node.dataset.index]
    if(e.target.dataset.k){
     r[e.target.dataset.k]=e.target.value
     if(['owner','priority','nextStep'].includes(e.target.dataset.k))return
    }
    else if(e.target.classList.contains('pick'))r.selected=e.target.checked
   }
   update()
  }
  $('#allNew').onclick=()=>{rows.forEach(r=>{r.update=null;r.selected=true});update()}
  $('#unselect').onclick=()=>{rows.forEach(r=>{r.update=null;r.selected=false});update()}
  $('#back').onclick=()=>{area.hidden=true;$('#start').hidden=false;say('')}
  $('#applyImport').onclick=()=>{
   try{
    const preset=state.presets[$('#pattern').value],offsets=preset?[preset.a,preset.b,0]:$('#pattern').value==='single'?[0]:[]
    if(!state.lists.some(l=>l.id===$('#dest').value))throw Error(tr('目標清單已變更，請重新預覽。'))
    const result=makeTasks(rows,state.tasks,{list:$('#dest').value,offsets,hour:$('#fallback').value})
    if(result.updated&&!confirm(tr('確認更新 ')+result.updated+tr(' 項既有待辦？未填寫的欄位會保留原值。')))return
    commit(result.tasks);close();toast(tr('已新增 ')+result.added+tr(' 項，更新 ')+result.updated+tr(' 項'))
   }catch(e){say(e.message)}
  }
  update();dlg.scrollTop=0
 }
 document.querySelectorAll('[data-import]').forEach(b=>b.onclick=open)
 document.addEventListener('keydown',async e=>{
  if(!(e.ctrlKey||e.metaKey)||!e.shiftKey||e.key.toLowerCase()!=='v'||document.querySelector('dialog[open]'))return
  e.preventDefault()
  if(!open())return
  if(state.enterprise){$('#pasteArea').focus();say(tr('企業安全模式請按 Ctrl + V 手動貼上。'));return}
  const id=session
  try{const text=await clipboardText();if(dlg.open&&id===session){$('#pasteArea').value=text;run({text})}}
  catch{if(dlg.open&&id===session)say(tr('請在文字框按 Ctrl + V 貼上。'))}
 })
 document.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault()})
 document.addEventListener('drop',e=>{
  if(!e.dataTransfer.types.includes('Files'))return
  e.preventDefault()
  if(!dlg.open&&!open())return
  if(!$('#review').hidden)return say(tr('請先返回再拖入新檔案。'))
  files([...e.dataTransfer.files])
 })
}
