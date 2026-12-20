import {parseFile,parseText,workbook,performanceBook} from './office.js'
self.onmessage=async({data})=>{
 try{
  if(data.performance){postMessage({blob:await performanceBook(data.performance)});return}
  if(data.exportRows){postMessage({blob:await workbook(data.exportRows)});return}
  const rows=data.files?[]:parseText(data.text)
  for(const file of data.files||[]){
   try{rows.push(...await parseFile(file))}
   catch(e){throw Error(file.name+'：'+e.message)}
   if(rows.length>500)throw Error('一次最多匯入 500 項。')
  }
  postMessage({rows})
 }catch(e){postMessage({error:String(e.message||'無法解析檔案').slice(0,240)})}
}
