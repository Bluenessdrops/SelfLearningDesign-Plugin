import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {fileURLToPath} from 'node:url'
import {cli,hook} from '../plugins/sld/skills/sld/scripts/sld.mjs'
import {home,safePath,profile,selectSource,accessDenied,describe} from '../plugins/sld/skills/sld/scripts/source.mjs'

function fixture(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'sld-test-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const env={SLD_HOME:path.join(root,'user')}
  const event={session_id:'demo',cwd:root,turn_id:'t1'}
  const run=(hook_event_name,props)=>hook({...event,hook_event_name,...props},env)
  return {env,root,run}
}

test('fresh installs only request the public repository and never write a profile',t=>{
  const {env,root}=fixture(t)
  const seen=[]
  const src=selectSource(env,profile(env),undefined,(_,p)=>{seen.push(p);return {id:'a'.repeat(40)}})
  assert.deepEqual(seen,[{repository:'Bluenessdrops/SelfLearningDesign'}])
  assert.match(describe(src),/公开库 .*--pin=public:/s)
  assert.deepEqual(fs.readdirSync(root),[])
})

test('access failure discards the configured plan and stays public for the whole task',t=>{
  const {env}=fixture(t)
  const configured={repository:'example/team',plan:{base:['team-only.md']}}
  const id='a'.repeat(40)
  const denied=Object.assign(new Error('denied'),{code:'SLD_ACCESS'})
  const seen=[]
  const src=selectSource(env,configured,undefined,(_,p)=>{
    seen.push(p)
    if(p===configured)throw denied
    return {id,root:'public-snapshot'}
  })
  assert.deepEqual(seen,[configured,{repository:'Bluenessdrops/SelfLearningDesign'}])
  assert.equal(src.fallback,true)
  const text=describe(src)
  assert(!text.includes('example/team'))
  const pin=text.split('--pin=')[1]
  const resumed=selectSource(env,configured,pin,(_,p,commit)=>{
    assert.deepEqual(p,{repository:'Bluenessdrops/SelfLearningDesign'})
    assert.equal(commit,id)
    return {id}
  })
  assert(resumed.public)
  const fresh=selectSource(env,configured,undefined,(_,p)=>{
    assert.equal(p,configured)
    return {id}
  })
  assert(!fresh.public)
})

test('locked sources, explicit opt-out and unrelated failures cannot switch',()=>{
  const p={repository:'example/team'}
  for(const [config,pin,code] of [
    [p,'b'.repeat(40),'SLD_ACCESS'],[{...p,publicFallback:false},undefined,'SLD_ACCESS'],
    [p,undefined,'ENETUNREACH'],[p,undefined,'BAD_PLAN'],
    [{repository:'Bluenessdrops/SelfLearningDesign'},undefined,'SLD_ACCESS']
  ]){
    const error=Object.assign(new Error('test'),{code})
    let calls=0
    assert.throws(()=>selectSource({},config,pin,()=>{calls++;throw error}),e=>e===error)
    assert.equal(calls,1)
  }
  assert.throws(()=>selectSource({},p,'public:bad'),/无效版本/)
  assert.throws(()=>selectSource({},{...p,publicFallback:false},'public:'+'b'.repeat(40)),/只允许/)
  assert(accessDenied('fatal: unable to get password from user'))
  assert(accessDenied("fatal: could not read Username for 'https://github.com': terminal prompts disabled"))
  assert(accessDenied('remote: Repository not found.'))
  assert(!accessDenied('Could not resolve host: github.com'))
  assert(!accessDenied('SSL certificate problem'))
})

test('no bundled knowledge',()=>{
  const plugin=fileURLToPath(new URL('../plugins/sld/',import.meta.url))
  function list(dir){
    return fs.readdirSync(dir,{withFileTypes:true}).flatMap(x=>{
      const f=path.join(dir,x.name)
      assert(!x.isSymbolicLink())
      return x.isDirectory()?list(f):[path.relative(plugin,f).split(path.sep).join('/')]
    })
  }
  assert.deepEqual(list(plugin).sort(),[
    'LICENSE','hooks/hooks.json','hooks/sld.mjs','hooks/monitor.mjs','hooks/antigravity.mjs','plugin.json','skills/sld/SKILL.md',
    'skills/sld/agents/openai.yaml','skills/sld/scripts/sld.mjs',
    'skills/sld/scripts/source.mjs','skills/sld/memory.md','skills/sld/runtime.md','skills/sld/scripts/memory.mjs','skills/sld/scripts/router.mjs','skills/sld/prd.md','skills/sld/workflow.md'
  ].sort())
})

test('credentials, arbitrary URLs and unsafe paths are rejected',t=>{
  const {env,root}=fixture(t)
  for(const s of ['https://example.org/a/b','token@github.com/a/b','x/../y','a/b?secret','file:///tmp','x/..']){
    assert.throws(()=>cli(['configure',s],env,root),/OWNER\/REPO/)
  }
  for(const p of ['../bad','D:/absolute','a\\b','/file','A/.git/HEAD','a/NUL.txt','a/b.','a//x']){
    assert.throws(()=>safePath(p))
  }
  assert.equal(safePath('docs/guide.md'),'docs/guide.md')
  assert.throws(()=>home({SLD_HOME:'relative'}))
  assert.deepEqual(fs.readdirSync(root),[])
})

test('explicit request blocks early writes, leaving unrelated work alone',t=>{
  const {run,env,root}=fixture(t)
  fs.mkdirSync(env.SLD_HOME)
  fs.writeFileSync(path.join(env.SLD_HOME,'profile.json'),'{}')
  const draft={tool_name:'mcp__figma__use_figma',tool_input:{description:'[SLD:draft] example'}}
  assert.deepEqual(run('UserPromptSubmit',{prompt:'hello'}),{})
  assert.deepEqual(run('PreToolUse',draft),{})
  const r=run('UserPromptSubmit',{prompt:'$sld:sld design'})
  assert.match(r.hookSpecificOutput.additionalContext,/source design/)
  assert.throws(()=>cli(['source','design','--session=demo'],env,root),/配置无效/)
  for(const tool of [draft,{tool_name:'image_gen__imagegen'}]){
    assert.equal(run('PreToolUse',tool).hookSpecificOutput.permissionDecision,'deny')
  }
  assert.deepEqual(run('PreToolUse',{tool_name:'mcp__figma__get_screenshot'}),{})
  assert.deepEqual(run('PreToolUse',{...draft,turn_id:'t2'}),{})
})

test('an existing configuration is preserved',t=>{
  const {env,root}=fixture(t)
  fs.mkdirSync(env.SLD_HOME)
  const profile=path.join(env.SLD_HOME,'profile.json')
  fs.writeFileSync(profile,'{}')
  assert.throws(()=>cli(['configure','example/docs'],env,root),/已有配置/)
  assert.equal(fs.readFileSync(profile,'utf8'),'{}')
})
