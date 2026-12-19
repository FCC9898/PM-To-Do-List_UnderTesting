const {DatabaseSync}=require('node:sqlite')
const fs=require('node:fs')
const path=require('node:path')
function openStore(dir){
 const db=new DatabaseSync(path.join(dir,'daylist.sqlite'))
 db.exec(`CREATE TABLE IF NOT EXISTS state(id INTEGER PRIMARY KEY, value TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS backups(day TEXT PRIMARY KEY,value TEXT NOT NULL);`)
 function load(){const row=db.prepare('SELECT value FROM state WHERE id=1').get();return row&&JSON.parse(row.value)}
 function save(data,now=new Date()){
  const day=new Date(+now-now.getTimezoneOffset()*60000).toISOString().slice(0,10)
  const raw=JSON.stringify(data)
  db.exec('BEGIN IMMEDIATE')
  try{
   db.prepare('INSERT OR IGNORE INTO backups SELECT ?,value FROM state WHERE id=1').run(day)
   db.prepare('INSERT OR REPLACE INTO state VALUES(1,?)').run(raw)
   db.prepare('INSERT OR IGNORE INTO backups VALUES(?,?)').run(day,raw)
   db.exec('DELETE FROM backups WHERE day NOT IN (SELECT day FROM backups ORDER BY day DESC LIMIT 14); COMMIT')
  }catch(e){db.exec('ROLLBACK');throw e}
 }
 const old=path.join(dir,'daylist.json')
 if(!load()&&fs.existsSync(old)){
  const data=JSON.parse(fs.readFileSync(old,'utf8'))
  if(!Array.isArray(data.tasks)||!data.lists?.length||!Array.isArray(data.templates))throw Error('舊版資料格式不完整，原檔仍保留。')
  save(data)
 }
 return {load,save,close:()=>db.close(),days:()=>db.prepare('SELECT day FROM backups ORDER BY day DESC').all().map(x=>x.day),
  backup:day=>db.prepare('SELECT value FROM backups WHERE day=?').get(day)?.value}
}
module.exports={openStore}
