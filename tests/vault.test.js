import test from 'node:test'
import assert from 'node:assert/strict'
import {vault} from '../vault.js'
test('Private sync isolates accounts and rejects concurrent overwrite',()=>{
 const token='a'.repeat(48),v=vault(':memory:',{alpha:token,bravo:'b'.repeat(48)})
 assert(!v.authorize('alpha','Bearer wrong'))
 assert(!v.authorize('bravo','Bearer '+token))
 assert(v.authorize('alpha','Bearer '+token))
 const data={tasks:[],lists:[{name:'work'}],templates:[]}
 const put=revision=>v.exchange('alpha','PUT',JSON.stringify({revision,data}))
 const [status,{revision}]=put('')
 assert.equal(status,200)
 assert.equal(put('')[0],409)
 assert.equal(put(revision)[0],200)
 assert.equal(put(revision)[0],409)
 assert.deepEqual(v.exchange('alpha','GET')[1].data,data)
 assert.equal(v.exchange('bravo','GET')[1].data,null)
 assert.equal(v.exchange('alpha','PUT','{bad json')[0],400)
 v.close()
})
