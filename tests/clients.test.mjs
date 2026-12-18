import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {install} from '../install.mjs'
import {apply} from '../adapters/deepseek.mjs'
import {cli} from '../plugins/sld/skills/sld/scripts/sld.mjs'
import {antigravity} from '../plugins/sld/hooks/antigravity.mjs'

const project=fileURLToPath(new URL('../',import.meta.url))
const json=file=>JSON.parse(fs.readFileSync(file,'utf8'))
const sample={fileKey:'TEST',description:'[SLD:draft] sample'}
const draft={name:'call_mcp_tool',id:'d1',args:{
  ServerName:'Figma',ToolName:'use_figma',Arguments:JSON.stringify(sample)
}}

function temp(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'sld clients '))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  return root
}
function workspace(t){
  const root=temp(t),env={SLD_HOME:path.join(root,'state')}
  const book=path.join(root,'book')
  fs.mkdirSync(book)
  fs.writeFileSync(path.join(book,'AGENTS.md'),'Demo check')
  fs.writeFileSync(path.join(book,'.plan.json'),JSON.stringify({
    base:['AGENTS.md'],products:'products',notes:'notes',records:[],extras:{},
    packs:{extend:[],figma:[],ui:[],assets:[],review:[]}
  }))
  function task(msg){
    const session=msg.match(/--session=[a-z0-9-]+/)?.[0]
    assert.ok(session)
    return (...args)=>cli([...args,session],env,root,()=>({root:book,id:'a'.repeat(40),public:true}))
  }
  return {root,env,task}
}

test('native installer is repeatable, refuses edited content and installs no knowledge',t=>{
  const root=temp(t)
  const installed=install('agy',path.join(root,'plugins'))
  const dir=installed.target
  const version=json(path.join(project,'package.json')).version
  assert.equal(json(path.join(dir,'plugin.json')).version,version)
  assert.equal(json(path.join(project,'plugins/sld/plugin.json')).version,version)
  assert(install('agy',path.join(root,'plugins')).unchanged)
  const settings=json(path.join(dir,'hooks.json'))['sld-design']
  assert.equal(Object.keys(settings).length,5)
  const pattern=new RegExp(settings.PreToolUse[0].matcher)
  for(const name of ['mcp__provider__create_image','call_mcp_tool','mcp_Figma_use_figma','generate_image'])assert(pattern.test(name))
  const cmd=settings.PreToolUse[0].hooks[0].command
  const payload={hookEventName:'PreToolUse',conversationId:'demo',cwd:root,lastUserInput:'/sld demo',toolCall:draft}
  const r=spawnSync(process.execPath,[cmd.slice(5)],{cwd:dir,encoding:'utf8',input:JSON.stringify(payload),env:{...process.env,SLD_HOME:root}})
  assert.equal(r.status,0,r.stderr)
  assert.equal(JSON.parse(r.stdout).decision,'deny')
  const file=path.join(dir,'plugin.json')
  fs.appendFileSync(file,' ')
  assert.throws(()=>install('agy',path.join(root,'plugins')),/未改动/)
  assert.equal(fs.readFileSync(file,'utf8').at(-1),' ')
  const separate=install('dsh-skill',path.join(root,'skills'))
  assert.deepEqual(fs.readdirSync(separate.target).sort(),['.sld-install.json','LICENSE','SKILL.md','memory.md','prd.md','runtime.md','scripts','workflow.md'])
  for(const manifest of [path.join(project,'package.json'),path.join(project,'plugins/sld/plugin.json'),path.join(dir,'plugin.json')]){
    assert.equal(json(manifest).license,'GPL-3.0-only')
  }
  const license=fs.readFileSync(path.join(project,'LICENSE'),'utf8')
  for(const pkg of [path.join(project,'plugins/sld'),dir,separate.target]){
    assert.equal(fs.readFileSync(path.join(pkg,'LICENSE'),'utf8'),license)
  }
  assert.deepEqual(fs.readdirSync(path.join(separate.target,'scripts')).sort(),['memory.mjs','router.mjs','sld.mjs','source.mjs','sync.mjs'])
  assert.throws(()=>install('agy',path.join(root,'skills')))
})

test('Antigravity translates direct and lazy MCP tools and stops once after a write',t=>{
  const {root,env,task}=workspace(t)
  function agy(hookEventName,overrides={}){
    return antigravity({hookEventName,conversationId:'conv',cwd:root,lastUserInput:'/sld demo',...overrides},env)
  }
  const ctx=agy('PreInvocation',{invocationNum:0}).injectSteps[0].systemMessage.systemMessage
  assert.deepEqual(agy('PreInvocation',{invocationNum:1}),{})
  assert.deepEqual(agy('PreToolUse',{toolCall:draft,lastUserInput:'other task'}),{})
  assert.equal(agy('PreToolUse',{toolCall:{name:'generate_image'}}).decision,'deny')
  assert.equal(agy('PreToolUse',{toolCall:{name:'mcp_figma_generate_diagram'}}).decision,'deny')
  for(const code of ['node.rescale(2)','Object.assign(node,{visible:false})']){
    const toolCall={name:'mcp_figma_use_figma',args:{...sample,description:'[SLD:read] inspect',code}}
    assert.equal(agy('PreToolUse',{toolCall,lastUserInput:'用SLD设计新资产'}).decision,'deny')
  }
  const run=task(ctx)
  assert.match(agy('PreInvocation',{lastUserInput:'/sld 需求原型'}).injectSteps[0].systemMessage.systemMessage,/source prd/)
  assert.match(run('route'),/source prd/)
  run('route','design')
  const msg=run('start','extend','Demo','TEST')
  assert.equal(agy('PreToolUse',{toolCall:draft}).decision,'deny')
  run('read',msg.match(/read ([0-9a-f]{10})/)[1])
  run('plan','demo','scope','checks')
  assert.equal(agy('PreToolUse',{toolCall:{name:'mcp_figma_use_figma',args:{...sample,fileKey:'other'}}}).decision,'deny')
  assert.deepEqual(agy('PreToolUse',{toolCall:draft}),{})
  agy('PostToolUse',{toolCall:draft,result:'ok'})
  assert.match(run('status'),/v1/)
  assert.doesNotMatch(run('status'),/待核实/)
  assert.equal(agy('Stop',{fullyIdle:true}).decision,'continue')
  assert.deepEqual(agy('Stop',{fullyIdle:true}),{})
  assert.equal(agy('PreToolUse',{toolCall:{name:'generate_image'}}).decision,'deny')
})

function harness(t){
  const {root,env,task}=workspace(t)
  const old=process.env.SLD_HOME
  process.env.SLD_HOME=env.SLD_HOME
  t.after(()=>{if(old===undefined)delete process.env.SLD_HOME;else process.env.SLD_HOME=old})
  const events={},notices=[]
  const agent={session:{header:{id:'sample'}},steer:x=>notices.push(x)}
  let skill
  apply({skills:{register:x=>{skill=x}},workingDirectory:{async ensure(){return root}},on:(k,f)=>events[k]=f})
  assert.equal(skill.name,'sld')
  assert.match(skill.content,/scripts\/sld.mjs/)
  assert(fs.existsSync(path.join(skill.resourceBase.path,'scripts','sld.mjs')))
  const exec={agent,callId:'a',name:'mcp__figma__use_figma',arguments:sample}
  const step=(prompt,turn=1)=>events['agent/pre-step']({agent,turn,messages:[{content:[{type:'text',text:prompt}]}]},async()=>({kind:'enter',messages:[]}))
  const pre=(kind='allow',fields={})=>events['tools/pre-execute']({...exec,...fields},async()=>({kind}))
  const post=(result,fields={})=>events['tools/post-execute']({...exec,...fields},result,async()=>({kind:'accept'}))
  const stop=()=>events['agent/turn-stopping']({agent})
  return {task,step,pre,post,stop,notices}
}

test('DSH keeps native consent and target checks, including an ask decision',async t=>{
  const {task,step,pre,post,stop,notices}=harness(t)
  assert.equal((await pre()).kind,'allow')
  const result=await step('请用 SLD 设计设置页')
  const run=task(result.messages.at(-1).content[0].text)
  assert.equal((await pre('ask')).kind,'deny')
  assert.equal((await pre('allow',{name:'image_gen'})).kind,'deny')
  const msg=run('start','extend','Demo','TEST')
  assert.equal((await pre()).kind,'deny')
  run('read',msg.match(/read ([0-9a-f]{10})/)[1])
  run('plan','demo','scope','checks')
  assert.equal((await pre('allow',{arguments:{...sample,fileKey:'other'}})).kind,'deny')
  assert.equal((await pre('deny')).kind,'deny')
  assert.equal((await pre('cancel')).kind,'cancel')
  assert.match(run('status'),/v0/)
  assert.equal((await pre('ask')).kind,'ask')
  await post({content:[{type:'text',text:'ok'}]})
  assert.match(run('status'),/v1/)
  await stop()
  await stop()
  assert.equal(notices.length,1)
})

test('DSH blind review does not preload docs, native skill selection sets the session',async t=>{
  const {step,pre,post}=harness(t)
  assert.equal((await step('/sld 盲评')).messages.length,0)
  assert.equal((await pre()).kind,'deny')
  await step('another task',2)
  assert.equal((await pre()).kind,'allow')
  const selected=await post({isError:false},{name:'skill',arguments:{name:'sld'}})
  assert.match(selected.additionalContexts[0].content[0].text,/--session=dsh-/)
  assert.equal((await pre()).kind,'deny')
})

test('DSH keeps a PRD prompt after loading the native skill',async t=>{
  const {task,step,post}=harness(t)
  const result=await step('请用 SLD 根据设计稿反推需求文档')
  const run=task(result.messages.at(-1).content[0].text)
  await post({isError:false},{name:'skill',arguments:{name:'sld'}})
  assert.match(run('route'),/source prd/)
})
