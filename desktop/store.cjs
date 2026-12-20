const {DatabaseSync}=require('node:sqlite')
const fs=require('node:fs')
const path=require('node:path')
function openStore(dir){
 const db=new DatabaseSync(path.join(dir,'daylist.sqlite'))
 db.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=TRUNCATE; PRAGMA synchronous=NORMAL;
 CREATE TABLE IF NOT EXISTS state(id INTEGER PRIMARY KEY, value TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS backups(day TEXT PRIMARY KEY,value TEXT NOT NULL);`)
 const stmtLoad=db.prepare('SELECT value FROM state WHERE id=1')
 const stmtBackupOld=db.prepare('INSERT OR IGNORE INTO backups SELECT ?,value FROM state WHERE id=1')
 const stmtSaveState=db.prepare('INSERT OR REPLACE INTO state VALUES(1,?)')
 const stmtBackupNew=db.prepare('INSERT OR IGNORE INTO backups VALUES(?,?)')
 const stmtPrune=db.prepare('DELETE FROM backups WHERE day NOT IN (SELECT day FROM backups ORDER BY day DESC LIMIT 14)')
 const stmtDays=db.prepare('SELECT day FROM backups ORDER BY day DESC')
 const stmtBackup=db.prepare('SELECT value FROM backups WHERE day=?')
 function load(){const row=stmtLoad.get();return row&&JSON.parse(row.value)}
 function save(data,now=new Date()){
  const day=new Date(+now-now.getTimezoneOffset()*60000).toISOString().slice(0,10)
  const raw=JSON.stringify(data)
  db.exec('BEGIN IMMEDIATE')
  try{
   stmtBackupOld.run(day)
   stmtSaveState.run(raw)
   stmtBackupNew.run(day,raw)
   stmtPrune.run()
   db.exec('COMMIT')
  }catch(e){db.exec('ROLLBACK');throw e}
 }
 const old=path.join(dir,'daylist.json')
 if(!load()&&fs.existsSync(old)){
  const data=JSON.parse(fs.readFileSync(old,'utf8'))
  if(!Array.isArray(data.tasks)||!data.lists?.length||!Array.isArray(data.templates))throw Error('舊版資料格式不完整，原檔仍保留。')
  save(data)
 }
 function checkWrite(){
  db.exec('BEGIN IMMEDIATE')
  try{db.exec('UPDATE state SET value=value WHERE id=1')}
  finally{db.exec('ROLLBACK')}
 }
 return {load,save,checkWrite,close:()=>db.close(),days:()=>stmtDays.all().map(x=>x.day),
  backup:day=>stmtBackup.get(day)?.value}
}
module.exports={openStore}
