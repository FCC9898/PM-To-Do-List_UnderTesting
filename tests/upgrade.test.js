import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {openStore} from '../desktop/store.cjs'
import {snapshot} from '../desktop/upgrade.cjs'
const data={lists:[{id:'a',name:'工作'}],templates:['開會'],tasks:[{id:'x',times:[1,2,3],later:4,steps:[{done:true}]}],autoStart:false,sent:{'x-1-1':true},company:true}
function folder(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"日序 test'"))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 return dir
}
test('upgrade preserves live SQLite, reminders and daily history across retries',t=>{
 const dir=folder(t)
 const store=openStore(dir)
 store.save(data);store.close()
 const db=path.join(dir,'daylist.sqlite')
 const before=fs.readFileSync(db)
 for(let i=0;i<2;i++){
  const copy=openStore(snapshot(dir))
  assert.deepEqual(copy.load(),data)
  assert.deepEqual(JSON.parse(copy.backup(copy.days()[0])),data)
  copy.close()
  assert.deepEqual(fs.readFileSync(db),before)
 }
})
test('new install and legacy JSON import',t=>{
 const dir=folder(t)
 assert.equal(snapshot(dir),undefined)
 fs.writeFileSync(path.join(dir,'daylist.json'),JSON.stringify(data))
 assert.ok(snapshot(dir))
 const store=openStore(dir)
 assert.deepEqual(store.load(),data)
 store.close()
})
test('broken database cannot be replaced by older JSON',t=>{
 const dir=folder(t)
 const file=path.join(dir,'daylist.sqlite')
 fs.writeFileSync(file,'broken')
 fs.writeFileSync(path.join(dir,'daylist.json'),JSON.stringify(data))
 assert.throws(()=>snapshot(dir))
 assert.equal(fs.readFileSync(file,'utf8'),'broken')
})
test('failed backup blocks update',t=>{
 const dir=folder(t)
 fs.writeFileSync(path.join(dir,'upgrade-backups'),'blocked')
 fs.writeFileSync(path.join(dir,'daylist.json'),JSON.stringify(data))
 assert.throws(()=>snapshot(dir))
})
test('snapshot uses package version prefix and prunes backups beyond 5',t=>{
 const dir=folder(t)
 const {version}=JSON.parse(fs.readFileSync('desktop/package.json','utf8'))
 const store=openStore(dir)
 store.save(data);store.close()
 const root=path.join(dir,'upgrade-backups')
 fs.mkdirSync(root,{recursive:true})
 for(let i=0;i<7;i++){
  const old=path.join(root,'before-1.0.'+i+'-old')
  fs.mkdirSync(old)
  const ts=new Date(Date.now()-(10-i)*60000)
  fs.utimesSync(old,ts,ts)
 }
 const created=snapshot(dir)
 assert.ok(path.basename(created).startsWith('before-'+version+'-'))
 const remaining=fs.readdirSync(root).filter(n=>n.startsWith('before-'))
 assert.equal(remaining.length,5)
 assert.ok(remaining.includes(path.basename(created)))
})
