import {DatabaseSync} from 'node:sqlite'
import {createHash} from 'node:crypto'
import webpush from 'web-push'

export function queue(path,send=webpush.sendNotification){
 const db=new DatabaseSync(path)
 db.exec(`CREATE TABLE IF NOT EXISTS config(keys TEXT);
 CREATE TABLE IF NOT EXISTS devices(id TEXT PRIMARY KEY, sub TEXT);
 CREATE TABLE IF NOT EXISTS jobs(id TEXT,tag TEXT,due INTEGER,next INTEGER,body TEXT,PRIMARY KEY(id,tag));
 CREATE INDEX IF NOT EXISTS pending ON jobs(next)`)
 if(!db.prepare('PRAGMA table_info(jobs)').all().some(c=>c.name==='nag'))db.exec('ALTER TABLE jobs ADD COLUMN nag INTEGER DEFAULT 0')
 let keys=db.prepare('SELECT keys FROM config').get()?.keys
 if(!keys){
  keys=JSON.stringify(webpush.generateVAPIDKeys())
  db.prepare('INSERT INTO config VALUES(?)').run(keys)
 }
 const {publicKey,privateKey}=JSON.parse(keys)
 webpush.setVapidDetails(process.env.VAPID_SUBJECT||'mailto:admin@example.com',publicKey,privateKey)
 function update({sub,jobs},now=Date.now()){
  const u=new URL(sub.endpoint)
  if(u.protocol!=='https:'||u.port||u.username||u.password||
   !/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([\w-]+\.)*notify\.windows\.com|([\w-]+\.)*push\.apple\.com)$/.test(u.hostname)
    ||sub.endpoint.length>4096||!/^[-\w]{87}=?$/.test(sub.keys.p256dh)||!/^[-\w]{22}(==)?$/.test(sub.keys.auth)
    ||!Array.isArray(jobs)||jobs.length>1500)throw Error('Invalid request')
  const id=createHash('sha256').update(sub.endpoint).digest('hex')
  db.exec('BEGIN')
  try{
   db.prepare('DELETE FROM jobs WHERE id=?').run(id)
   db.prepare('DELETE FROM devices WHERE id=?').run(id)
   const add=db.prepare('INSERT INTO jobs VALUES(?,?,?,?,?,?)')
   let added=0
   for(const {tag,due,body,repeat} of jobs){
    if(!/^[\w-]{1,80}$/.test(tag)||!Number.isSafeInteger(due)||typeof body!=='string'||body.length>200)throw Error('Invalid job')
    if(due>now){add.run(id,tag,due,due,body,repeat===true?1:0);added++}
   }
   if(added)db.prepare('INSERT INTO devices VALUES(?,?)').run(id,JSON.stringify(sub))
   db.exec('COMMIT')
  }catch(e){db.exec('ROLLBACK');throw e}
 }
 async function tick(now=Date.now()){
  db.prepare('DELETE FROM jobs WHERE nag=0 AND due < ?').run(now-3600000)
  const rows=db.prepare('SELECT * FROM jobs JOIN devices USING(id) WHERE next<=? ORDER BY next LIMIT 50').all(now)
  await Promise.all(rows.map(async ({id,tag,due,body,sub,nag})=>{
   try{
    await send(JSON.parse(sub),JSON.stringify({tag,body}),{TTL:3600,timeout:10000,urgency:'high'})
    if(nag){
     const next=due+(Math.floor((now-due)/600000)+1)*600000
     db.prepare('UPDATE jobs SET due=?,next=? WHERE id=? AND tag=? AND due=? AND nag=1').run(next,next,id,tag,due)
     return
    }
   }catch(e){
    if([404,410].includes(e.statusCode)){
     db.prepare('DELETE FROM jobs WHERE id=?').run(id)
    }else if(!e.statusCode||e.statusCode>=500||e.statusCode===429){
     db.prepare('UPDATE jobs SET next=? WHERE id=? AND tag=? AND due=?').run(now+60000,id,tag,due)
     return
    }else console.warn('Push failed',e.statusCode)
   }
   db.prepare('DELETE FROM jobs WHERE id=? AND tag=? AND due=?').run(id,tag,due)
  }))
  db.exec('DELETE FROM devices WHERE NOT EXISTS (SELECT 1 FROM jobs WHERE jobs.id=devices.id)')
 }
 function nextWake(now=Date.now()){
  const next=db.prepare('SELECT MIN(next) AS next FROM jobs').get()?.next
  if(next==null)return null
  return Math.min(2147483000,Math.max(100,next-now))
 }
 return {publicKey,update,tick,nextWake,close:()=>db.close()}
}
