import {build} from 'esbuild'
import fs from 'node:fs'
const result=await build({entryPoints:['office/formats.js'],format:'esm',bundle:true,minify:true,charset:'utf8',metafile:true,outfile:'public/office.js',legalComments:'inline'})
const libs=new Set(Object.keys(result.metafile.inputs).filter(p=>p.startsWith('node_modules/')).map(p=>p.match(/^node_modules\/(?:@[^/]+\/)?[^/]+/)[0]))
const lock=JSON.parse(fs.readFileSync('package-lock.json','utf8'))
let notices=''
for(const lib of [...libs].sort()){
 const pkg=JSON.parse(fs.readFileSync(lib+'/package.json','utf8'))
 const license=fs.readdirSync(lib).find(f=>/^licen[sc]e(\.md|\.txt)?$/i.test(f))
 notices+=pkg.name+' '+pkg.version+' '+pkg.license+'\nSource: '+lock.packages[lib].resolved+'\n'+(license?fs.readFileSync(lib+'/'+license,'utf8'):pkg.homepage||'')+'\n\n'
}
fs.writeFileSync('public/office-licenses.txt',notices.trim().replace(/\r\n/g,'\n').replace(/[ \t]+$/gm,'')+'\n')
