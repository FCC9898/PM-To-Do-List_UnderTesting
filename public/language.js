import messages from './english.js'

const key='daylist-language'
export let english=false
try{english=globalThis.localStorage?.getItem(key)==='en'}catch{}
export const locale=()=>english?'en-US':'zh-TW'

// Translate only literal parts of templates. Interpolations can contain arbitrary
// task names, user HTML (already escaped by the caller), IDs or form values.
function literal(text){
 if(!english||!text)return text
 if(Object.hasOwn(messages,text))return messages[text]
 return text.replace(/[一-鿿]+/gu,word=>messages[word]??word)
  .replaceAll('，',', ').replaceAll('、',', ').replaceAll('。','. ')
  .replaceAll('：',': ').replaceAll('（',' (').replaceAll('）',')')
  .replaceAll('「','“').replaceAll('」','”').replaceAll('？','?').replaceAll('！','!')
}
const cache=new WeakMap()
export function tr(parts,...args){
 if(parts==null)return ''
 if(typeof parts==='string')return literal(parts)
 let chunks=parts
 if(english){
  if(!cache.has(parts))cache.set(parts,parts.map(literal))
  chunks=cache.get(parts)
 }
 let output=chunks[0]
 for(let i=0;i<args.length;i++)output+=args[i]+chunks[i+1]
 return output
}

// Bind the static shell before any user data is rendered. Reuse its text nodes
// on a switch, leaving form values, filters, focus and reminder drafts intact.
export function bindLanguage(render){
 const select=document.querySelector('#language')
 const labels=[]
 const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
 while(walker.nextNode()){
  const node=walker.currentNode
  if(!node.parentElement.closest('#language')&&/[一-鿿]/u.test(node.data)){
   const original=node.data
   labels.push(()=>{node.data=literal(original)})
  }
 }
 for(const el of document.querySelectorAll('[aria-label],[placeholder]')){
  if(el===select)continue
  for(const attr of ['aria-label','placeholder']){
   const original=el.getAttribute(attr)
   if(original)labels.push(()=>el.setAttribute(attr,literal(original)))
  }
 }
 function apply(){
  document.documentElement.lang=english?'en':'zh-Hant'
  document.title=english?'Daylist':'日序 Daylist'
  if(select)select.value=english?'en':'zh-Hant'
  for(const update of labels)update()
 }
 apply()
 if(select)select.onchange=()=>{
  try{localStorage.setItem(key,select.value)}
  catch{apply();alert('無法儲存語言設定 / Cannot save language preference');return}
  english=select.value==='en'
  apply()
  render()
 }
 else window.addEventListener('storage',e=>{
  if(e.key===key){english=e.newValue==='en';apply()}
 })
}
