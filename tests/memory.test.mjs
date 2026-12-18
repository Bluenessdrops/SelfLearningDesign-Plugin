import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {memory,configureMemory} from '../plugins/sld/skills/sld/scripts/memory.mjs'
import {cli} from '../plugins/sld/skills/sld/scripts/sld.mjs'
import {classify} from '../plugins/sld/skills/sld/scripts/router.mjs'

const product='Example'
function device(t){
  const SLD_HOME=fs.mkdtempSync(path.join(os.tmpdir(),'sld-memory-'))
  t.after(()=>fs.rmSync(SLD_HOME,{force:true,recursive:true}))
  return {SLD_HOME}
}
function fake(){
  const repo={private:true,visibility:'private',id:7,full_name:'demo/private'}
  const files=new Map()
  const api=(endpoint,body)=>{
    if(endpoint==='repos/demo/private')return repo
    assert.match(endpoint,/^repos\/demo\/private\/contents\/SLD-Memory\/[a-f0-9]{64}\.json$/)
    const prev=files.get(endpoint)
    if(!body)return prev
    assert.equal(prev?.sha,body.sha)
    const raw=Buffer.from(body.content,'base64')
    const sha=createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex')
    files.set(endpoint,{sha,type:'file',encoding:'base64',content:body.content})
    return {content:{sha}}
  }
  return {api,repo,files}
}
function save(env,summary,body='-'){
  return memory(env,product,'save',[memory(env,product).stamp,summary,body])
}
test('two clients exchange only the chosen project, show a short summary and merge conflicting reviews',t=>{
  const a=device(t),b=device(t),{api,files}=fake()
  const call=(env,op,...args)=>memory(env,product,op,args,api).message
  for(const env of [a,b])configureMemory(env,'demo/private',api)
  save(a,'initial','one\nlong detail')
  assert.equal(files.size,0)
  call(a,'push')
  assert.match(call(b,'start'),/initial/)
  assert.doesNotMatch(call(b,'start'),/long detail/)
  assert.match(call(b,'list'),/one/)
  assert.match(call(b,'review','1'),/long detail/)
  assert.doesNotMatch(memory(b,'Other').message,/initial/)
  save(b,'device b','second')
  save(a,'device a','third')
  call(a,'push')
  for(const op of ['pull','push'])assert.throws(()=>call(b,op),/两端版本不同/)
  assert.match(call(b,'show'),/device b/)
  const sha=call(b,'remote').match(/[a-f0-9]{40}/)[0]
  assert.throws(()=>call(b,'merge','bad','merged'))
  call(b,'merge',sha,'merged')
  call(b,'push')
  assert.match(call(a,'pull'),/merged/)
  assert.match(call(a,'list'),/third[\s\S]+second/)
})
test('no public target, no credential text, no stale overwrite or implicit push on fallback',t=>{
  const env=device(t),{api,repo,files}=fake()
  repo.visibility='public'
  assert.throws(()=>configureMemory(env,'demo/private',api),/私有/)
  assert.throws(()=>configureMemory(env,'../private',api))
  assert.throws(()=>memory(env,product,'push',[],api),/绑定/)
  repo.visibility='private'
  configureMemory(env,'demo/private',api)
  assert.throws(()=>configureMemory(env,'demo/private',api))
  assert.throws(()=>save(env,'Authorization: Bearer abc'))
  assert.throws(()=>save(env,'x'.repeat(2401)))
  const old=memory(env,product).stamp
  save(env,'first')
  assert.throws(()=>memory(env,product,'save',[old,'stale']),/另一任务/)
  repo.id++
  assert.throws(()=>memory(env,product,'push',[],api),/ID/)
  repo.id--
  repo.private=false
  assert.throws(()=>memory(env,product,'push',[],api),/私有/)
  assert.equal(files.size,0)
})
test('interrupted uploads reconcile by content without replay',t=>{
  const env=device(t),{api}=fake()
  configureMemory(env,'demo/private',api)
  save(env,'ok')
  let writes=0
  function dropped(p,b){
    const response=api(p,b)
    if(b){writes++;throw new Error('offline')}
    return response
  }
  assert.throws(()=>memory(env,product,'push',[],dropped),/offline/)
  assert.match(memory(env,product,'pull',[],dropped).message,/已同步/)
  memory(env,product,'push',[],dropped)
  assert.equal(writes,1)
})
test('design handoff survives a new directory, edits invalidate it, PRD is isolated',t=>{
  const env=device(t),root=env.SLD_HOME,id='1'.repeat(40)
  fs.writeFileSync(path.join(root,'.plan.json'),JSON.stringify({products:'products',records:[],notes:'notes',base:[],extras:{},packs:{extend:[],ui:[],document:[]}}))
  const run=(...args)=>cli(args,env,root,(_,v,mode)=>({id,root,prd:mode==='prd'}))
  run('start','extend',product,'local')
  run('change','first')
  assert.throws(()=>run('finish','未验证','missing'),/handoff/)
  run('handoff','checkpoint','reference')
  run('change','second')
  assert.throws(()=>run('finish','未验证','missing'),/handoff/)
  run('handoff','current','-')
  run('finish','未验证','missing')
  assert.throws(()=>run('handoff','late','-'),/refresh/)
  assert.match(run('handoff','refresh'),/Example/)
  run('handoff','current version','-')
  const other=cli(['start','extend','example','local'],env,path.join(root,'other'),()=>({root,id}))
  assert.match(other,/current/)
  assert.doesNotMatch(other,/reference/)
  assert.match(run('memory','review',product,'1'),/reference/)
  run('route','prd')
  assert.throws(()=>run('memory','show',product),/PRD/)
  assert.doesNotMatch(run('start','prd',product,'local','document','--pin=prd:'+id),/current/)
  assert.throws(()=>run('memory','show',product),/PRD/)
  assert.throws(()=>run('handoff','x','-'),/PRD/)
  assert.equal(classify('/sld memory').mode,'design')
})
