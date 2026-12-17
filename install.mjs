// Offline installer for native Antigravity and the optional skill-only Harness path.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {fileURLToPath} from 'node:url'
import {randomUUID,createHash} from 'node:crypto'

const base=path.dirname(fileURLToPath(import.meta.url))
const source=path.join(base,'plugins','sld')
const read=p=>fs.readFileSync(p,'utf8')
const plugin=JSON.parse(read(path.join(source,'plugin.json')))
const marker='.sld-install.json'
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
const docs=['SKILL.md','workflow.md','scripts/source.mjs','scripts/sld.mjs']
const fail=message=>{throw new Error(message)}

function contents(client){
  const result=new Map()
  const add=(name,file)=>result.set(name,fs.readFileSync(file))
  add('LICENSE',path.join(source,'LICENSE'))
  for(const f of docs)add((client==='agy'?'skills/sld/':'')+f,path.join(source,'skills','sld',f))
  if(client==='agy'){
    add('hooks.json',path.join(base,'adapters','antigravity','hooks.json'))
    add('hooks/antigravity.mjs',path.join(source,'hooks','antigravity.mjs'))
    const {name,version,author,repository,license}=plugin
    result.set('plugin.json',Buffer.from(JSON.stringify({
      $schema:'https://antigravity.google/schemas/v1/plugin.json',
      name,version,author,repository,license,displayName:'SLD · SelfLearningDesign',
      description:'按任务读取设计规范并核对制作和验收证据。'
    },null,2)+'\n'))
  }
  return result
}

function existing(target,client){
  const check=fs.lstatSync(target,{throwIfNoEntry:false})
  if(!check)return null
  const refuse=()=>fail('已有同名文件、链接或手动修改。请先核对，原文件未改动。')
  if(!check.isDirectory()||check.isSymbolicLink())refuse()
  const inventory={}
  function visit(folder){
    for(const e of fs.readdirSync(folder,{withFileTypes:true})){
      const f=path.join(folder,e.name)
      const name=path.relative(target,f).split(path.sep).join('/')
      if(e.isSymbolicLink())refuse()
      if(e.isDirectory())visit(f)
      else if(!e.isFile())refuse()
      else if(name!==marker)inventory[name]=digest(fs.readFileSync(f))
    }
  }
  visit(target)
  const m=path.join(target,marker)
  if(!fs.existsSync(m))refuse()
  const prev=JSON.parse(read(m))
  if(prev.client!==client||!prev.files||Object.keys(prev.files).length!==Object.keys(inventory).length||
     Object.entries(inventory).some(([n,h])=>prev.files[n]!==h))refuse()
  return prev
}

export function install(client,destination){
  if(!['agy','dsh-skill'].includes(client))fail('用法 node install.mjs agy 或 node install.mjs dsh-skill。可选参数 --output <新建的上级目录>。')
  const parent=destination?path.resolve(destination):client==='agy'
    ?path.join(os.homedir(),'.gemini','config','plugins')
    :path.join(process.env.DSH_HOME||path.join(os.homedir(),'.dsh'),'skills')
  const target=path.join(parent,'sld')
  const files=contents(client)
  const inventory=Object.fromEntries([...files].map(([n,b])=>[n,digest(b)]))
  const prev=existing(target,client)
  if(prev&&prev.version===plugin.version&&JSON.stringify(prev.files)===JSON.stringify(inventory))
    return {target,version:prev.version,unchanged:true}
  // Stage next to the plugins directory, so partial installs and backups are never discovered.
  const id=randomUUID()
  const stage=path.join(parent,'..','.sld-stage-'+id)
  const backup=path.join(parent,'..','.sld-backup-'+id)
  fs.mkdirSync(parent,{recursive:true})
  fs.mkdirSync(stage)
  for(const [name,data] of files){
    const f=path.join(stage,name)
    fs.mkdirSync(path.dirname(f),{recursive:true})
    fs.writeFileSync(f,data,{flag:'wx'})
  }
  fs.writeFileSync(path.join(stage,marker),JSON.stringify({client,version:plugin.version,files:inventory})+'\n',{flag:'wx'})
  if(prev)fs.renameSync(target,backup)
  try{fs.renameSync(stage,target)}
  catch(error){
    if(prev&&!fs.existsSync(target))fs.renameSync(backup,target)
    throw error
  }
  return {target,version:plugin.version,backup:prev?backup:undefined}
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    const [target,...args]=process.argv.slice(2)
    if(args.length&&(args.length!==2||args[0]!=='--output'||!args[1]))fail('可选参数为 --output <上级目录>。')
    const result=install(target,args[1])
    console.log(JSON.stringify(result,null,2))
    console.log(args.length?'已生成本地目录。':target==='agy'?'请在 Antigravity 中检查插件和钩子，再开新会话。':'仅安装了技能。请手动执行阅读与验收流程。')
  }catch(e){console.error('SLD · '+e.message);process.exitCode=1}
}
