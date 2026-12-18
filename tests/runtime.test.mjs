import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {cli,hook,pathsFor} from '../plugins/sld/skills/sld/scripts/sld.mjs'
import {observe,scan,update,alertLevel} from '../plugins/sld/hooks/monitor.mjs'
import {classify} from '../plugins/sld/skills/sld/scripts/router.mjs'

function setup(t,mode='extend'){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'sld-rt-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const env={SLD_HOME:path.join(root,'local')}
  const id='a'.repeat(40),prd=mode==='prd'
  const runAs=(who,...args)=>cli([...args,'--session='+who],env,root,()=>({root,id,prd}))
  const run=(...args)=>runAs('old',...args)
  fs.writeFileSync(path.join(root,'entry.md'),'short entry')
  fs.writeFileSync(path.join(root,'review.md'),'check this revision')
  fs.writeFileSync(path.join(root,'.plan.json'),JSON.stringify({base:['entry.md'],products:'products',records:[],notes:'notes',extras:{},packs:{extend:[],concept:[],component:[],ui:[],figma:[],board:[],review:['review.md']}}))
  const payload={cwd:root,session_id:'old',turn_id:'turn'}
  const ack=(msg,who='old')=>{
    while(msg.includes('【尾码】'))msg=runAs(who,'read',msg.match(/read ([a-f0-9]{10})/)[1])
    return msg
  }
  ack(run('start',mode,'P','F',...(prd?['board','--pin=prd:'+id]:[])))
  run('plan','source','scope','method')
  const action=(tag,code='',who='old')=>hook({...payload,session_id:who,hook_event_name:'PreToolUse',tool_use_id:'call',
    tool_name:'figma_use_figma',tool_input:{description:'[SLD:'+tag+'] work',fileKey:'F',code}},env)
  const denied=(...a)=>action(...a).hookSpecificOutput?.permissionDecision==='deny'
  const verify=()=>{
    run('change','manual')
    ack(run('add','review'))
    run('evidence','structure','new')
    run('evidence','render','new')
  }
  return {root,env,payload,run,runAs,ack,verify,denied}
}

test('approval to expand never grants component, style or variable permissions',t=>{
  const {run,verify,denied}=setup(t)
  run('add','component')
  assert(denied('draft','figma.createPaintStyle()'))
  assert(denied('component','figma.createComponent()'))
  assert(denied('batch'))
  verify()
  run('sample','edge case')
  assert(denied('batch'))
  run('expand','scope confirmed')
  assert(denied('component','figma.variables.createVariable()'))
  run('engineer','component','approved components only')
  assert(denied('component','figma.createTextStyle()'))
  assert(denied('draft','figma.createComponent()'))
  assert(!denied('component','figma.createComponent()'))
})
test('existing variable binding is allowed on a draft',t=>{
  assert(!setup(t).denied('draft','instance.setBoundVariable("width",v)'))
})
test('PRD flow has separate approval and unresolved Qs prevent an unqualified pass',t=>{
  const {run,verify,denied}=setup(t,'prd')
  assert.equal(classify('/sld grill me').mode,'prd')
  assert(denied('prd-batch'))
  verify()
  run('sample','flow','verified')
  assert(denied('prd'))
  run('expand','confirmed')
  run('decision','Q01','open','rule')
  assert.throws(()=>run('finish','通过','ok'),/review/)
  verify()
  assert.throws(()=>run('finish','通过','ok'),/关键决策/)
  run('decision','Q01','confirmed','scope')
  assert(!denied('prd-batch'))
})
test('recovery preserves pending writes and decisions, invalidates evidence and prevents stale writes',t=>{
  const {run,runAs,denied,ack}=setup(t,'prd')
  run('decision','Q01','confirmed','choice')
  run('checkpoint','recheck page')
  assert(!denied('prd'))
  const next=(...args)=>runAs('new',...args)
  const id=next('resume').split(' ')[0]
  assert.match(next('resume',id),/choice/)
  assert.throws(()=>next('resume',id,'takeover'))
  assert.match(next('resume',id,'takeover','old stopped'),/recheck page/)
  assert(denied('prd'))
  assert(denied('prd','','new'))
  assert.throws(()=>next('recovered','checked'),/待定/)
  assert.match(next('decisions'),/choice/)
  ack(next('read'),'new')
  next('reconcile','exists')
  next('recovered','confirmed node')
  assert(!denied('prd','','new'))
})
test('portable checkpoints stay separate from design handoffs and other modes',t=>{
  const {run}=setup(t,'prd')
  run('checkpoint','open questions','portable')
  assert.match(run('transfer','prd','P','show'),/open questions/)
  assert.throws(()=>run('transfer','design','P','show'))
  run('cancel','done')
  assert.doesNotMatch(run('transfer','design','P','show'),/open questions/)
})
test('watcher is opt-in, throttles repeated failures, clears on success or user wait and stores no bodies',t=>{
  const {env,payload,run}=setup(t,'prd')
  const folder=path.join(env.SLD_HOME,'monitor')
  const event=(status,at)=>observe({...payload,hook_event_name:'PostModelRequest',status,error:'sensitive',prompt:'sensitive'},env,at)
  event('failed',1)
  assert(!fs.existsSync(folder))
  fs.mkdirSync(folder)
  fs.writeFileSync(path.join(folder,'enabled.json'),JSON.stringify({token:'active',delay:180000}))
  const log=[],sent=new Set()
  const check=now=>scan(env,'active',sent,now,x=>log.push(x))
  event('failed',1);event('failed',200)
  check(179999);assert.deepEqual(log,[])
  check(180001);check(180020);check(600020)
  assert.deepEqual(log,['retry','persistent'])
  for(const f of fs.readdirSync(folder))assert(!fs.readFileSync(path.join(folder,f),'utf8').includes('sensitive'))
  event('completed',610000);check(900000)
  event('failed',910000);event('failed',910010)
  run('wait','user');check(1600000)
  assert.equal(log.length,2)
  assert.throws(()=>run('change','ignored'),/等待/)
  assert(scan(env,'disabled',sent)===false)
  assert(pathsFor(payload.cwd,'old',env).file.endsWith('state.json'))
})
test('a single ordinary request cannot be mislabeled a retry',()=>{
  const s=update(null,{hook_event_name:'PreModelRequest'},1)
  assert.equal(alertLevel(s,200000),'')
  assert.equal(alertLevel(s,610000),'slow')
  assert.equal(alertLevel(update(s,{hook_event_name:'Interrupt'},20),610000),'')
})
