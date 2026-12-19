import test from 'node:test'
import assert from 'node:assert/strict'
import {nextWake} from '../desktop/alarms.cjs'
import {openStore} from '../desktop/store.cjs'
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
test('1.4 JSON migrates once, retains original, snapshots roll over and survive restart',()=>{
 const dir=mkdtempSync(tmpdir()+'/daylist-')
 try{
 const old={lists:[{id:'a'}],templates:[],tasks:[{id:'t',times:[42]}]}
 writeFileSync(dir+'/daylist.json',JSON.stringify(old))
 let db=openStore(dir)
 assert.deepEqual(db.load(),old)
 for(let i=1;i<=18;i++)db.save({...old,i},new Date(2099,2,i))
 db.close()
 db=openStore(dir)
 assert.equal(db.load().i,18)
 assert.equal(db.days().length,14)
 assert.equal(JSON.parse(db.backup(db.days()[0])).i,17)
 assert.deepEqual(JSON.parse(readFileSync(dir+'/daylist.json')),old)
 db.close()
 }finally{rmSync(dir,{recursive:true})}
})
test('No polling when idle. Choose nearest stage, snooze, follow-up or repeating reminder.',()=>{
 const t={times:[200,500],follow:150,later:125}
 const state={enabled:true,tasks:[t]}
 assert.equal(nextWake(state,100),25)
 assert.equal(nextWake(state,130),20)
 assert.equal(nextWake(state,150),50)
 assert.equal(nextWake(state,500),null)
 t.nag=true
 assert.equal(nextWake(state,550),599950)
 t.done=true
 assert.equal(nextWake(state,550),null)
})
