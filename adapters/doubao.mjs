// Export an isolated personal dbx project. Never look up the workstation's SLD profile.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {resolveSource,profile,safePath} from '../plugins/sld/skills/sld/scripts/source.mjs'

const repo=fileURLToPath(new URL('../',import.meta.url))
const read=name=>fs.readFileSync(path.join(repo,name),'utf8').replace(/\r\n/g,'\n')
const {name,version,$schema}=JSON.parse(read('plugins/sld/plugin.json'))
const prefix='skills/sld/'
const record=prefix+'references/versions.json'
const json=data=>JSON.stringify(data,null,2)+'\n'
const check=(ok,why)=>{if(!ok)throw new Error(why)}
const stat=f=>fs.lstatSync(f,{throwIfNoEntry:false})
function walk(root,visit,base=''){
  for(const entry of fs.readdirSync(path.join(root,base),{withFileTypes:true})){
    const key=base+entry.name
    check(entry.isFile()||entry.isDirectory(),'拒绝链接或特殊文件。')
    if(entry.isDirectory())walk(root,visit,key+'/')
    else visit(key,fs.readFileSync(path.join(root,key)))
  }
}
function contentDigest(files){
  const h=createHash('sha256')
  for(const key of [...files.keys()].sort()){
    if(key!==record&&key!=='project.json'&&!key.startsWith('.dbx/')){
      h.update(key+'\0').update(createHash('sha256').update(files.get(key)).digest())
    }
  }
  return h.digest('hex')
}
function bundleLibrary(files,mode,src){
  check(src.public===true&&!src.fallback&&!!src.prd===(mode==='prd')&&/^[a-f0-9]{40}$/.test(src.id),
    '仅打包已核实的公开库。')
  const entry=mode==='prd'?'SKILL.md':'AGENTS.md'
  const base=prefix+'references/'+mode+'/'
  walk(src.root,(key,bytes)=>{
    if(key==='.plan.json')return
    safePath(key)
    if(mode==='prd'&&!/^(SKILL\.md|README\.md|references\/.+\.md|LICENSE)$/.test(key))return
    if(mode==='design'&&!/\.md$|(^|\/)LICENSE$|^设计知识库\/外部参考\/UI-UX-Pro-Max\/.*\.(csv|json)$/.test(key))return
    if(key===entry)key='entry.md'
    check(!/(^|\/)(SKILL|AGENTS)\.md$/i.test(key)&&!files.has(base+key),'资料中存在额外技能或重复入口。')
    if(key.endsWith('.md')){
      // Keep relative links working without exposing a second discoverable skill.
      const text=bytes.toString('utf8').replaceAll(entry,'entry.md')
      bytes=Buffer.from(text)
    }
    files.set(base+key,bytes)
  })
  check(files.has(base+'entry.md')&&files.has(base+'LICENSE'),'公开资料缺少入口或许可证。')
}
function validate(files){
  check(files.size<=1024,'豆包包内文件数超限。')
  let total=0
  for(const [key,buf] of files){
    total+=buf.length
    check(buf.length<=2_000_000&&total<=15_000_000,'豆包资料包过大，停止生成。')
    if(!key.endsWith('.md'))continue
    const text=buf.toString('utf8').replace(/^\x60{3}[\s\S]*?^\x60{3}/gm,'').replace(/\x60[^\n\x60]*\x60/g,'')
    for(const [,link] of text.matchAll(/\]\(([^)]+)\)/g)){
      if(/^(?:https?:|#|mailto:)/i.test(link))continue
      const target=path.posix.join(path.posix.dirname(key),decodeURIComponent(link.split('#')[0]))
      const library=key.match(/^skills\/sld\/references\/(prd|design)\//)?.[0]
      check(target.startsWith(library||prefix)&&(files.has(target)||[...files.keys()].some(f=>f.startsWith(target.replace(/\/?$/,'/')))),
        '资料链接缺失或跨库 '+key+' → '+target)
    }
  }
}
export function packageFiles(snapshots){
  const files=new Map()
  const put=(k,v)=>files.set(k,Buffer.from(v))
  put('project.json',json({publicationType:'PERSONAL',resourceType:'plugin'}))
  put('plugin.json',json({$schema,name,version,description:'SLD 按交付物选择需求原型或正式 UI 流程。',
    extensions:{'com.doubao':{
      displayName:{zh:'SLD 需求与设计',en:'SLD Requirements and Design'},
      displayDescription:{zh:'梳理需求、绘制原型或设计界面，按任务选读独立的公开资料。',en:'Choose requirements, annotated prototypes or UI design with separate public guides.'}
    }}}))
  put('LICENSE',read('LICENSE'))
  put(prefix+'SKILL.md',read('adapters/doubao/entry.md'))
  put(prefix+'scripts/route.mjs',read('adapters/doubao/route.mjs'))
  put(prefix+'scripts/router.mjs',read('plugins/sld/skills/sld/scripts/router.mjs'))
  const sources={}
  for(const mode of ['prd','design']){
    const src=snapshots[mode]
    bundleLibrary(files,mode,src)
    sources[mode]={repository:src.repository,commit:src.id}
  }
  put(record,json({version,sources,contentHash:contentDigest(files),
    changes:'SLD package · 2026-12-18 · Public entry files renamed to entry.md and internal references adjusted. See each library license.'}))
  validate(files)
  return files
}

export function writeProject(parent,files){
  fs.mkdirSync(parent,{recursive:true})
  parent=fs.realpathSync(parent)
  const target=path.join(parent,'sld-doubao')
  const previous=stat(target)
  let backup
  if(previous){
    check(previous.isDirectory()&&!previous.isSymbolicLink(),'目标必须是独立的豆包工程目录。')
    const old=new Map()
    walk(target,(k,b)=>old.set(k,b))
    const meta=JSON.parse(old.get(record)?.toString()||'{}')
    const config=JSON.parse(old.get('project.json')?.toString()||'{}')
    check(config.publicationType==='PERSONAL'&&config.resourceType==='plugin'&&meta.contentHash===contentDigest(old),
      '已有目录、绑定类型不同或存在手动改动。请在空目录重新生成并核对。')
    if(files.get(record).equals(old.get(record)))return {target,version,unchanged:true}
    // Preserve account-specific binding and sync metadata locally, never in a fresh export.
    for(const [k,b] of old)if(k==='project.json'||k.startsWith('.dbx/'))files.set(k,b)
  }
  const stage=fs.mkdtempSync(path.join(parent,'.sld-db-'))
  try{
    for(const [k,b] of files){
      const dest=path.join(stage,k)
      fs.mkdirSync(path.dirname(dest),{recursive:true})
      fs.writeFileSync(dest,b,{flag:'wx',mode:0o600})
    }
    if(previous){
      backup=stage+'-previous'
      fs.renameSync(target,backup)
    }
    try{fs.renameSync(stage,target)}
    catch(error){if(backup&&!stat(target))fs.renameSync(backup,target);throw error}
  }finally{if(stat(stage))fs.rmSync(stage,{recursive:true,force:true})}
  return {target,version,backup}
}

export function exportDoubao(parent=process.cwd()){
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'sld-db-'))
  try{
    const env={SLD_HOME:temp}
    const snapshots={}
    for(const mode of ['prd','design']){
      const {repository}=profile(env,mode)
      snapshots[mode]={...resolveSource(env,undefined,mode),repository}
    }
    return writeProject(parent,packageFiles(snapshots))
  }finally{fs.rmSync(temp,{recursive:true,force:true})}
}
