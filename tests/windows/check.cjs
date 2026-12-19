const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {DatabaseSync}=require('node:sqlite')
const {openStore}=require('./Daylist/resources/app/store.cjs')
const dir=path.join(process.env.APPDATA,'Daylist')
const report=path.join(__dirname,'Report.txt')
const expected=path.join(__dirname,'expected.json')
const log=s=>{console.log(s);fs.appendFileSync(report,new Date().toISOString()+' '+s+'\r\n')}
const read=root=>{
 const db=new DatabaseSync(path.join(root,'daylist.sqlite'),{readOnly:true})
 try{return JSON.parse(db.prepare('SELECT value FROM state WHERE id=1').get().value)}
 finally{db.close()}
}
function check(state,times){
 const t=state.tasks.find(i=>i.id==='probe')
 assert.ok(t && t.name==='Daylist Test 170' && t.list==='qa' && !t.done)
 assert.deepEqual(t.times,times)
 assert.ok(state.lists.some(l=>l.id==='qa'&&l.name==='QA'))
 assert.ok(state.templates.includes('QA template'))
 assert.ok(state.tasks.some(i=>i.id==='done'&&i.done&&i.name==='Completed QA'))
 assert.ok(state.enabled && state.company && state.autoStart===false)
}
async function run(){
 if(process.argv[2]==='seed'){
  if(fs.existsSync(dir)||fs.existsSync(expected)||fs.existsSync(report)||fs.existsSync(path.join(process.env.LOCALAPPDATA,'Programs','Daylist')))throw Error('Existing profile or test detected. Use a clean Windows test account.')
  const now=Date.now(),times=[180,240,300].map(s=>now+s*1000)
  const data={tasks:[{name:'Daylist Test 170',id:'probe',list:'qa',times,done:false,created:now},{name:'Completed QA',id:'done',list:'qa',times:[],done:true,created:now}],lists:[{id:'qa',name:'QA',color:'#248073'}],templates:['QA template'],enabled:true,sound:true,company:true,autoStart:false,sent:{}}
  fs.mkdirSync(dir)
  const old=openStore(dir)
  old.save(data);old.close()
  check(read(dir),times)
  fs.writeFileSync(expected,JSON.stringify(times))
  log('V1.6 seed PASS. Local reminder times: '+times.map(t=>new Date(t).toLocaleTimeString()).join(', '))
  return
 }
 const times=JSON.parse(fs.readFileSync(expected))
 const root=path.join(dir,'upgrade-backups')
 const {version}=require('./Daylist/resources/app/package.json')
 const folders=fs.readdirSync(root).filter(n=>n.startsWith('before-'+version+'-'))
 assert.equal(folders.length,1)
 const previous=read(path.join(root,folders[0]))
 check(previous,times)
 const current=read(dir)
 check(current,times)
 assert.deepEqual(current.tasks,previous.tasks)
 assert.deepEqual(current.lists,previous.lists)
 assert.deepEqual(current.templates,previous.templates)
 log('PASS snapshot and live tasks, lists, template, settings and all three timestamps')
 if(Date.now()>=times[0])throw Error('Setup finished too late for live timing test')
 for(let i=0;i<3;i++){
  const due=times[i],key='probe-'+i+'-'+due
  log('Waiting for stage '+(i+1)+' at '+new Date(due).toLocaleTimeString())
  while(true){
   const state=read(dir)
   check(state,times)
   const delta=Date.now()-due
   if(delta>15000)throw Error('Stage '+(i+1)+' not observed within 15s')
   if(state.sent[key]){
    assert.ok(delta>=0)
    log('PASS stage '+(i+1)+' recorded in SQLite, observed +'+delta+' ms. Banner needs visual confirmation.')
    break
   }
   await new Promise(r=>setTimeout(r,500))
  }
 }
 log('PASS database and schedule only. Record visible banners separately.')
}
run().catch(e=>{
 const msg='STOP: '+(e.code==='ERR_ASSERTION'?'Data or timing mismatch at '+e.stack.split('\n').find(s=>s.includes('check.cjs:')):e.message)
 if(fs.existsSync(expected)&&process.argv[2]!=='seed')log(msg)
 else console.error(msg)
 process.exitCode=1
})
