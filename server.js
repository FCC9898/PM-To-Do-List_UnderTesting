import {vault} from './vault.js'
import {createServer} from 'node:http'
import {readFileSync,mkdirSync} from 'node:fs'
import {queue} from './queue.js'
const dir=process.env.DATA_DIR||'data'
mkdirSync(dir,{recursive:true,mode:0o700})
const q=queue(dir+'/daylist.sqlite')
const sync=process.env.DAYLIST_USERS?vault(dir+'/sync.sqlite',JSON.parse(process.env.DAYLIST_USERS)):null
async function run(){
 try{await q.tick()}catch(e){console.warn(e.code)}
 setTimeout(run,5000)
}
run()
const types={txt:'text/plain; charset=utf-8',js:'text/javascript',css:'text/css',html:'text/html',png:'image/png',webmanifest:'application/manifest+json',svg:'image/svg+xml'}
createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-cache')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
 try{
  if(req.url==='/sync'&&sync)return await sync.serve(req,res)
  if(req.url==='/key')return res.end(q.publicKey)
  if(req.url==='/schedule'&&req.method==='POST'&&req.headers['content-type']==='application/json'){
   let data=''
   req.setEncoding('utf8')
   for await(const chunk of req){data+=chunk;if(data.length>500000)throw Error()}
   q.update(JSON.parse(data))
   return res.end('ok')
  }
  const file=req.url==='/'?'/index.html':req.url
  const ext=file.split('.').pop()
  if(!/^\/[\w-]+\.\w+$/.test(file)||!Object.hasOwn(types,ext))throw Error()
  const content=readFileSync('public'+file)
  res.setHeader('Content-Type',types[ext])
  res.end(content)
 }catch{res.writeHead(req.method==='POST'?400:404);res.end()}
}).listen(process.env.PORT||3000,process.env.HOST||'127.0.0.1',()=>console.log('Daylist ready'))
