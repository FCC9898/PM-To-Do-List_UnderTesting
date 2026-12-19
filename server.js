import {vault} from './vault.js'
import {createServer} from 'node:http'
import {readFileSync,mkdirSync} from 'node:fs'
import {queue} from './queue.js'
const dir=process.env.DATA_DIR||'data'
mkdirSync(dir,{recursive:true,mode:0o700})
const q=queue(dir+'/daylist.sqlite')
const sync=process.env.DAYLIST_USERS?vault(dir+'/sync.sqlite',JSON.parse(process.env.DAYLIST_USERS)):null
let wakeTimer
function schedule(){
 clearTimeout(wakeTimer)
 const delay=q.nextWake()
 if(delay!==null)wakeTimer=setTimeout(run,delay)
}
async function run(){
 try{await q.tick()}catch(e){console.warn(e.code)}
 schedule()
}
run()
const types={txt:'text/plain; charset=utf-8',js:'text/javascript',css:'text/css',html:'text/html',png:'image/png',webmanifest:'application/manifest+json',svg:'image/svg+xml'}
const staticCache=new Map()
createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-cache')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
 try{
  const pathname=new URL(req.url,'http://localhost').pathname
  if(pathname==='/sync'&&sync)return await sync.serve(req,res)
  if(pathname==='/key')return res.end(q.publicKey)
  const contentType=req.headers['content-type']?.split(';')[0].trim().toLowerCase()
  if(pathname==='/schedule'&&req.method==='POST'&&contentType==='application/json'){
   let data=''
   req.setEncoding('utf8')
   for await(const chunk of req){data+=chunk;if(data.length>500000)throw Error()}
   q.update(JSON.parse(data))
   schedule()
   return res.end('ok')
  }
  const file=pathname==='/'?'/index.html':pathname
  const ext=file.split('.').pop()
  if(!/^\/[\w-]+\.\w+$/.test(file)||!Object.hasOwn(types,ext))throw Error()
  let content=staticCache.get(file)
  if(!content){content=readFileSync('public'+file);staticCache.set(file,content)}
  res.setHeader('Content-Type',types[ext])
  res.end(content)
 }catch{res.writeHead(req.method==='POST'?400:404);res.end()}
}).listen(process.env.PORT||3000,process.env.HOST||'127.0.0.1',()=>console.log('Daylist ready'))
