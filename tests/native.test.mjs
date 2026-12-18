import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {spawnSync} from 'node:child_process'
import {destinations,install} from '../install.mjs'
import {build} from '../adapters/build.mjs'
import {cli} from '../plugins/sld/skills/sld/scripts/sld.mjs'

const repo=fileURLToPath(new URL('../',import.meta.url))
const json=f=>JSON.parse(fs.readFileSync(f,'utf8'))
const version=json(path.join(repo,'package.json')).version
const design={fileKey:'TARGET',description:'[SLD:draft] sample'}
const clients={
  claude:['SessionStart','UserPromptSubmit','PreToolUse','PostToolUse','Stop'],
  cursor:['sessionStart','beforeSubmitPrompt','preToolUse','postToolUse','stop'],
  gemini:['SessionStart','BeforeAgent','BeforeTool','AfterTool','AfterAgent']
}
function temp(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'SLD tests 空格 '))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  return dir
}
function run(script,cwd,env,input,args=[]){
  const ret=spawnSync(process.execPath,[script,...args],{
    cwd,encoding:'utf8',env:{...process.env,...env},input:JSON.stringify(input)
  })
  assert.equal(ret.status,0,ret.stderr)
  return input?JSON.parse(ret.stdout):ret.stdout
}

test('tracked distributions match the core and contain only the selected entry points',()=>{
  assert.ok(build(true))
  const market=json(path.join(repo,'.claude-plugin/marketplace.json'))
  assert.equal(market.plugins[0].source,'./plugins/sld-claude')
  assert.equal(json(path.join(repo,'plugins/sld-claude/.claude-plugin/plugin.json')).version,version)
  assert.equal(json(path.join(repo,'gemini-extension.json')).version,version)
  assert.match(fs.readFileSync(path.join(repo,'commands/sld.toml'),'utf8'),/Use SLD.*\{\{args\}\}/)
  const license=f=>fs.readFileSync(path.join(repo,f),'utf8').replace(/\r\n/g,'\n')
  assert.equal(license('plugins/sld-claude/LICENSE'),license('LICENSE'))
})

test('manual skill targets are independent, portable and refuse to overwrite edits',async t=>{
  const cwd=temp(t),dirs=destinations(cwd,{})
  assert.equal(dirs.cursor,path.join(cwd,'.cursor','plugins','local'))
  for(const client of ['copilot','opencode','cline','kiro','qwen','openclaw','devin','windsurf']){
    const {target}=install(client,dirs[client])
    assert.equal(target,path.join(dirs[client],'sld'))
    assert(install(client,dirs[client]).unchanged)
    assert.deepEqual(fs.readdirSync(target).sort(),['.sld-install.json','LICENSE','SKILL.md','memory.md','prd.md','runtime.md','scripts','workflow.md'])
    const entry=path.join(target,'scripts/sld.mjs')
    const {clientEnv}=await import(pathToFileURL(entry))
    assert(clientEnv({}).SLD_HOME.endsWith(path.join('clients',client)))
    assert.equal(clientEnv({SLD_HOME:cwd}).SLD_HOME,cwd)
    assert.match(run(entry,cwd,{SLD_HOME:cwd},null,['help']),/configure/)
    assert.match(run(entry,cwd,{SLD_HOME:cwd},null,['route','prd']),/source prd/)
    assert.match(run(entry,cwd,{SLD_HOME:cwd},null,['route','design']),/source design/)
    fs.appendFileSync(path.join(target,'SKILL.md'),'local')
    assert.throws(()=>install(client,dirs[client]),/未改动/)
  }
  assert.throws(()=>install('unknown',cwd))
  assert.throws(()=>install('cursor',path.join(cwd,'$HOME')))
})

async function setup(client,t){
  const cwd=temp(t),env={SLD_HOME:path.join(cwd,'store')}
  const cursor=client==='cursor',gemini=client==='gemini'
  const dir=cursor?install(client,path.join(cwd,'local')).target:gemini?repo:path.join(repo,'plugins/sld-claude')
  const settings=json(path.join(dir,'hooks/hooks.json')).hooks
  const [start,prompt,pre,post,stop]=clients[client]
  const command=k=>cursor?settings[k][0].command:settings[k][0].hooks[0].command
  const script=path.join(dir,gemini?'adapters':'hooks','native.mjs')
  for(const k of clients[client]){
    const cmd=command(k).replace(/\$\{(CLAUDE_PLUGIN_ROOT|extensionPath)\}/g,dir)
    assert.equal(path.normalize(cmd.match(/^node "(.+)"$/)[1]),path.normalize(script))
  }
  const {dispatch}=await import(pathToFileURL(script))
  const {clientEnv}=await import(pathToFileURL(path.join(dir,'skills/sld/scripts/sld.mjs')))
  assert(clientEnv({}).SLD_HOME.endsWith(path.join('clients',client)))
  const base=cursor?{conversation_id:'one',workspace_roots:[cwd],generation_id:'turn-1'}:
    {session_id:'one',cwd,...(gemini?{}:{prompt_id:'turn-1'})}
  const payload=(hook_event_name,extra={})=>({...base,hook_event_name,...extra})
  const send=(k,extra)=>dispatch(payload(k,extra),env)
  const request=gemini?'Use SLD. Activate the sld skill.':cursor?'/sld sample':'/sld:sld sample'
  const write=cursor?{tool_name:'MCP',tool_input:{server:'Figma',tool:'use_figma',arguments:design},tool_use_id:'id1'}:
    gemini?{tool_name:'use_figma',mcp_context:{server_name:'Figma',tool_name:'use_figma'},tool_input:design}:
    {tool_name:'mcp__plugin_figma_figma__use_figma',tool_input:design,tool_use_id:'id1'}
  const asset={tool_name:cursor?'GenerateImage':'mcp__media__generate_image',tool_input:{}}
  if(!cursor)for(const call of [asset,write])assert(new RegExp(settings[pre][0].matcher).test(call.tool_name))
  const denied=result=>(result.permission||result.decision||result.hookSpecificOutput?.permissionDecision)==='deny'
  const context=cursor?send(start):null
  const begin=run(script,cwd,env,payload(prompt,{prompt:request+' SECRET_PROMPT'}))
  const msg=context?.additional_context||begin.hookSpecificOutput?.additionalContext
  const session=msg?.match(/--session=[a-z]+-[0-9a-f]+/)?.[0]
  assert.ok(session?.startsWith('--session='+client+'-'))
  assert.equal(fs.readdirSync(path.join(env.SLD_HOME,'turns')).length,1)
  const marker=fs.readdirSync(path.join(env.SLD_HOME,'turns'))[0]
  assert.match(fs.readFileSync(path.join(env.SLD_HOME,'turns',marker),'utf8'),/^[a-f0-9]{64}$/)
  assert(denied(run(script,cwd,env,payload(pre,write))))
  const root=path.join(cwd,'demo')
  fs.mkdirSync(root)
  fs.writeFileSync(path.join(root,'AGENTS.md'),'Guidelines')
  fs.writeFileSync(path.join(root,'.plan.json'),JSON.stringify({products:'products',notes:'notes',records:[],
    base:['AGENTS.md'],packs:{assets:[],extend:[],ui:[],review:[],figma:[]}}))
  const task=(...args)=>cli([...args,session],env,cwd,()=>({root,id:'b'.repeat(40),public:true}))
  return {send,task,denied,start,prompt,pre,post,stop,write,asset,gemini,cursor,dir,cwd,env,session}
}

for(const client of Object.keys(clients)){
  test(client+' preserves a PRD decision through skill selection and rejects a design start',async t=>{
    const {send,prompt,post,task,cursor,gemini}=await setup(client,t)
    send(prompt,{prompt:gemini?'Use SLD prd review mockup':'/sld prd review mockup'})
    if(!cursor)send(post,gemini?{tool_name:'activate_skill',tool_input:{name:'sld'},tool_response:{llmContent:'ok'}}:
      {tool_name:'Skill',tool_input:{skill:'sld:sld'},tool_response:{success:true}})
    assert.match(task('route'),/指定 prd/)
    assert.throws(()=>task('start','extend','Demo','TARGET'),/分流/)
    send(prompt,{prompt:'/sld 根据原型出正式 UI'})
    assert.match(task('route'),/source design/)
  })

  test(client+' permits a new request after a prompt without a turn identifier',async t=>{
    const {send,prompt,pre,asset,denied}=await setup(client,t)
    send(prompt,{prompt:'SLD 盲评',prompt_id:undefined,generation_id:undefined})
    assert(denied(send(pre,asset)))
    send(prompt,{prompt:'hello',prompt_id:undefined,generation_id:undefined})
    assert(!denied(send(pre,asset)))
  })

  test(client+' guards explicit requests without capturing unrelated turns or conversations',async t=>{
    const {send,denied,prompt,pre,post,write,asset,cursor,gemini}=await setup(client,t)
    assert(denied(send(pre,asset)))
    assert(!denied(send(pre,{tool_name:'Read'})))
    assert(!denied(send(pre,{...write,session_id:'two',conversation_id:'two'})))
    assert(!denied(send(pre,{tool_name:'mcp__figma__get_screenshot'})))
    send(prompt,{prompt:'regular development'})
    assert(!denied(send(pre,write)))
    if(cursor)send(prompt,{prompt:'design it',attachments:[{file_path:'/plugin/skills/sld/SKILL.md'}]})
    else send(post,gemini?{tool_name:'activate_skill',tool_input:{name:'sld'},tool_response:{llmContent:'ok'}}:
      {tool_name:'Skill',tool_input:{skill:'sld:sld'},tool_response:{success:true}})
    assert(denied(send(pre,asset)))
    send(prompt,{prompt:'SLD 盲评'})
    assert(denied(send(pre,asset)))
  })

  test(client+' requires reading and planning, correlates results and stops only once',async t=>{
    const {send,task,denied,start,pre,post,stop,write,gemini,cursor,dir,cwd,env,session}=await setup(client,t)
    task('route','design')
    const msg=task('start','extend','Demo','TARGET')
    assert(denied(send(pre,write)))
    task('read',msg.match(/read ([0-9a-f]{10})/)[1])
    assert(denied(send(pre,write)))
    task('plan','version','scope','checks')
    assert.match(JSON.stringify(send(start)),/--session=/)
    assert(denied(send(pre,{tool_name:'mcp__figma__use_figma',tool_input:{...design,fileKey:'wrong'}})))
    assert(!denied(send(pre,write)))
    assert(denied(send(pre,write)))
    send(post,{...write,...(cursor?{tool_output:'{"ok":true}'}:{tool_response:gemini?{llmContent:'ok'}:'ok'})})
    const status=run(path.join(dir,'skills/sld/scripts/sld.mjs'),cwd,env,null,['status',session])
    assert.match(status,/v1/)
    assert.doesNotMatch(status,/待核实/)
    assert.match(JSON.stringify(send(stop)),/尚未验收/)
    assert.deepEqual(send(stop),{})
    assert(!denied(send(pre,write)))
    send(gemini?post:cursor?'postToolUseFailure':'PostToolUseFailure',{...write,tool_response:{error:'timeout'}})
    assert.match(task('status'),/待核实/)
    assert(denied(send(pre,write)))
  })
}
