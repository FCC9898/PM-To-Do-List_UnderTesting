const {DatabaseSync}=require('node:sqlite')
const fs=require('node:fs')
const path=require('node:path')

function validate(data){
 if(!Array.isArray(data?.tasks)||!Array.isArray(data.lists)||!data.lists.length||
    !Array.isArray(data.templates)||data.tasks.some(t=>!t?.id||!Array.isArray(t.times)))
  throw Error('原有清單或提醒資料格式異常')
}
function read(db){
 if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('資料庫完整性檢查失敗')
 const raw=db.prepare('SELECT value FROM state WHERE id=1').get()?.value
 if(raw!==undefined)validate(JSON.parse(raw))
 else if(db.prepare('SELECT count(*) AS n FROM backups').get().n)throw Error('缺少目前清單')
 return raw
}
function prune(root,keep=5){
 try{
  const dirs=fs.readdirSync(root,{withFileTypes:true})
   .filter(d=>d.isDirectory()&&d.name.startsWith('before-'))
   .map(d=>{const p=path.join(root,d.name);return {p,t:fs.statSync(p).mtimeMs}})
   .sort((a,b)=>b.t-a.t)
  for(const {p} of dirs.slice(keep)){
   try{fs.rmSync(p,{recursive:true,force:true})}catch{}
  }
 }catch{}
}
// V1.7 retains the V1.6 schema. Never replace the live database during setup.
function taskDigest(tasks){
 return require('node:crypto').createHash('sha256').update(JSON.stringify(tasks)).digest('hex')
}
function snapshot(dir,record=()=>{}){
 const entries=fs.readdirSync(dir)
 const sql=path.join(dir,'daylist.sqlite')
 const json=path.join(dir,'daylist.json')
 const hasDB=entries.includes('daylist.sqlite')
 const hasJSON=entries.includes('daylist.json')
 if(!hasDB&&!hasJSON){record(taskDigest([]));return}
 const root=path.join(dir,'upgrade-backups')
 fs.mkdirSync(root,{recursive:true})
 const {version}=require('./package.json')
 const dest=fs.mkdtempSync(path.join(root,'before-'+version+'-'))
 if(hasDB){
  if(!fs.statSync(sql).size)throw Error('資料庫為空檔')
  const db=new DatabaseSync(sql,{readOnly:true})
  try{
   const raw=read(db)
   const file=path.join(dest,'daylist.sqlite')
   db.prepare('VACUUM INTO ?').run(file)
   const copy=new DatabaseSync(file,{readOnly:true})
   try{
    if(read(copy)!==raw)throw Error('快照驗證失敗')
   }finally{copy.close()}
   if(raw!==undefined){record(taskDigest(JSON.parse(raw).tasks));prune(root);return dest}
  }finally{db.close()}
 }
 if(hasJSON){
  const file=path.join(dest,'daylist.json')
  fs.copyFileSync(json,file)
  const legacy=JSON.parse(fs.readFileSync(file,'utf8'))
  validate(legacy)
  record(taskDigest(legacy.tasks))
 }else record(taskDigest([]))
 prune(root)
 return dest
}
module.exports={snapshot,taskDigest}
