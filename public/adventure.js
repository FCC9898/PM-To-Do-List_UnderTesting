import {tr} from './language.js'
function monday(ts){
 const d=new Date(ts)
 d.setHours(0,0,0,0)
 d.setDate(d.getDate()-(d.getDay()+6)%7)
 return +d
}
// Evaluate the last seven closed weekdays using deadlines retained in the list.
export function cleanDays(tasks,now){
 const boundary=new Date(now)
 boundary.setHours(0,0,0,0)
 let count=0
 const first=tasks.reduce((n,t)=>Math.min(n,t.created||now),now)
 for(let i=0;i<11&&count<7;i++){
  const end=+boundary
  boundary.setDate(boundary.getDate()-1)
  if(boundary.getDay()===0||boundary.getDay()===6)continue
  if(first>=end||tasks.some(t=>t.deadline&&t.deadline<end&&(!t.created||t.created<end)&&
   (!t.done||!t.completed||t.completed>Math.max(+boundary,t.deadline))))break
  count++
 }
 return count
}
export function adventure(tasks,now=Date.now()){
 const start=monday(now),last=new Date(start)
 last.setDate(last.getDate()-7)
 const weeks=new Map(),projects=new Map()
 let prompt=0,saved=0,chased=0,risky=0,total=0
 const add=(ts,points)=>{
  const week=monday(ts)
  weeks.set(week,(weeks.get(week)||0)+points)
 }
 for(const t of tasks){
  if(t.project?.trim()){
   const key=t.project.trim().toLowerCase()
   const p=projects.get(key)||{open:false,end:0}
   if(!t.done)p.open=true
   else if(t.completed<=now)p.end=Math.max(p.end,t.completed||0)
   projects.set(key,p)
  }
  if(!t.done)continue
  total++
  const blocked=t.blocked||t.resolvedBlock
  if(blocked)saved++
  if(t.waiting||t.history?.some(h=>h.note==='PM 催辦已送出'))chased++
  if(t.slips>=2||blocked&&t.high)risky++
  if(!t.completed||t.completed>now)continue
  if(t.deadline&&t.completed<=t.deadline)prompt++
  add(t.completed,blocked?5:t.high?3:1)
 }
 let closed=0
 for(const p of projects.values())if(!p.open&&p.end){closed++;add(p.end,5)}
 const steps=weeks.get(start)||0
 let best=0
 for(const count of weeks.values())best=Math.max(count,best)
 const pm=[
  [tr('準時交付大師'),tr('期限內完成'),prompt,100],
  [tr('救火隊長'),tr('完成卡關或已解除卡關項目'),saved,20],
  [tr('催辦達人'),tr('結案待回覆或已催辦項目'),chased,50],
  [tr('風險管理專家'),tr('結案重要卡關或延期兩次的項目'),risky,30],
  [tr('專案終結者'),tr('有完成日期且無未結項目的專案'),closed,10],
  [tr('零逾期之王'),tr('最近連續工作日沒有逾期交件'),cleanDays(tasks,now),7],
  [tr('傳奇 PM'),tr('完成待辦'),total,1000]
 ]
 return {start,steps,previous:weeks.get(+last)||0,best,pm,closed}
}
export function trail(a,face){
 const date=new Date(a.start)
 const x=12+Math.min(a.steps/20,1)*76
 return tr`<h3>湖心島探險 · ${date.getMonth()+1}/${date.getDate()} 起</h3>
 <div class="trail"><div class="route"></div><div class="traveler" style="left:${x}%">${face}</div></div>
 <div class="pmStats"><b>本週 ${a.steps} 步</b><b>上週 ${a.previous} 步</b><b>最佳 ${a.best} 步</b></div>
 <p>${a.steps>=20?tr('已抵達湖心島，寶箱中的航海帽已加入裝備！'):tr('再走 ')+(20-a.steps)+tr(' 步抵達湖心島，開啟航海帽寶箱。')}</p>
 <p>週一重啟旅程。普通待辦 1 步、重要 3 步、解除卡關 5 步，每項取最高值。專案全部結案另加 5 步。依本機完成日期計算。零逾期依已結束的週一至週五及現存期限推算。</p>
 <h3>PM 成就</h3><div class="medals">${a.pm.map(([title,rule,n,target])=>`<div class="${n>=target?'unlocked':''}"><b>${n>=target?'✓ ':''}${title}</b><small>${rule}</small><progress max="${target}" value="${Math.min(n,target)}"></progress><small>${n} / ${target}</small></div>`).join('')}</div>`
}
