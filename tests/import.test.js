import test from 'node:test'
import assert from 'node:assert/strict'
import {parseText,parseFile,workbook} from '../office/formats.js'
import {normalizeRow,makeTasks,classify,parseDeadline,localText} from '../public/importer.js'
import {sampleMsg,meeting,mail,table} from './sample.js'
test('Copilot markdown, 中文 TSV and quoted CSV preserve unknown fields',()=>{
 const rows=parseText(table)
 assert.equal(rows.length,3)
 assert.equal(rows[0].priority,'High')
 assert.equal(rows[1].owner,'')
 assert.deepEqual(classify(rows,[]).map(x=>x.skip),[false,false,true])
 assert.equal(parseText('專案\t行動項目\t負責人\t期限\nA\t確認\tSam\t2099/2/5')[0].deadline,'2099-02-05')
 assert.equal(parseText('Project,Action Item,Owner\nA,"Test, log",B')[0].name,'Test, log')
 assert.throws(()=>parseText('hello'))
 assert(Number.isNaN(parseDeadline('2099-02-31')))
 assert(Number.isNaN(parseDeadline('2/3')))
})
test('Confirming a duplicate preserves tracking records and local subtasks',()=>{
 const old={id:'existing',name:'Check BMC',project:'A',times:[100],steps:[{name:'B'}],history:[{note:'Follow'}],owner:'Tom',list:'work'}
 const row={...normalizeRow({name:'check  BMC',project:'a',deadline:'2099-02-05',status:'Waiting'}),selected:true}
 assert.equal(classify([row],[old])[0].skip,true)
 assert.throws(()=>makeTasks([row],[old],{}))
 const result=makeTasks([{...row,update:old.id}],[old],{offsets:[60,15,0],hour:'16:00'})
 assert.equal(result.updated,1)
 const updated=result.tasks[0]
 assert.equal(updated.owner,'Tom')
 assert.equal(updated.waiting,true)
 assert.deepEqual(updated.steps,old.steps)
 assert.deepEqual(updated.history,old.history)
 assert.deepEqual(old.times,[100])
 assert.deepEqual(updated.times.map(localText),['2099-02-05T15:00','2099-02-05T15:45','2099-02-05T16:00'])
 assert.throws(()=>makeTasks([row,row],[],{}))
 assert.throws(()=>makeTasks([{...row,update:old.id}],[{...old,done:true}],{}))
})
test('EML and MSG extract headers only, ICS handles Taipei time and cancelled events',async()=>{
 const [e]=await parseFile(new File([mail],'work.eml'))
 assert.equal(e.name,'Plan A')
 assert(!JSON.stringify(e).includes('PRIVATE'))
 const [msg]=await parseFile(new File([sampleMsg()],'test.msg'))
 assert.equal(msg.name,'追蹤問題')
 const items=await parseFile(new File([meeting],'a.ics'))
 assert.equal(items.length,1)
 assert.equal(parseDeadline(items[0].deadline),Date.parse('2099-01-01T02:30Z'))
})
test('Excel round trip retains literal formula-like titles and Unicode',async()=>{
 const t={project:'A',name:'=1+1',owner:'余',deadline:parseDeadline('2099-05-05 15:20'),nextStep:'查證'}
 const x=await workbook([t])
 const [r]=await parseFile(new File([x],'work.xlsx'))
 assert.equal(r.name,t.name)
 assert.equal(r.nextStep,t.nextStep)
 assert.equal(r.owner,t.owner)
 assert.equal(parseDeadline(r.deadline),t.deadline)
})
test('Import deadline slip increments slips and exports PM columns without breaking round-trip',async()=>{
 const old={id:'p1',name:'Spec',project:'BMC',deadline:parseDeadline('2099-05-01 12:00'),times:[],steps:[],history:[],list:'w',slips:0}
 const row={...normalizeRow({name:'Spec',project:'BMC',deadline:'2099-05-10 12:00'}),selected:true,update:'p1'}
 const res=makeTasks([row],[old],{list:'w',offsets:[0],at:parseDeadline('2026-01-01 00:00')})
 assert.equal(res.tasks[0].slips,1)
 assert.equal(res.tasks[0].history.length,1)
 assert.equal(old.history.length,0)
 const blob=await workbook([{...res.tasks[0],blocked:true,blockerNote:'等供應商'}])
 const [parsed]=await parseFile(new File([blob],'tracker.xlsx'))
 assert.equal(parsed.name,'Spec')
 assert.equal(parsed.project,'BMC')
})
