import fs from 'node:fs'
import {workbook,parseFile} from './formats.js'
const sample=await workbook([
 {project:'Demo Server',name:'確認韌體版本',owner:'Kevin',high:true,waiting:true,nextStep:'確認回歸測試日期'},
 {project:'Demo Server',name:'彙整驗證結果',priority:'Medium',nextStep:'比對測試配置'},
 {project:'Review',name:'寄送會議議程',done:true,owner:'Alex',priority:'Low'}
])
const data=await sample.arrayBuffer()
const rows=await parseFile(new File([data],'sample.xlsx'))
if(rows.length!==3||rows[0].name!=='確認韌體版本')throw Error('Excel example check failed')
fs.writeFileSync('Daylist-Example.xlsx',Buffer.from(data))
