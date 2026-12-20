import Papa from 'papaparse'
import PostalMime from 'postal-mime'
import Msg from '@kenjiuno/msgreader'
import ICAL from 'ical.js'
import {readSheet} from 'read-excel-file/universal-single-thread'
import writeExcel from 'write-excel-file/universal-single-thread'
import {unzipSync} from 'fflate'
import {fromTable,localText,normalizeRow,headings} from '../public/importer.js'

export function parseText(text,source){
 if(text.length>1000000)throw Error('請分批貼上，每批最多一百萬字。')
 const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/)
 const pipes=lines.filter(s=>s.includes('|')&&!s.includes('\t'))
 if(pipes.length>=2&&!lines.some(x=>x.includes('\t'))){
  return fromTable(pipes.map(s=>s.trim().replace(/^\||\|$/g,'').split(/(?<!\\)\|/).map(c=>c.trim().replace(/\*\*/g,'').replace(/\\\|/g,'|'))),source)
 }
 const delimiter=lines.some(x=>x.includes('\t'))?'\t':lines.some(x=>x.includes(';')&&!x.includes(','))?';':','
 const {data,errors}=Papa.parse(text,{delimiter,skipEmptyLines:'greedy'})
 if(errors.length)throw Error('表格引號不完整，請檢查格式。')
 return fromTable(data,source)
}
function calendar(text){
 const cal=new ICAL.Component(ICAL.parse(text))
 const zones=new Map(cal.getAllSubcomponents('vtimezone').map(z=>[z.getFirstPropertyValue('tzid'),new ICAL.Timezone(z)]))
 const rows=[]
 for(const event of cal.getAllSubcomponents('vevent')){
  const val=k=>event.getFirstPropertyValue(k)
  if(val('status')==='CANCELLED'||cal.getFirstPropertyValue('method')==='CANCEL')continue
  const date=val('dtstart')
  if(!date)continue
  const tz=event.getFirstProperty('dtstart').getParameter('tzid')
  let deadline=date.toString().slice(0,16),note=''
  if(date.isDate){deadline+='T09:00';note='全天活動，預設 09:00'}
  else if(tz&&zones.has(tz)){date.zone=zones.get(tz);deadline=localText(date.toJSDate().getTime())}
  else if(tz){
   const zone=({
    'Taipei Standard Time':'Asia/Taipei',
    'China Standard Time':'Asia/Shanghai',
    'Singapore Standard Time':'Asia/Singapore',
    'Tokyo Standard Time':'Asia/Tokyo',
    'Korea Standard Time':'Asia/Seoul',
    'India Standard Time':'Asia/Kolkata',
    'AUS Eastern Standard Time':'Australia/Sydney',
    'Pacific Standard Time':'America/Los_Angeles',
    'Mountain Standard Time':'America/Denver',
    'Central Standard Time':'America/Chicago',
    'Eastern Standard Time':'America/New_York',
    'GMT Standard Time':'Europe/London',
    'W. Europe Standard Time':'Europe/Berlin',
    'Central Europe Standard Time':'Europe/Budapest',
    'UTC':'UTC'
   })[tz]||tz
   try{
    const fmt=new Intl.DateTimeFormat('sv-SE',{timeZone:zone,dateStyle:'short',timeStyle:'short'})
    const target=Date.parse(deadline+'Z')
    let guess=target
    for(let i=0;i<3;i++)guess+=target-Date.parse(fmt.format(guess).replace(' ','T')+'Z')
    if(!Number.isFinite(guess))throw Error()
    deadline=localText(guess)
   }catch{deadline='';note='無法辨識時區 '+tz+'，請填寫當地時間'}
  }else if(date.zone===ICAL.Timezone.utcTimezone)deadline=localText(date.toJSDate().getTime())
  if(val('rrule'))note+=' 重複活動只帶入首場'
  const id=val('uid')
  rows.push(normalizeRow({name:val('summary')||'未命名會議',deadline,source:'行事曆',sourceId:id?'ics:'+id+':'+(val('recurrence-id')||''):'',note}))
 }
 if(!rows.length)throw Error('沒有可匯入的會議。')
 return rows
}
export async function parseFile(file){
 if(file.size>10*1024*1024)throw Error('每個檔案限 10 MB。')
 const ext=file.name.split('.').pop().toLowerCase()
 if(ext==='ics')return calendar(await file.text())
 if(['txt','tsv','csv'].includes(ext))return parseText(await file.text(),ext.toUpperCase())
 const bytes=await file.arrayBuffer()
 if(ext==='xlsx'){
  let size=0
  unzipSync(new Uint8Array(bytes),{filter:e=>{
   size+=e.originalSize
   if(size>32*1024*1024)throw Error('Excel 解壓後超過 32 MB。')
   return false
  }})
  return fromTable(await readSheet(bytes),'Excel')
 }
 let mail
 if(ext==='eml')mail=await PostalMime.parse(bytes)
 else if(ext==='msg')mail=new (Msg.default||Msg)(bytes).getFileData()
 else throw Error('不支援此檔案格式，請選擇表格、郵件或行事曆。')
 if(!mail.subject||mail.error)throw Error('無法讀取郵件主旨，請確認郵件未加密且格式正確。')
 const sender=mail.senderName||mail.from?.name||mail.from?.address||mail.senderSmtpAddress||mail.senderEmail||''
 return [normalizeRow({name:mail.subject,sender,source:ext.toUpperCase(),sourceId:mail.messageId?'mail:'+mail.messageId.replace(/[<>]/g,''):'',note:sender?'寄件人：'+sender:''})]
}
export function workbook(tasks){
 const now=Date.now()
 const header=[...headings,'Blocked','Slips','Latest Update']
 const rows=tasks.map(t=>{
  const isLate=!t.done&&t.deadline&&t.deadline<=now
  const style=t.done?{backgroundColor:'#EEF5F1',color:'#5A6B64'}
   :(t.blocked||isLate)?{backgroundColor:'#FDECEC',color:'#9B2C2C'}
   :t.waiting?{backgroundColor:'#FFF6E0',color:'#8A5300'}:{}
  return {style,values:[
   t.project,t.name,t.owner,t.deadline?localText(t.deadline).replace('T',' '):'',
   t.high?'High':t.priority,t.done?'Completed':t.waiting?'Waiting':t.status||'Open',
   t.nextStep,t.blocked?(t.blockerNote?'Blocked: '+t.blockerNote:'Blocked'):'',
   t.slips?String(t.slips):'',t.history?.length?t.history[0].note:''
  ]}
 })
 const sheet=[
  header.map(v=>({value:v,type:String,fontWeight:'bold',backgroundColor:'#107867',color:'#FFFFFF'})),
  ...rows.map(r=>r.values.map(v=>({value:String(v||''),type:String,...r.style})))
 ]
 return writeExcel(sheet,{sheet:'Daylist',columns:[18,42,20,24,14,20,52,24,10,40].map(width=>({width}))}).toBlob()
}

export function performanceBook(rows){
 const sheet=rows.map((row,i)=>row.map(v=>({value:String(v??''),type:String,...(i?{}:{fontWeight:'bold',backgroundColor:'#107867',color:'#FFFFFF'})})))
 return writeExcel(sheet,{sheet:'Performance',columns:[25,48,22,25,25,22,18].map(width=>({width}))}).toBlob()
}
