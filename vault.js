import {DatabaseSync} from 'node:sqlite'
import {randomUUID,timingSafeEqual} from 'node:crypto'

// Optional private deployment. Each manually provisioned account owns one snapshot.
export function vault(file,accounts={}){
 const db=new DatabaseSync(file)
 db.exec('CREATE TABLE IF NOT EXISTS profiles(name TEXT PRIMARY KEY,revision TEXT,body TEXT)')
 const get=db.prepare('SELECT revision,body FROM profiles WHERE name=?')
 function authorize(name,header){
  if(typeof name!=='string'||!Object.hasOwn(accounts,name)||!/^[a-zA-Z0-9_.-]{1,48}$/.test(name))return false
  const secret=accounts[name]
  if(typeof secret!=='string'||secret.length<32)return false
  const a=Buffer.from('Bearer '+secret),b=Buffer.from(header||'')
  return a.length===b.length&&timingSafeEqual(a,b)
 }
 function exchange(name,method,raw){
  const old=get.get(name)
  if(method==='GET')return [200,{revision:old?.revision||'',data:old?JSON.parse(old.body):null}]
  if(method!=='PUT')return [405,{}]
  let payload
  try{payload=JSON.parse(raw)}catch{return [400,{}]}
  const {revision,data}=payload||{}
  if(!Array.isArray(data?.tasks)||!Array.isArray(data.lists)||!data.lists.length||!Array.isArray(data.templates))return [400,{}]
  const next=randomUUID(),body=JSON.stringify(data)
  const result=revision===''?db.prepare('INSERT OR IGNORE INTO profiles VALUES(?,?,?)').run(name,next,body)
   :db.prepare('UPDATE profiles SET revision=?,body=? WHERE name=? AND revision=?').run(next,body,name,revision)
  return result.changes?[200,{revision:next}]:[409,{}]
 }
 async function serve(req,res){
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Type','application/json')
  const name=req.headers['x-daylist-user']
  if(!authorize(name,req.headers.authorization)){res.writeHead(401);return res.end('{}')}
  let raw=''
  req.setEncoding('utf8')
  for await(const part of req){raw+=part;if(raw.length>4000000){res.writeHead(413);return res.end('{}')}}
  const [code,value]=exchange(name,req.method,raw)
  res.writeHead(code);res.end(JSON.stringify(value))
 }
 return {serve,authorize,exchange,close:()=>db.close()}
}
