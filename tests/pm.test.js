import test from 'node:test'
import assert from 'node:assert/strict'
import {followLevel} from '../public/pm.js'
import {collect,nextWake,update} from '../desktop/alarms.cjs'
test('configurable follow-up thresholds',()=>{
 assert.equal(followLevel(3),'再次催辦')
 assert.equal(followLevel(7),'建議通知主管')
 assert.equal(followLevel(3,[4,5,6,7]),'等待中')
})
test('wrap-up notification runs once even when settings saved',()=>{
 const now=+new Date(2026,4,4,17,29)
 const data={enabled:true,wrapup:{enabled:true,time:'17:30'},tasks:[]}
 assert.equal(nextWake(data,now),60000)
 const {sent,alerts}=collect(data,now+60000)
 assert.equal(alerts[0].id,'wrapup')
 assert.equal(collect(update({...data,sent},data,now+70000),now+70000).alerts.length,0)
})
