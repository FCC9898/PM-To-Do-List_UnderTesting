import {tr} from './language.js'
const catalog=[
 ['plant','窗台盆栽',10],['coffee','熱咖啡',20],['screen','工作螢幕',30],
 ['fish','水族箱',40],['forest','山林木屋',60],['space','星空基地',100]
]
export function wallet(room={},done){
 const owned=new Set(room.owned)
 const spent=catalog.reduce((n,[id,,cost])=>n+(owned.has(id)?cost:0),0)
 return {owned,coins:Math.max(0,done*10-spent)}
}
export function furnish(room={},done,id){
 const {owned,coins}=wallet(room,done)
 const item=catalog.find(x=>x[0]===id)
 if(!item)return room
 const display=new Set(room.display)
 if(!owned.has(id)){
  if(coins<item[2])return room
  owned.add(id)
 }
 if(display.has(id))display.delete(id)
 else{
  if(id==='forest'||id==='space'){display.delete('forest');display.delete('space')}
  display.add(id)
 }
 return {owned:[...owned],display:[...display]}
}
export function roomView(room={},done,face){
 const {owned,coins}=wallet(room,done)
 const has=id=>owned.has(id)&&room.display?.includes(id)
 const space=has('space'),forest=has('forest')
 const view=space?`<g fill="#fff3c4"><circle cx="49" cy="31" r="2"/><circle cx="125" cy="22" r="1.8"/><circle cx="296" cy="57" r="2"/><circle cx="169" cy="34" r="2"/></g>
 <circle cx="95" cy="50" r="23" fill="#dbabfe"/><ellipse cx="95" cy="50" rx="40" ry="6" transform="rotate(-23 95 50)" stroke="#ffe2ae" fill="none" stroke-width="4"/> `:
 `<circle cx="246" cy="41" r="19" fill="#ffcf77"/><path d="M20 74L82 34L120 62L202 42L255 80L315 56V110H20Z" fill="#7ab5a6"/><path d="M20 91Q111 75 300 92V116H20Z" fill="#56a9ac"/>`+
 (forest?Array.from({length:11},(_,i)=>`<path transform="translate(${35+25*i} ${40+i%3*9})" d="M0 0L-19 58H19Z" fill="${i%2?'#27574a':'#448366'}"/>`).join(''):'<path d="M225 94h34l-6 6h-23zM242 70v21h-13Z" fill="white"/>')
 return tr`<div class="officeScene"><svg viewBox="0 0 340 178" aria-hidden="true">
 <rect width="340" height="178" rx="14" fill="${space?'#41446b':'#f3dfc7'}"/>
 <rect x="22" y="12" width="296" height="104" rx="9" fill="${space?'#222a54':'#bce2e1'}"/>${view}
 <path d="M20 12H320V114H20ZM113 12V114M227 12V114" stroke="${space?'#8484aa':'#fff4e5'}" stroke-width="7" fill="none"/>
 <path d="M0 140H340V165Q340 178 327 178H13Q0 178 0 165Z" fill="#b2714b"/><rect y="133" width="340" height="16" rx="6" fill="#e1a773"/>
 ${has('plant')?'<path fill="#358061" d="M38 112Q-2 77 36 88Q42 49 47 91Q85 72 38 112"/><path fill="#c76644" d="M23 106H55L50 133H28Z"/>':''}
 ${has('screen')?'<path stroke="#314458" stroke-width="6" d="M91 114V133M73 131H108"/><rect x="52" y="66" width="78" height="52" rx="5" fill="#314458"/><path d="M63 80H105M63 90H119M63 100H85" stroke="#95dfbc" stroke-width="4"/>':''}
 ${has('fish')?'<rect x="252" y="80" width="74" height="53" rx="7" stroke="#447787" stroke-width="4" fill="#7cd3dd"/><path d="M268 106Q285 87 303 107Q286 126 268 106L259 113V99Z" fill="#ff9649"/><circle cx="293" cy="105" r="2"/><circle cx="306" cy="97" r="3" fill="white"/>':''}
 ${has('coffee')?'<path d="M238 116q18-4 9 10h-9M225 107q-8-7 0-13" fill="none" stroke="#fff7ec" stroke-width="4"/><rect x="210" y="111" width="31" height="24" rx="6" fill="#fff7ec"/><ellipse cx="225" cy="113" rx="13" ry="3" fill="#73442f"/>':''}
 </svg>${face}</div>
 <h3>金幣 ${coins}　收藏 ${owned.size} / ${catalog.length}</h3>
 <div class="shop">${catalog.map(([id,title,cost])=>`<button type="button" data-buy="${id}" ${!owned.has(id)&&coins<cost?'disabled':''}><b>${tr(title)}</b><small>${has(id)?tr('收起'):owned.has(id)?tr('擺放'):cost+tr(' 金幣')}</small></button>`).join('')}</div>
 <p>每筆完成紀錄提供 10 金幣。點商品即可購買並擺放。移除完成紀錄會重新計算餘額，已購物品保留。收起場景可回到湖景。</p>`
}
