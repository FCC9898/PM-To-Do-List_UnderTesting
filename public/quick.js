import {preference,showTheme,watchTheme} from './theme.js'
showTheme(preference())
watchTheme(showTheme)
import {tr,bindLanguage} from './language.js'
import {quickParse} from './workflow.js'
bindLanguage()
const api=window.daylistDesktop
const input=document.querySelector('#quickbarInput')
const error=document.querySelector('#quickError')
const button=document.querySelector('[type=submit]')
const key='daylist-quick-draft'
const remember=()=>{try{localStorage.setItem(key,input.value)}catch{}}
try{input.value=localStorage.getItem(key)||''}catch{}
input.oninput=remember
const expand=()=>{remember();api.openMain(input.value.trim())}
document.querySelector('#quickbarExpand').onclick=expand
document.querySelector('#quickbar').onsubmit=e=>{
 e.preventDefault()
 const text=input.value.trim()
 if(!text)return api.closeQuick()
 const parsed=quickParse(text)
 if(parsed.times.length||parsed.owner||parsed.cycle)return expand()
 try{
  const problem=api.appendTask(text)
  if(problem)throw Error(problem)
 }catch(err){
  remember()
  error.textContent=err.message
  button.textContent=tr('重試')
  input.focus()
  return
 }
 input.value=''
 remember()
 api.closeQuick()
}
input.onkeydown=e=>{if(e.key==='Escape')api.closeQuick()}
window.onfocus=()=>input.focus()
input.focus()
