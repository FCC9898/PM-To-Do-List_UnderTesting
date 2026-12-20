// Compare background scheduling on identical reminders without starting Electron.
import {execFileSync} from 'node:child_process'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
const require=createRequire(import.meta.url)
const dir=mkdtempSync(join(tmpdir(),'daylist-wake-'))
const now=Date.now()
const tasks=Array.from({length:3000},(_,i)=>({
 id:'task-'+i,done:i%2===0,times:[1,2,3].map(j=>now+(i+j)*60000)
}))
const data={enabled:true,tasks}
try{
 for(const version of ['v1.16.0','v1.21.0','current']){
  const file=join(dir,version+'.cjs')
  if(version!=='current')writeFileSync(file,execFileSync('git',['show',version+':desktop/alarms.cjs']))
  const {nextWake}=require(version==='current'?'../desktop/alarms.cjs':file)
  assert.equal(nextWake(data,now),120000)
  const samples=[]
  for(let i=0;i<110;i++){
   const start=performance.now()
   for(let j=0;j<20;j++)nextWake(data,now)
   if(i>=10)samples.push((performance.now()-start)/20)
  }
  console.log(version,'nextWake ms',samples.sort((a,b)=>a-b)[50].toFixed(4))
 }
}finally{rmSync(dir,{recursive:true,force:true})}
