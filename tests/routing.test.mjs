import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {cli,hook} from '../plugins/sld/skills/sld/scripts/sld.mjs'
import {classify} from '../plugins/sld/skills/sld/scripts/router.mjs'
import {profile,selectSource,planFor,describe} from '../plugins/sld/skills/sld/scripts/source.mjs'

const id='a'.repeat(40),pin='--pin=prd:'+id
function fixture(t,manifest){
  const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'sld-prd-'))
  t.after(()=>fs.rmSync(cwd,{recursive:true,force:true}))
  const env={SLD_HOME:path.join(cwd,'home')}
  fs.mkdirSync(env.SLD_HOME)
  const root=path.join(cwd,'prd')
  fs.mkdirSync(root)
  const write=(name,body)=>fs.writeFileSync(path.join(root,name),body)
  write('SKILL.md','Independent entry')
  write('new.md','## One\nfirst\n## Two\nsecond')
  write('check.md','verification')
  if(manifest)write('sld-plan.json',JSON.stringify(manifest))
  write('.plan.json',JSON.stringify(planFor(root,{prd:true,repository:'example/prd'})))
  const calls=[]
  const run=(...args)=>cli([...args,'--session=test'],env,cwd,(_,version,mode)=>{
    calls.push([mode,version])
    assert.equal(mode,'prd')
    return {root,id,prd:true}
  })
  const event=(hook_event_name,extra={},options)=>hook({hook_event_name,session_id:'test',cwd,turn_id:'t1',...extra},env,options)
  const prompt=text=>event('UserPromptSubmit',{prompt:text}).hookSpecificOutput?.additionalContext
  const ack=msg=>run('read',msg.match(/read ([a-f0-9]{10})/)[1])
  const draft={tool_name:'mcp__figma__use_figma',tool_input:{fileKey:'X',description:'[SLD:prd] annotate',code:'figma.createComponent()'},tool_use_id:'w'}
  const denied=(tool=draft)=>event('PreToolUse',tool).hookSpecificOutput?.permissionDecision==='deny'
  return {cwd,env,root,run,calls,event,prompt,ack,draft,denied}
}

test('select the requested output, excluding negated outputs and respecting explicit modes',()=>{
  for(const [mode,cases] of Object.entries({
    prd:['画图文连线需求板','补埋点','从设计稿反推需求','用 Figma 改原型图的配色','优化需求板的 UI 配色',
      '给这个 UI 写 PRD','不要出UI，做原型','create a PRD from a mockup','review the wireframe'],
    design:['根据这个原型出一版正式 UI','按已确认的需求画设计稿','根据 PRD 直接出 UI，不用重新整理需求','根据PRD做设计',
      '别画原型，做正式UI','生成图标素材','create UI based on this PRD','turn this prototype into a UI mockup'],
    ask:['帮我画个登录页','看看 Figma']
  }))for(const text of cases)assert.equal(classify('/sld '+text).mode,mode,text)
  for(const alias of ['/sld','$sld:sld','@sld','/sld:sld','请用 SLD','Use SLD']){
    assert.deepEqual(classify(alias+' prd 做正式 UI'),{mode:'prd',forced:true})
    assert.deepEqual(classify(alias+' design 原型'),{mode:'design',forced:true})
  }
  assert.deepEqual(classify('/sld 先画原型，再做正式UI'),{mode:'prd',next:'design'})
  assert.deepEqual(classify('继续改配色','prd'),{mode:'prd',inherited:true})
})

test('two anonymous defaults, private PRD denial never connects to design and pins cannot cross',t=>{
  const {env}=fixture(t)
  const p=profile(env,'prd'),d=profile(env)
  assert.match(p.repository,/PRD-VisualizedSkills-Public$/)
  assert.notEqual(p.repository,d.repository)
  assert.match(describe(selectSource(env,p,undefined,()=>({id}))),/PRD 公开库.*--pin=prd:/s)
  fs.writeFileSync(path.join(env.SLD_HOME,'profile.json'),'{}')
  assert.deepEqual(profile(env,'prd'),p)
  fs.writeFileSync(path.join(env.SLD_HOME,'prd.json'),'{"repository":"example/team"}')
  const custom=profile(env,'prd')
  let calls=0
  assert.throws(()=>selectSource(env,custom,undefined,(_,v)=>{
    assert.equal(v.repository,'example/team')
    calls++
    throw Object.assign(new Error('denied'),{code:'SLD_ACCESS'})
  }),/denied/)
  assert.equal(calls,1)
  for(const locked of [id,'public:'+id,'prd:bad'])assert.throws(()=>selectSource(env,p,locked),/PRD/)
  assert.throws(()=>selectSource(env,d,'prd:'+id),/无效版本/)
  assert.throws(()=>cli(['configure','prd','example/new'],env),/已有配置/)
  assert.throws(()=>cli(['configure','prd','https://example.com/a/b'],env),/OWNER/)
})

test('ambiguous and forced prompts guard both libraries before any fetch',t=>{
  const {run,prompt,calls,event}=fixture(t)
  assert.match(prompt('/sld 帮我画个登录页'),/问用户/)
  assert.throws(()=>run('source'),/判断/)
  assert.throws(()=>run('start','extend','P','X'),/分流/)
  assert.match(prompt('/sld prd 参考已有 UI'),/指定 prd/)
  event('UserPromptSubmit',{prompt:'/sld'},{viaSkill:true})
  assert.match(run('route'),/指定 prd/)
  assert.throws(()=>run('route','design'),/用户已指定/)
  assert.throws(()=>run('source','design'),/分流/)
  assert.throws(()=>run('start','prd','P','X'),/--pin/)
  assert.deepEqual(calls,[])
  assert.match(run('source'),/--pin=prd:/)
  assert.deepEqual(calls,[['prd',undefined]])
})

test('PRD boards read only their pack, require correct marks and verify the same version',t=>{
  const {run,prompt,calls,ack,denied,draft,event}=fixture(t,{packs:{board:['new.md'],review:['check.md'],ui:['no-ui.md']}})
  prompt('/sld 先做原型再做正式UI')
  const initial=run('start','prd','P','X',pin)
  assert.match(initial,/Independent entry.*second/s)
  assert.doesNotMatch(initial,/设计档案|verification/)
  assert(denied())
  assert.throws(()=>run('plan','a','b','c'),/读完/)
  ack(initial)
  assert(denied())
  run('plan','a','b','c')
  assert.throws(()=>run('add','component'),/PRD/)
  assert.throws(()=>run('add','doc','../bad.md'),/路径/)
  assert.throws(()=>run('add','doc','new.md','99'),/章节/)
  assert(denied({...draft,tool_input:{...draft.tool_input,fileKey:'wrong'}}))
  assert(denied({...draft,tool_input:{...draft.tool_input,description:'[SLD:draft]'}}))
  assert(!denied())
  event('PostToolUse',{...draft,tool_response:'ok'})
  assert.match(event('Stop').reason,/PRD/)
  assert.throws(()=>run('sample','x'),/PRD/)
  assert.throws(()=>run('finish','通过','ok'),/review/)
  const review=run('add','review')
  assert.match(review,/verification/)
  ack(review)
  for(const [type,name] of [['structure','get_metadata'],['render','get_screenshot']]){
    assert.throws(()=>run('evidence',type,'not seen'),/回执/)
    const tool={tool_name:'figma_'+name,tool_input:{fileKey:'X'},tool_use_id:type}
    event('PreToolUse',tool)
    event('PostToolUse',{...tool,tool_response:'ok'})
    run('evidence',type,'inspected')
  }
  assert.match(run('finish','通过','ok'),/记录为通过/)
  assert.match(run('route'),/source design/)
  assert.deepEqual(calls,[['prd','prd:'+id]])
})

test('documents accept future chapters from the PRD repository and need no screenshot',t=>{
  const {run,prompt,ack,denied}=fixture(t)
  prompt('/sld 写需求文档')
  ack(run('start','prd','P','local','document',pin))
  const msg=run('add','doc','new.md','2')
  assert.doesNotMatch(msg,/first/)
  assert.match(msg,/second/)
  ack(msg)
  run('plan','requirements','scope','checks')
  assert(denied({tool_name:'image_gen'}))
  run('change','updated')
  ack(run('add','review','check.md'))
  run('evidence','structure','read')
  run('change','updated again')
  assert.throws(()=>run('finish','通过','old'),/review|尚缺/)
  assert.doesNotMatch(run('add','review','check.md'),/【尾码】/)
  assert.throws(()=>run('finish','通过','old'),/structure/)
  run('evidence','structure','read again')
  run('finish','通过','ok')
  assert.match(prompt('继续调整配色'),/沿用 prd/)
})

test('switching blocks stale writes and requires a new task before source selection',t=>{
  const {prompt,run,ack,denied}=fixture(t)
  prompt('/sld 需求板')
  ack(run('start','prd','P','X',pin))
  run('plan','input','scope','checks')
  assert.match(prompt('这个配色再调一下'),/PRD/)
  assert.match(prompt('/sld design 做正式UI'),/切换/)
  assert(denied())
  assert.throws(()=>run('source','design'),/上一模式/)
  run('cancel','user switched')
  assert.match(run('route'),/source design/)
  assert.throws(()=>run('start','prd','P','X',pin),/分流/)
})
