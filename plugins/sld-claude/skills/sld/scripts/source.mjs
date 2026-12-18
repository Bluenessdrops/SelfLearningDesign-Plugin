import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {randomUUID,createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'

const assert=(v,why)=>{if(!v)throw new Error(why)}
const read=p=>fs.readFileSync(p,'utf8')
const sha=/^[a-f0-9]{40}$/
const digest=x=>createHash('sha256').update(x).digest('hex')
const validName=/^[a-z0-9](?:[a-z0-9-]{0,38})\/[a-z0-9_][a-z0-9_.-]{0,99}$/i
const publicRepo='Bluenessdrops/SelfLearningDesign'
const publicPrd='Bluenessdrops/PRD-VisualizedSkills-Public'
const publicProfile=Object.freeze({repository:publicRepo})
const isPublic=p=>p.repository.toLowerCase()===(p.prd?publicPrd:publicRepo).toLowerCase()
const entry=p=>p.prd?'SKILL.md':'AGENTS.md'

// Only links from the public repository's AGENTS.md. Its own plan takes precedence.
const publicPlan={
  products:'设计档案/产品',records:['产品档案.md','当前交接.md'],
  base:['设计档案/协作偏好.md','设计档案/产品索引.md'],
  packs:{
    concept:['设计规范/UI产品定调指南.md','设计理论/UI美感理论.md'],
    extend:['设计规范/UI设计一致性与延展规范.md'],
    platform:['设计规范/UI设计一致性与延展规范.md'],
    ui:['设计规范/UI基础设计检查.md'],
    figma:['平台/Figma执行与复核.md'],
    component:['设计规范/设计变量与Token规范.md','设计规范/项目专属设计规范生成指南.md'],
    assets:['设计规范/素材复用与资产管理规范.md','设计规范/平面素材生成与应用规范.md'],
    interaction:['设计理论/UI交互设计理论.md'],
    review:['设计规范/设计自省与批判性评审规范.md','设计规范/UI交付验收规范.md']
  }
}

export function home(env){
  const base=env.SLD_HOME||(process.platform==='win32'
    ?path.join(os.homedir(),'Documents','Codex','SLD-User')
    :path.join(os.homedir(),'.local','share','selflearningdesign'))
  assert(path.isAbsolute(base),'SLD_HOME 必须为用户私有目录的绝对路径。')
  return path.resolve(base)
}
export function profile(env,mode='design'){
  assert(['design','prd'].includes(mode),'请选择 prd 或 design。')
  const file=path.join(home(env),mode==='prd'?'prd.json':'profile.json')
  if(!fs.existsSync(file))return mode==='prd'?{repository:publicPrd,prd:true}:publicProfile
  const p=JSON.parse(read(file))
  assert(typeof p.repository==='string'&&validName.test(p.repository),'知识库配置无效。请用 OWNER/REPO 格式，不要提供凭据。')
  if(mode==='prd')return {repository:p.repository,prd:true}
  assert(!p.prd,'设计配置不能使用 PRD 模式。')
  return p
}
function mkdir(p){ fs.mkdirSync(p,{recursive:true,mode:0o700}) }
function storage(env,p){
  // A change to the selected source or the private reading plan creates a new cache namespace.
  const key=p.prd?['prd',p]:isPublic(p)?[p,publicPlan]:p
  return path.join(home(env),'sources',digest(JSON.stringify(key)))
}
export function configure(env,repository,mode='design'){
  assert(['design','prd'].includes(mode),'请选择 prd 或 design。')
  assert(typeof repository==='string'&&validName.test(repository),'请提供 GitHub 的 OWNER/REPO，不能填写 URL 或访问令牌。')
  const dir=home(env)
  mkdir(dir)
  const file=path.join(dir,mode==='prd'?'prd.json':'profile.json')
  assert(!fs.existsSync(file),'已有配置。修改前请先核实 '+file+'。')
  const p={repository}
  const checked=selectSource(env,mode==='prd'?{...p,prd:true}:p)
  if(checked.fallback)return '指定仓库无法访问，未保存配置。\n'+describe(checked)
  fs.writeFileSync(file,JSON.stringify(p,null,2)+'\n',{flag:'wx',mode:0o600})
  return describe(checked)
}
export function accessDenied(message){
  return /authentication failed|repository not found|unable to get password from user|could not read (username|password).*terminal prompts disabled|requested URL returned error: (401|403|404)\b|access denied|permission to .* denied/i.test(message)
}
function git(cwd,args,input,anonymous=false){
  const env={...process.env,LC_ALL:'C',GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'never',GIT_OPTIONAL_LOCKS:'0'}
  for(const k of ['GIT_DIR','GIT_WORK_TREE','GIT_INDEX_FILE','GIT_OBJECT_DIRECTORY','GIT_ALTERNATE_OBJECT_DIRECTORIES','GIT_COMMON_DIR','GIT_ASKPASS','SSH_ASKPASS'])delete env[k]
  const auth=anonymous?['-c','credential.helper=','-c','http.extraHeader=']:[]
  if(process.platform==='win32')auth.push('-c','core.longpaths=true')
  const r=spawnSync('git',['-c','core.hooksPath='+path.join(cwd,'disabled-hooks'),'-c','protocol.allow=never','-c','protocol.https.allow=always','-c','credential.interactive=false',...auth,...args],{cwd,env,windowsHide:true,input,timeout:18000,maxBuffer:128*1024*1024})
  if(r.error||r.status!==0){
    // Avoid reproducing stderr: Git and local helpers can print private URLs.
    const err=new Error(r.error?.code==='ENOENT'?'找不到 Git。':'无法核实知识库访问权限或版本。请检查自己的 Git 登录、仓库权限和网络。本次未使用缓存。')
    if(!r.error && accessDenied(r.stderr?.toString('utf8')))err.code='SLD_ACCESS'
    throw err
  }
  return r.stdout
}
export function safePath(n){
  assert(typeof n==='string'&&n.length>0&&!/[\\:\x00-\x1f]/.test(n)&&
    n.split('/').every(s=>s&&!s.startsWith('.')&&!/[. ]$/.test(s)&&!/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s)),'资料路径不兼容。')
  return n
}
const modules=['concept','extend','platform','ui','figma','component','assets','interaction','review']
export function planFor(root,p){
  const file=path.join(root,'sld-plan.json')
  const data=p.plan??(fs.existsSync(file)?JSON.parse(read(file)):!p.prd&&isPublic(p)?publicPlan:{})
  const base=[entry(p),...(data.base||[])]
  const keys=p.prd?['board','document','review']:modules
  const packs=Object.fromEntries(keys.map(key=>[key,data.packs?.[key]||[]]))
  for(const group of [base,...Object.values(packs)]){
    assert(Array.isArray(group),'清单中的模块必须是数组。')
    for(const item of group){
      const [name,parts]=Array.isArray(item)?item:[item]
      assert(safePath(name).endsWith('.md'),'阅读清单只接收 Markdown。')
      const target=path.join(root,name)
      assert(fs.existsSync(target)&&fs.lstatSync(target).isFile()&&fs.statSync(target).size,'所选版本缺少必读文档。')
      if(parts!==undefined){
        const count=('\n'+read(target)).split(/(?=^## )/m).length
        assert(Array.isArray(parts)&&parts.length&&parts.every(x=>Number.isInteger(x)&&x>0&&x<count),'清单章节编号已失效。')
      }
    }
  }
  if(p.prd)return {base,packs}
  const products=safePath(data.products||'products')
  const notes=safePath(data.notes||'notes')
  const records=data.records||['profile.md','visual.md']
  const extras={assets:data.assets||[],interaction:data.interaction||[]}
  for(const set of [records,...Object.values(extras)]){
    assert(Array.isArray(set)&&set.every(x=>safePath(x).endsWith('.md')),'产品文档清单无效。')
  }
  return {base,packs,products,notes,records,extras}
}
export function plan(root){return JSON.parse(read(path.join(root,'.plan.json')))}
function snapshot(dir,id,p){
  assert(sha.test(id),'无效版本。')
  const root=path.join(dir,id)
  assert(fs.existsSync(path.join(root,'.plan.json'))&&fs.existsSync(path.join(root,entry(p))),'本机没有该知识库的完整版本。')
  return {id,root}
}
function fetchDocs(dir,url,id,p){
  // Keep GIT_DIR relative to the cache cwd even with long Windows workspace names.
  const db='objects.git'
  if(!fs.existsSync(path.join(dir,db,'HEAD')))git(dir,['init','--bare',db])
  const cmd=(args,input)=>git(dir,['--git-dir='+db,...args],input,isPublic(p))
  cmd(['fetch','--no-tags','--no-write-fetch-head','--depth=1','--no-recurse-submodules',url,id])
  const listing=cmd(['ls-tree','-rz','-l',id]).toString('utf8')
  const items=[],names=new Set()
  let total=0
  for(const entry of listing.split('\0').filter(Boolean)){
    const m=/^100(?:644|755) blob ([0-9a-f]{40})\s+(\d+)\t(.+)$/u.exec(entry)
    if(!m)continue
    const [,oid,size,name]=m
    if(!/\.(md|json|csv|png|jpg|jpeg|webp|gif|txt|pdf)$/i.test(name)&&!/(^|\/)LICENSE$/.test(name))continue
    if(name.startsWith('SLD-Memory/'))continue
    if(name.split('/').some(s=>s.startsWith('.')||['node_modules','hooks','scripts'].includes(s)))continue
    safePath(name)
    assert(!names.has(name.toLowerCase()),'存在重复的文件名。')
    names.add(name.toLowerCase())
    total+=Number(size)
    assert(total<=100*1024*1024&&items.length<5000,'资料包超出本地上限。')
    items.push({oid,size:Number(size),name})
  }
  assert(items.some(x=>x.name===entry(p)&&x.size),'知识库根目录需要非空的 '+entry(p)+'。')
  const raw=cmd(['cat-file','--batch'],items.map(x=>x.oid).join('\n')+'\n')
  const tmp=path.join(dir,'tmp-'+randomUUID())
  mkdir(tmp)
  let pos=0
  for(const {oid,size,name} of items){
    const end=raw.indexOf(10,pos)
    assert(end>=0&&raw.toString('ascii',pos,end)===oid+' blob '+size&&end+1+size<raw.length,'Git 数据不完整。')
    const target=path.resolve(tmp,name)
    assert(target.startsWith(tmp+path.sep),'资料路径越界。')
    mkdir(path.dirname(target))
    fs.writeFileSync(target,raw.subarray(end+1,end+1+size),{flag:'wx',mode:0o600})
    pos=end+2+size
  }
  fs.writeFileSync(path.join(tmp,'.plan.json'),JSON.stringify(planFor(tmp,p)),{flag:'wx',mode:0o600})
  const dest=path.join(dir,id)
  assert(path.dirname(dest)===dir&&path.dirname(tmp)===dir,'版本路径错误。')
  fs.renameSync(tmp,dest)
}
function refresh(env,p,pin){
  const dir=storage(env,p)
  const url='https://github.com/'+p.repository+'.git'
  mkdir(dir)
  const lock=path.join(dir,'sync.lock')
  if(fs.existsSync(lock)&&Date.now()-fs.statSync(lock).mtimeMs>120000)fs.unlinkSync(lock)
  const fd=fs.openSync(lock,'wx',0o600)
  try{
    const head=git(dir,['ls-remote','--exit-code',url,'HEAD'],undefined,isPublic(p)).toString('utf8').trim().split(/\s+/)[0]
    assert(sha.test(head),'未取得默认分支提交号。')
    const id=pin||head
    assert(sha.test(id),'无效版本。')
    if(id===head&&!fs.existsSync(path.join(dir,id)))fetchDocs(dir,url,id,p)
    return {...snapshot(dir,id,p),mode:pin?'pinned':'online'}
  }finally{fs.closeSync(fd);fs.unlinkSync(lock)}
}
// A public pin must remain public even when access to the configured source returns.
export function selectSource(env,p,pin,load=refresh){
  if(p.prd){
    assert(pin===undefined||/^prd:[a-f0-9]{40}$/.test(pin),'PRD 任务需要本库的 --pin=prd:版本。')
    return {...load(env,p,pin?.slice(4)),prd:true,public:isPublic(p)}
  }
  const forced=pin?.startsWith('public:')
  const id=forced?pin.slice(7):pin
  assert(id===undefined||sha.test(id),'无效版本。')
  const configured=!isPublic(p)
  assert(!(forced&&configured&&p.publicFallback===false),'当前配置只允许使用本机配置库。请重新核实来源。')
  if(forced||!configured){
    const selected=forced&&configured?publicProfile:p
    return {...load(env,selected,id),public:true,fallback:configured}
  }
  try{return load(env,p,id)}
  catch(error){
    if(id||error.code!=='SLD_ACCESS'||p.publicFallback===false)throw error
    return {...load(env,publicProfile),public:true,fallback:true}
  }
}
export function resolveSource(env,pin,mode='design'){return selectSource(env,profile(env,mode),pin)}
export function describe(src){
  const label=src.prd?(src.public?'PRD 公开库 '+publicPrd:'PRD 本机配置库'):
    src.public?(src.fallback?'已切换到公开库 ':'公开库 ')+publicRepo:'本机配置库'
  const pin=(src.prd?'prd:':src.public?'public:':'')+src.id
  return 'SLD · '+label+' · '+(src.mode==='online'?'已核对 GitHub 默认分支':'本任务锁定版本')+' · '+src.id.slice(0,10)+'\n资料根目录 '+src.root+'\n--pin='+pin
}
