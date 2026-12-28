import {tr,english} from './language.js'
import {due,overdue,daysWaiting} from './workflow.js'
export const factors=['重要且逾期','卡關','延期至少兩次','等待超過五天','三天內到期']
export const weights=[30,25,20,15,10]
export const end=t=>t.deadline||due(t)
export function risk(tasks,now=Date.now(),points=weights){
 const active=tasks.filter(t=>!t.done)
 const flags=[t=>t.high&&overdue(t,now),t=>t.blocked,t=>t.slips>=2,t=>t.waiting&&daysWaiting(t,now)>5,t=>end(t)>now&&end(t)<=now+3*86400000]
 const reasons=flags.flatMap((test,i)=>{
  const hits=active.filter(test)
  return hits.length?[{factor:factors[i],points:points[i],hits}]:[]
 })
 return {score:Math.min(100,reasons.reduce((s,r)=>s+r.points,0)),reasons}
}
export function timeline(t,now=Date.now()){
 const start=new Date(now);start.setHours(0,0,0,0)
 const index=ms=>{
  const d=new Date(ms)
  return (Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())-Date.UTC(start.getFullYear(),start.getMonth(),start.getDate()))/86400000
 }
 if(!end(t))return null
 const last=index(end(t))
 if(last<0||last>13)return null
 const first=Math.min(last,Math.max(0,index(t.created||now)))
 return {first,length:last-first+1}
}
export function portfolio({state,act,esc,edit,persist,tab,paginate,details}){
 const now=Date.now(),cfg=state.pm||{},points=cfg.weights||weights
 const open=state.tasks.filter(t=>!t.done)
 if(tab==='甘特圖'){
  const days=Array.from({length:14},(_,i)=>{const d=new Date(now);d.setDate(d.getDate()+i);return d.getDate()})
  const rows=open.filter(t=>timeline(t,now)).sort((a,b)=>end(a)-end(b))
  return tr('<p>從今天起 14 天內到期的待辦。橫條從建立日延伸至期限，未設期限則用最後提醒。點選可編輯。</p><div class="gantt"><div>')+days.map(n=>'<small>'+n+'</small>').join('')+'</div>'+
   paginate(rows).map((t,i)=>{
    const {first,length}=timeline(t,now)
    return act('g'+i,(t.project?t.project+' · ':'')+t.name,()=>edit(t),'gLabel')+
     `<div><i class="${t.blocked?'stuck':''}" style="grid-column:${first+1}/span ${length}"></i></div>`
   }).join('')+'</div>'+(rows.length?'':tr('<p>未來兩週沒有到期項目。</p>'))
 }
 const groups=new Map()
 for(const t of state.tasks){
  const k=t.project||tr('未分專案')
  if(!groups.has(k))groups.set(k,[])
  groups.get(k).push(t)
 }
 const projects=Array.from(groups,([name,tasks])=>({name,tasks,...risk(tasks,now,points)})).filter(p=>p.tasks.some(t=>!t.done)).sort((a,b)=>b.score-a.score)
 const levels=cfg.levels||[30,50,70]
 return tr`<div class="pmStats"><b>逾期 ${open.filter(t=>overdue(t,now)).length}</b><b>等待 ${open.filter(t=>t.waiting).length}</b><b>卡關 ${open.filter(t=>t.blocked).length}</b></div>`+
 (paginate(projects,15).map(({name,tasks,score,reasons})=>{
  const level=levels.filter(n=>score>=n).length
  const done=tasks.filter(t=>t.done).length
  return tr`<section class="pmCard"><small class="risk r${level}">${[tr('正常'),tr('注意'),tr('高風險'),tr('建議升級')][level]} · ${score} ${english?'pts':'分'}</small><b>${esc(name)}</b><progress value="${done}" max="${tasks.length}"></progress> ${done}/${tasks.length}`+reasons.map(r=>`<details data-risk="${details.push(r.hits)-1}"><summary>${tr(r.factor)} +${r.points}（${r.hits.length}）</summary><div></div></details>`).join('')+'</section>'
 }).join('')||tr('<p>沒有進行中的專案。</p>'))+
 tr('<details><summary>調整風險規則</summary><p>各條件每個專案只加一次，總分上限 100。</p><div class="pair">')+[...factors.map(x=>tr(x)),tr('注意門檻'),tr('高風險門檻'),tr('升級門檻')].map((name,i)=>`<label>${name}<input type="number" id="risk${i}" min="0" max="100" value="${Number([...points,...levels][i])}"></label>`).join('')+'</div>'+
 act('weight',tr('儲存規則'),()=>{
  const a=Array.from({length:8},(_,i)=>document.querySelector('#risk'+i).valueAsNumber)
  if(a.some(n=>!Number.isInteger(n)||n<0||n>100)||!(a[5]>0&&a[5]<a[6]&&a[6]<a[7]))return document.querySelector('#error').textContent=tr('請輸入 0 至 100 整數，門檻須為正數且遞增。')
  persist({weights:a.slice(0,5),levels:a.slice(5)})
 },'primary')+'</details>'
}
