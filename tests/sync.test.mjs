import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {randomUUID,createHash} from 'node:crypto'
import {cli,pathsFor} from '../plugins/sld/skills/sld/scripts/sld.mjs'
import {sync,flush,snapshot,discover,lookup} from '../plugins/sld/skills/sld/scripts/sync.mjs'

function fixture(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'sld-sync-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const cloud=path.join(root,'OneDrive')
  fs.mkdirSync(cloud)
  const id='a'.repeat(40)
  fs.writeFileSync(path.join(root,'entry.md'),'rules')
  fs.writeFileSync(path.join(root,'.plan.json'),JSON.stringify({base:['entry.md'],products:'products',records:[],notes:'notes',extras:{},packs:{board:[],review:[]}}))
  function machine(name){
    const env={HOME:root,SLD_HOME:path.join(root,name)}
    const run=(...args)=>cli(args,env,root,()=>({root,id,prd:true}))
    const start=(...args)=>run('start','prd','Example','F','board','--pin=prd:'+id,...args)
    const state=()=>JSON.parse(fs.readFileSync(pathsFor(root,'manual',env).file))
    return {env,run,start,state}
  }
  return {root,cloud,a:machine('a'),b:machine('b'),c:machine('c')}
}
test('local by default, explicit markdown only, no credentials or raw state',t=>{
  const {root,a,cloud}=fixture(t)
  assert.match(a.run('sync','detect'),/OneDrive/)
  a.start()
  a.run('decision','Q01','open','待定')
  const p=path.join(root,'copy.md')
  a.run('sync','export',p)
  assert.match(fs.readFileSync(p,'utf8'),/Q01 open/)
  assert.throws(()=>a.run('sync','export',p))
  assert.deepEqual(fs.readdirSync(cloud),[])
  assert.match(a.run('checkpoint','password=example'),/导出失败/)
  assert.throws(()=>a.run('sync','export',path.join(root,'unsafe.md')))
  assert.throws(()=>a.run('sync','set','prd','folder',root))
})
test('two devices restore exact decisions and no permissions, preserve divergent branches',t=>{
  const {a,b,c,cloud}=fixture(t)
  for(const m of [a,b,c])m.run('sync','set','prd','onedrive',cloud)
  a.start()
  a.run('decision','Q01','open','权限')
  a.run('checkpoint','下一步：核对状态')
  const id=a.state().portable.id
  assert.match(b.run('resume'),new RegExp(id))
  assert.match(b.run('sync','show','prd',id),/权限/)
  assert.throws(()=>b.run('sync','show','design',id))
  assert.throws(()=>b.start('--from='+id,'--session=bad','extra'))
  b.start('--from='+id)
  assert.equal(b.state().recovering,true)
  assert.equal(b.state().decisions.Q01.status,'open')
  assert.deepEqual(b.state().proofs,{})
  assert.throws(()=>c.start('--from='+id))
  a.run('checkpoint','另一分支')
  assert.match(c.run('resume'),/冲突/)
  assert.throws(()=>c.start('--from='+a.state().portable.id))
})
test('offline folder queues and retries, corrupt head exposes history, switching never forwards old data',t=>{
  const {a,b,cloud,root}=fixture(t)
  for(const m of [a,b])m.run('sync','set','prd','icloud',cloud)
  a.start()
  const old=a.state().portable.id
  fs.renameSync(cloud,cloud+'-offline')
  assert.match(a.run('checkpoint','offline'),/待同步/)
  assert.equal(fs.existsSync(cloud),false)
  fs.renameSync(cloud+'-offline',cloud)
  a.run('sync','retry')
  const id=a.state().portable.id
  assert.match(b.run('resume'),new RegExp(id))
  fs.writeFileSync(path.join(cloud,'SLD','prd','history',id+'.json'),'{')
  assert.match(b.run('resume'),new RegExp(old))
  assert.throws(()=>b.start('--from='+old))
  fs.renameSync(cloud,cloud+'-offline')
  a.run('checkpoint','private')
  const dest=path.join(root,'new')
  fs.mkdirSync(dest)
  a.run('sync','set','prd','folder',dest)
  a.run('sync','retry')
  assert.deepEqual(fs.readdirSync(path.join(dest,'SLD','prd','history')),[])
})
test('GitHub owner, separation, uncertain PUT, conflict and retry',t=>{
  const {a,b}=fixture(t)
  const files=new Map()
  let writes=0,privateRepo=false
  const api=(url,data)=>{
    if(url==='user')return {id:1}
    if(url==='repos/me/repo')return {id:7,full_name:'me/repo',private:privateRepo,visibility:'private',owner:{type:'User',id:1}}
    if(!url.endsWith('.json'))return [...files.keys()].filter(p=>p.startsWith(url+'/')).map(p=>({name:path.basename(p)}))
    if(!data)return files.get(url)
    assert.equal(data.sha,files.get(url)?.sha)
    const buf=Buffer.from(data.content,'base64')
    const sha=createHash('sha1').update('blob '+buf.length+'\0').update(buf).digest('hex')
    files.set(url,{type:'file',sha,encoding:'base64',content:data.content})
    if(++writes===1)throw Error('offline')
    return {content:{sha}}
  }
  const set=(env,m)=>sync(env,['set',m,'github','me/repo'],null,api)
  assert.throws(()=>set(a.env,'prd'))
  privateRepo=true
  set(a.env,'prd');set(b.env,'prd');set(b.env,'design')
  const s={mode:'prd',id:randomUUID(),source:{id:'a'.repeat(40)},active:true,stage:'draft',rev:0,file:'F',product:'Example'}
  snapshot(a.env,s)
  assert.match(flush(a.env,api),/offline/)
  assert.equal(flush(a.env,api),'')
  assert.equal(writes,1)
  assert.match(discover(b.env,api),/Example/)
  assert.throws(()=>lookup(b.env,'design',s.portable.id,false,api))
  const other={...s,id:randomUUID(),lineage:s.id,checkpoint:'new device'}
  snapshot(b.env,other)
  assert.equal(flush(b.env,api),'')
  s.checkpoint='conflict'
  snapshot(a.env,s)
  assert.match(flush(a.env,api),/冲突/)
  assert.equal(writes,2)
  assert.match(discover(a.env,api),/冲突/)
})
test('design and PRD stay separate and a closed task disappears',t=>{
  const {a,b,cloud}=fixture(t)
  for(const m of [a,b])m.run('sync','set','design','folder',cloud)
  a.start()
  assert.doesNotMatch(b.run('resume'),/Example/)
  const task={id:randomUUID(),mode:'extend',source:{id:'b'.repeat(40)},stage:'draft',product:'UI',file:'F',rev:2,active:true,pending:'call'}
  snapshot(a.env,task)
  flush(a.env)
  assert.match(b.run('resume'),/UI/)
  assert.match(b.run('sync','show','design',task.portable.id),/写入结果未知/)
  task.active=false
  snapshot(a.env,task)
  flush(a.env)
  assert.doesNotMatch(b.run('resume'),/UI/)
})
test('explicit conflict resolution requires every other head',t=>{
  const {a,b,c,cloud}=fixture(t)
  for(const m of [a,b,c])m.run('sync','set','prd','folder',cloud)
  a.start()
  b.start('--from='+a.state().portable.id)
  a.run('checkpoint','old machine')
  const chosen='--from='+b.state().portable.id
  assert.throws(()=>c.start(chosen,'--resolve='+'0'.repeat(64)))
  c.start(chosen,'--resolve='+a.state().portable.id)
  assert.doesNotMatch(c.run('resume'),/冲突/)
})
test('relay full crosses clients and retains pending decisions without permissions',t=>{
  const {a,b,cloud}=fixture(t)
  for(const m of [a,b])m.run('sync','set','prd','folder',cloud)
  a.start()
  a.run('decision','Q01','open','permission')
  const data={goal:'g',done:'d',next:'verify',constraints:'c',refs:'r'}
  assert.throws(()=>a.run('relay','standard',JSON.stringify({...data,quotes:'private'})))
  assert.throws(()=>a.run('relay','full',JSON.stringify(data)))
  assert.throws(()=>a.run('relay','standard',JSON.stringify({...data,refs:'password=example'})))
  assert.match(a.run('relay','standard',JSON.stringify(data)),/handoff.md/)
  a.run('relay','full',JSON.stringify({...data,reasons:'because',attempts:'failed'}))
  const id=a.state().portable.id
  assert.match(b.run('receive'),/主动交接 full/)
  assert.match(b.run('sync','show','prd',id),/because/)
  assert.match(b.start('--from='+id),/failed/)
  assert.equal(b.state().decisions.Q01.status,'open')
  assert.equal(b.state().recovering,true)
})
test('general relay inherits common cloud and is readable on a clean second device',t=>{
  const {a,b,cloud}=fixture(t)
  for(const client of [a,b])for(const m of ['design','prd'])client.run('sync','set',m,'icloud',cloud)
  const data={goal:'dev work',done:'tested',next:'verify',refs:'repo',constraints:'private'}
  const msg=a.run('relay','standard',JSON.stringify(data))
  const id=msg.match(/[a-f0-9]{64}/)[0]
  assert.match(fs.readFileSync(path.join(cloud,'SLD','general','history',id+'.md'),'utf8'),/dev work/)
  assert.match(b.run('receive'),/dev work/)
  assert.match(b.run('sync','show','general',id),/verify/)
  assert.match(a.run('status'),/没有|无进行/)
  a.run('sync','set','general','local')
  a.run('relay','standard',JSON.stringify({...data,goal:'local only'}))
  assert.match(a.run('receive'),/local only/)
  assert.doesNotMatch(b.run('receive'),/local only/)
})
test('conflicting targets keep general handoffs local',t=>{
  const {a,cloud}=fixture(t)
  a.run('sync','set','design','folder',cloud)
  a.run('sync','set','prd','local')
  assert.match(a.run('relay','standard',JSON.stringify({goal:'dev',done:'d',next:'n',refs:'r',constraints:'c'})),/目标不一致/)
  assert(!fs.existsSync(path.join(cloud,'SLD','general')))
})
test('first offer detects local candidates once without enabling sync',t=>{
  const {root,a,b,c,cloud}=fixture(t)
  const google=path.join(root,'Library','CloudStorage','GoogleDrive-example','My Drive')
  fs.mkdirSync(google,{recursive:true})
  fs.mkdirSync(path.join(root,'Dropbox'))
  const hint=a.start()
  for(const label of ['Google Drive','Dropbox','OneDrive','暂不配置'])assert(hint.includes(label))
  assert.deepEqual(fs.readdirSync(cloud),[])
  assert.deepEqual(fs.readdirSync(google),[])
  a.run('cancel','test')
  assert(!a.start().includes('暂不配置'))
  b.run('sync','skip')
  assert(!b.start().includes('暂不配置'))
  b.run('sync','set','prd','gdrive')
  assert.match(b.run('sync','status'),/My Drive/)
  c.run('sync','set','design','dropbox')
  assert(!c.start().includes('暂不配置'))
  c.run('sync','skip')
  assert.match(c.run('sync','status'),/design dropbox/)
})
test('multiple folders require explicit choice',t=>{
  const {a,root}=fixture(t)
  const chosen=path.join(root,'Dropbox')
  fs.mkdirSync(chosen)
  fs.mkdirSync(path.join(root,'Dropbox (Work)'))
  assert.throws(()=>a.run('sync','set','prd','dropbox'),/多个候选/)
  assert.deepEqual(fs.readdirSync(chosen),[])
  a.run('sync','set','prd','dropbox',chosen)
  assert(fs.existsSync(path.join(chosen,'SLD','prd','history')))
})
