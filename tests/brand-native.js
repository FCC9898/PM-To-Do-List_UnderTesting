import fs from 'node:fs'
import {chromium} from 'playwright'
const base='native/ios/Runner/Assets.xcassets/AppIcon.appiconset/'
const files=JSON.parse(fs.readFileSync(base+'Contents.json')).images
const svg=fs.readFileSync('tests/assets.js','utf8').match(/<svg width=.*?<\/svg>/)[0].replace('rx="12"','rx="0"')
const browser=await chromium.launch()
try{
 const page=await browser.newPage()
 for(const f of files){
  const size=Number(f.size.split('x')[0])*Number(f.scale[0])
  await page.setViewportSize({width:size,height:size})
  await page.setContent('<body style="margin:0">'+svg.replaceAll('${size}',size))
  await page.screenshot({path:base+f.filename})
 }
}finally{await browser.close()}
