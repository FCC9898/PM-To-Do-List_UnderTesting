import fs from 'node:fs'
import * as R from 'resedit'
const exe=R.NtExecutable.from(fs.readFileSync('electron.exe'),{ignoreCert:true})
const res=R.NtExecutableResource.from(exe)
const icons=R.Data.IconFile.from(fs.readFileSync('daylist.ico')).icons.map(i=>i.data)
for(const {id,lang} of R.Resource.IconGroupEntry.fromEntries(res.entries)){
 R.Resource.IconGroupEntry.replaceIconsForResource(res.entries,id,lang,icons)
}
for(const v of R.Resource.VersionInfo.fromEntries(res.entries)){
 v.setFileVersion(1,5,0,0,1033)
 v.setProductVersion(1,5,0,0,1033)
 for(const lang of v.getAllLanguagesForStringValues())v.setStringValues(lang,{CompanyName:'Daylist',FileDescription:'日序 Daylist',InternalName:'Daylist',OriginalFilename:'Daylist.exe',ProductName:'Daylist'})
 v.outputToResourceEntries(res.entries)
}
res.outputResource(exe)
fs.writeFileSync('Daylist.exe',Buffer.from(exe.generate()))
