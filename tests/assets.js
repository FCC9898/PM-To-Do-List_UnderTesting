import fs from 'node:fs'
import {chromium} from 'playwright'
const dir='node_modules/lucide-static/'
fs.copyFileSync(dir+'LICENSE','Lucide-LICENSE')
let icons={}
for(const name of 'plus bell circle-help menu search mic list chevron-down alarm-clock pencil arrow-down-up x inbox sun calendar-days circle-check check trash-2 star repeat clock settings-2 notebook-pen moon users external-link square-check rotate-ccw'.split(' ')){
 const path=dir+'icons/'+(name==='circle-help'?'circle-question-mark':name)+'.svg'
 icons[name]=fs.readFileSync(path,'utf8').split('>').slice(2).join('>').split('</svg')[0].trim()
}
fs.writeFileSync('public/icons.js','export default '+JSON.stringify(icons))
const browser=await chromium.launch()
for(const size of [192,512]){
 const page=await browser.newPage({viewport:{width:size,height:size}})
 await page.setContent(`<body style="margin:0"><svg width="${size}" height="${size}" viewBox="0 0 40 40"><rect width="40" height="40" rx="12" fill="#107867"/><path d="M10 20l7 7 13-15" fill="none" stroke="white" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/><circle cx="12" cy="12" r="3" fill="#ffd17f"/></svg>`)
 await page.screenshot({path:'public/'+size+'.png',omitBackground:true})
}
await browser.close()
