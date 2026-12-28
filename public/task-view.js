import {tr} from './language.js'
// Keep a bounded page of variable-height task cards. Reuse unchanged rows.
export function taskView(container,size=100){
 let page=0,previous='',rows=new Map()
 const pager=document.createElement('div')
 pager.className='row taskPager'
 pager.innerHTML='<button type="button">上一頁</button><span></span><button type="button">下一頁</button>'
 container.after(pager)
 return (tasks,key,card,empty)=>{
  if(key!==previous)page=0
  previous=key
  const last=Math.max(0,Math.ceil(tasks.length/size)-1)
  page=Math.min(page,last)
  pager.hidden=last===0
  const draw=()=>{
   pager.firstElementChild.textContent=tr('上一頁')
   pager.lastElementChild.textContent=tr('下一頁')
   pager.firstElementChild.disabled=page===0
   pager.lastElementChild.disabled=page===last
   pager.children[1].textContent=(page+1)+' / '+(last+1)
   const next=new Map()
   if(!tasks.length)container.innerHTML=empty
   else{
    let cursor=container.firstChild
    for(const task of tasks.slice(page*size,(page+1)*size)){
     const html=card(task)
     let entry=rows.get(task.id)
     if(entry?.html!==html){
      const template=document.createElement('template')
      template.innerHTML=html
      entry={html,node:template.content.firstElementChild}
     }
     next.set(task.id,entry)
     if(entry.node!==cursor)container.insertBefore(entry.node,cursor)
     else cursor=cursor.nextSibling
    }
    while(cursor){const n=cursor.nextSibling;cursor.remove();cursor=n}
   }
   rows=next
  }
  const move=delta=>()=>{page+=delta;draw();container.scrollIntoView({block:'start'})}
  pager.firstElementChild.onclick=move(-1)
  pager.lastElementChild.onclick=move(1)
  draw()
 }
}
