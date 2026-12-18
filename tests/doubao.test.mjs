import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {spawnSync} from 'node:child_process'
import {packageFiles,writeProject} from '../adapters/doubao.mjs'

function setup(t){
  const parent=fs.mkdtempSync(path.join(os.tmpdir(),'sld db test '))
  t.after(()=>fs.rmSync(parent,{force:true,recursive:true}))
  function library(prd){
    const root=path.join(parent,prd?'prd':'design')
    fs.mkdirSync(path.join(root,'references'),{recursive:true})
    if(!prd){
      fs.mkdirSync(path.join(root,'设计规范'))
      fs.writeFileSync(path.join(root,'设计规范','跨平台项目交接规范.md'),'Design handoff')
    }
    const key=prd?'SKILL.md':'AGENTS.md'
    fs.writeFileSync(path.join(root,key),'[guide](references/example.md)')
    fs.writeFileSync(path.join(root,'README.md'),'[entry]('+key+')')
    fs.writeFileSync(path.join(root,'references','example.md'),'Local guide')
    fs.writeFileSync(path.join(root,'LICENSE'),'sample license')
    for(const f of ['.plan.json','profile.json','state.json','script.js','raw.png'])
      fs.writeFileSync(path.join(root,f),'NEVER_INCLUDE')
    return {public:true,root,id:'1'.repeat(40),prd,repository:prd?'demo/prd':'demo/design'}
  }
  return {parent,src:{prd:library(true),design:library(false)}}
}

test('Doubao exports one isolated personal skill, preserves both entry points, excludes local settings',t=>{
  const {parent,src}=setup(t)
  const files=packageFiles(src)
  const plugin=JSON.parse(files.get('plugin.json'))
  assert.equal(plugin.name,'sld')
  assert.equal(plugin.version,JSON.parse(fs.readFileSync(new URL('../package.json',import.meta.url))).version)
  assert.deepEqual(JSON.parse(files.get('project.json')),{publicationType:'PERSONAL',resourceType:'plugin'})
  assert(plugin.extensions['com.doubao'].displayName.zh)
  assert.deepEqual([...files.keys()].filter(f=>f.endsWith('SKILL.md')),['skills/sld/SKILL.md'])
  const skill=String(files.get('skills/sld/SKILL.md'))
  assert.match(skill,/^---\nname: sld\ndescription: .{1,300}\nmetadata:\n  display_name: .+\n  display_description: .+\n---/)
  for(const mode of ['prd','design']){
    const ref='references/'+mode+'/'
    assert(skill.includes(ref+'entry.md'))
    assert.equal(String(files.get('skills/sld/'+ref+'README.md')),'[entry](entry.md)')
    assert(files.has('skills/sld/'+ref+'LICENSE'))
  }
  for(const bytes of files.values())assert(!bytes.includes('NEVER_INCLUDE'))
  const {target}=writeProject(parent,files)
  const run=obj=>spawnSync(process.execPath,[path.join(target,'skills/sld/scripts/route.mjs')],{input:JSON.stringify(obj),encoding:'utf8'})
  for(const [prompt,mode,previous] of [
    ['请用 SLD 调整需求板的配色','prd'],['根据原型出正式 UI','design'],['根据设计稿反推需求','prd'],
    ['继续调整配色','prd','prd'],['帮我画一个登录页','ask'],['用 SLD design 输入是原型','design']
  ])assert.equal(JSON.parse(run({prompt,previous}).stdout).mode,mode)
  assert.equal(run({}).status,1)
})

test('Doubao refuses private snapshots, mismatched entries, cross-library links and incomplete guides',t=>{
  const {src}=setup(t)
  assert.throws(()=>packageFiles({...src,prd:{...src.prd,public:false}}),/公开库/)
  assert.throws(()=>packageFiles({...src,prd:src.design}),/公开库/)
  for(const link of ['../design/entry.md','missing.md']){
    fs.writeFileSync(path.join(src.prd.root,'SKILL.md'),'[bad]('+link+')')
    assert.throws(()=>packageFiles(src),/跨库/)
  }
})

test('Doubao upgrades retain local project identity, back up previous files and reject untracked edits',t=>{
  const {parent,src}=setup(t)
  const {target}=writeProject(parent,packageFiles(src))
  const config=path.join(target,'project.json')
  const bound={...JSON.parse(fs.readFileSync(config)),resourceId:'example'}
  fs.writeFileSync(config,JSON.stringify(bound))
  fs.mkdirSync(path.join(target,'.dbx'))
  fs.writeFileSync(path.join(target,'.dbx','example'),'local')
  assert(writeProject(parent,packageFiles(src)).unchanged)
  src.prd.id='2'.repeat(40)
  const {backup}=writeProject(parent,packageFiles(src))
  assert(fs.existsSync(path.join(backup,'plugin.json')))
  assert.deepEqual(JSON.parse(fs.readFileSync(config)),bound)
  assert.equal(fs.readFileSync(path.join(target,'.dbx','example'),'utf8'),'local')
  fs.writeFileSync(path.join(target,'custom.md'),'unmanaged')
  assert.throws(()=>writeProject(parent,packageFiles(src)),/手动改动/)
  assert.equal(fs.readFileSync(path.join(target,'custom.md'),'utf8'),'unmanaged')
})
