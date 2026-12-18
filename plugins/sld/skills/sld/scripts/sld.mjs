import {generalRelay,relay,relayText,setupHint,snapshot,flush,sync,discover,lookup} from './sync.mjs'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash, randomBytes, randomUUID} from 'node:crypto'
import {resolveSource,describe,home,configure,plan,safePath} from './source.mjs'
import {memory,configureMemory,material} from './memory.mjs'
import {selected,classify,domain,hint} from './router.mjs'

const hash = text => createHash('sha256').update(text).digest('hex')
const utf = file => fs.readFileSync(file,'utf8').replace(/\r\n?/g,'\n')
const ensure = (ok,why) => { if(!ok) throw new Error(why) }
const list = dir => fs.existsSync(dir)&&fs.statSync(dir).isDirectory() ? fs.readdirSync(dir).sort() : []
export function pathsFor(cwd,id,env){
  const dir=path.join(home(env),'sessions',hash(fs.existsSync(cwd)?fs.realpathSync(cwd):path.resolve(cwd)).slice(0,24),hash(id).slice(0,24))
  return {dir,env:{SLD_HOME:home(env)},file:path.join(dir,'state.json'),lock:path.join(dir,'write.lock')}
}
function transaction(loc,run){
  fs.mkdirSync(loc.dir,{recursive:true})
  let handle
  for(let i=0;i<60;i++){
    try {handle=fs.openSync(loc.lock,'wx');break}
    catch(e){ if(e.code!=='EEXIST')throw e
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,25) }
  }
  ensure(handle!==undefined,'SLD 正在更新任务，请稍后重试。若进程异常退出，确认无写入后检查 '+loc.lock)
  try {
    const s = fs.existsSync(loc.file) ? JSON.parse(utf(loc.file)) : {}
    const before=JSON.stringify(s),wasActive=s.active
    const result=run(s)
    if(JSON.stringify(s)!==before){
      if(s.active)s.updated=new Date().toISOString()
      if(loc.env&&s.id&&s.source&&(s.active||wasActive)){
        try{
          snapshot(loc.env,s)
          delete s.syncError
        }catch{ s.syncError=true }
      }
      saveState(loc,s)
      if(s.syncError&&typeof result==='string')return result+'\n本机任务已保存，断点导出失败，请检查摘要和同步目录。'
      if(loc.env&&s.portable&&typeof result!=='string')flush(loc.env,undefined,true)
    }
    return result
  } finally { fs.closeSync(handle); fs.unlinkSync(loc.lock) }
}
// Each active state is the durable checkpoint. Never restore hooks or executable data from a remote record.
function recovery(s){
  return [s.id+' · '+domain(s)+' · '+s.product+' · '+s.stage+' v'+s.rev+' · '+(s.updated||''),
    '目标 '+s.file+' · '+s.source.id,
    s.plan?.join(' / '),s.pending?'上次写入结果不明，先只读查证再 reconcile。':'',
    relayText(s.relay),s.checkpoint,s.waiting?'等待 '+s.waiting:'',
    ...Object.entries(s.decisions||{}).map(([key,d])=>key+' '+d.status+' '+d.detail)
  ].filter(Boolean).join('\n')
}
function resume(loc,[id,action,...why]){
  const parent=path.dirname(loc.dir),found=[]
  for(const dir of list(parent)){
    if(!/^[a-f0-9]{24}$/.test(dir))continue
    const folder=path.join(parent,dir),file=path.join(folder,'state.json')
    if(fs.lstatSync(folder).isSymbolicLink()||!fs.existsSync(file)||!fs.lstatSync(file).isFile())continue
    const s=JSON.parse(utf(file))
    if(s.active&&s.id&&(!id||s.id===id))found.push({s,loc:{file,dir:folder,lock:path.join(folder,'write.lock')}})
  }
  if(!id)return found.map(x=>recovery(x.s).split('\n')[0]).join('\n')||'当前目录没有进行中的任务。'
  ensure(found.length===1,'请在原工作目录核对活动任务 ID。')
  const old=found[0]
  if(!action||old.loc.file===loc.file)return recovery(old.s)
  ensure(action==='takeover'&&info(why),'先停止旧会话，再 resume ID takeover "已核对旧会话停止的依据"。')
  return transaction(loc,target=>{
    ensure(!target.active,'目标会话已有活动任务。')
    return transaction(old.loc,s=>{
      ensure(s.active&&s.id===id,'任务状态发生变化。')
      ensure(!target.route?.forced||target.route.mode===domain(s),'目标会话模式冲突。')
      ensure(fs.existsSync(path.join(s.root,'.plan.json')),'原任务快照不可用，先核实知识版本。')
      // Rename the complete checkpoint inside the same workspace. A stale source session has no active task.
      const next={...s,reads:{},proofs:{},observed:{},awaiting:null,receipts:{},handoff:null,
        pending:s.pending||null,recovering:true,route:{mode:domain(s)}}
      const result=recovery(next)+'\n已接管。重新 read，查实物后执行 recovered "核对结果"，按当前版本补证。'
      saveState(old.loc,next)
      fs.renameSync(old.loc.file,loc.file)
      saveState(old.loc,{active:false,moved:id})
      return result
    })
  })
}
function saveState(loc,s){
  const temp=loc.file+'.'+randomUUID()
  fs.writeFileSync(temp,JSON.stringify(s,null,2)+'\n',{flag:'wx',mode:0o600})
  fs.renameSync(temp,loc.file)
}
function note(value){
  ensure(value?.trim()&&value.length<=1700&&!/github_pat_|gh[pousr]_[a-z0-9]{20,}|BEGIN [A-Z ]*PRIVATE KEY|authorization:\s*bearer/i.test(value),'请提供不含凭据的简短记录。')
  return value.trim()
}

function productFiles(root,name){
  const {products,notes:history,records}=plan(root)
  const byName=list(path.join(root,products)).find(n=>n.toLowerCase()===name.toLowerCase())
  const dir=byName ? products+'/'+byName : ''
  const files=dir.startsWith('设计档案/产品/')?[...new Set([...records,'当前交接.md'])]:records
  const candidates=dir?files.map(n=>dir+'/'+n).filter(p=>fs.existsSync(path.join(root,p))):[]
  const notes=list(path.join(root,history)).filter(n=>n.toLowerCase().includes('-'+name.toLowerCase()+'-') && n.endsWith('.md')).map(n=>history+'/'+n)
  return {dir,candidates,notes}
}
function related(file,keywords){
  const topic=path.basename(file,'.md').split('-').slice(4).join('-').toLowerCase()
  return keywords.some(word=>{
    const term=word.trim().toLowerCase()
    return term.length>0 && (topic.includes(term) || (topic.length>=2 && term.includes(topic)))
  })
}
function sources(s){
  const {base,packs,extras}=plan(s.root)
  if(s.mode==='prd'){
    const files=[...base,...s.modules.flatMap(k=>packs[k]),...s.docs]
    return [...new Map(files.map(f=>[JSON.stringify(f),f])).values()]
  }
  const p=productFiles(s.root,s.product)
  const files=[...base,...p.candidates,...s.notes]
  for(const kind of s.modules) {
    files.push(...packs[kind])
    if(p.dir){
      const extra=extras[kind]||[]
      files.push(...extra.map(n=>p.dir+'/'+n).filter(n=>fs.existsSync(path.join(s.root,n))))
    }
  }
  return [...new Map(files.map(f=>[JSON.stringify(f),f])).values()]
}
function splitText(text,limit=2200){
  const chunks=[]
  while(text.length>limit) {
    let pos=text.lastIndexOf('\n',limit-1)+1
    if(pos<limit/2)pos=limit
    chunks.push(text.slice(0,pos)); text=text.slice(pos)
  }
  if(text)chunks.push(text)
  return chunks
}
function blocks(s){
  const out=[]
  for(const entry of sources(s)){
    const [file,keep]=Array.isArray(entry)?entry:[entry]
    const raw=utf(path.join(s.root,file))
    const sections=('\n'+raw).split(/(?=^## )/m)
    sections[0]=sections[0].slice(1)
    ensure(raw.trim()&&(!keep||Math.max(...keep)<sections.length),'缺少文档或所需章节，请核实 '+file)
    const selected=keep?sections.filter((_,i)=>i===0||keep.includes(i)).join(''):raw
    const digest=hash(raw)
    const group=hash(JSON.stringify([file,keep,digest,'base']))
    const parts=splitText(selected)
    parts.forEach((text,i)=>out.push({file,digest,id:group+'-'+i,no:i+1,total:parts.length,text}))
  }
  return out
}
function missing(s){
  return blocks(s).filter(b=>!s.receipts[b.id])
}
function summary(s){
  if(!s.id || !s.active)return 'SLD 当前无进行中的任务。'+(s.report&&(!s.route?.mode||s.route.mode===domain(s))?'上次交付 '+s.product+'。':'')+(s.route?hint(s.route):'')
  const all=blocks(s),left=all.filter(b=>!s.receipts[b.id])
  const p=s.mode==='prd'?null:productFiles(s.root,s.product)
  const extras=(p?.notes||[]).map((n,i)=>s.notes.includes(n)?'':(i+1)+' '+path.basename(n)).filter(Boolean)
  return ['SLD '+s.product+' · '+s.mode+' · '+s.stage+' · '+s.file+' · v'+s.rev,
    describe(s.source),
    '已返回并确认 '+(all.length-left.length)+'/'+all.length+' 段。'+(left.length?'下一篇 '+left[0].file+'，运行 read。':''),
    s.notes.length?'已选复盘 '+s.notes.map(n=>path.basename(n)).join(' / '):'',
    s.plan?'依据与检查 '+s.plan.join(' / ').slice(0,900):'待记录依据与检查。',
    p&&s.handoff?'交接 v'+s.handoff.rev+' · '+s.handoff.type:p&&s.stage==='batch'?'批量完成后运行 handoff。':'',
    s.recovering?'已接管，先核对实物，再 recovered。':'',
    s.waiting?'等待 '+s.waiting+'，确认后用 continue "依据"。':'',
    s.syncError?'本地断点导出失败，请检查摘要和目录。':'',
    s.checkpoint?'最近进度 '+s.checkpoint:'',
    s.decisions?'已登记决策 '+Object.keys(s.decisions).length+' 项，用 decisions 按需查看。':'',
    s.pending?'写入结果待核实，先只读检查。':'',
    s.sample?'代表稿已核对。'+(s.stage==='sample'?'等待授权时可正常停下。':''):'',
    '本版证据 '+(Object.keys(s.proofs).join('、')||'尚无'),
    p&&!p.candidates.length?'未命中同名产品档案，请查别名、实物与候选记录。':'',
    !p?'PRD · '+s.output+'。按本库 SKILL.md 用 add doc 补读适用规则，禁止套用设计规范。':'',
    extras.length?'可选同产品复盘，按关联性用 add 编号补读 '+extras.join(' / '):''
  ].filter(Boolean).join('\n')
}
function read(s,ack){
  if(ack){
    const a=s.awaiting
    ensure(a&&ack===a.token,'确认码不符。运行 read 重新取得当前段。')
    const live=missing(s)
    ensure(a.ids.every(id=>live.some(b=>b.id===id)),'规范版本或画面已变，请重新 read。')
    for(const id of a.ids){
      const {file,digest,no,total}=live.find(b=>b.id===id)
      s.receipts[id]={file,digest,no,total}
    }
    s.awaiting=null
  }
  const remain=missing(s)
  if(!remain.length) return summary(s)+'\n本批适用章节已提供。请把条件与例外落实到具体检查项。'
  let result='',ids=[]
  for(const b of remain){
    const piece='\n【'+b.file+' '+b.no+'/'+b.total+'】\n'+b.text+'\n'
    if(ids.length && result.length+piece.length>2800)break
    ids.push(b.id);result+=piece
  }
  const token=randomBytes(5).toString('hex')
  s.awaiting={ids,token}
  return result+'\n【尾码】确认本段完整后运行 read '+token+'。余 '+(remain.length-ids.length)+' 段。'
}
function ready(s,finishing=false){
  ensure(!s.recovering&&!s.waiting,'先核实恢复状态或等待用户决定。')
  ensure(finishing||!switching(s),'已切换模式。先结束旧任务，再启动目标模式。')
  const left=missing(s)
  ensure(!left.length,'尚缺 '+left.length+' 段，包括 '+left[0]?.file+'。运行 read 补齐。')
  ensure(s.plan,'先用 plan 记录实际依据、约束和验证方法。')
  ensure(!s.pending,'上次写入结果待核对。先查现状，再用 reconcile 登记。')
}
function mark(s,msg,turn){
  delete s.handoff
  s.rev++
  if(s.stage==='sample')s.stage='draft'
  s.proofs={}
  s.observed={}
  s.sample=null
  s.report=null
  s.awaiting=null
  s.modules=s.modules.filter(x=>x!=='review')
  s.change=msg
  s.turn=turn
  s.dirty=true
}
function remember(s,type,detail,origin){
  ensure(['structure','render'].includes(type)&&detail?.trim(),'证据格式为 evidence structure|render "节点与核对结果或截图位置"')
  const seen=s.observed?.[type]
  if(s.requireReads)ensure(seen?.rev===s.rev&&seen.call,'未取得本版同一文件的 '+type+' 工具回执。请先核对实物，无法取证时标为未验证。')
  s.proofs[type]={rev:s.rev,detail,origin,call:seen?.call}
}
function verified(s,finishing=false){
  ready(s,finishing)
  ensure(s.rev>0,'尚未记录制作。未接入钩子时运行 change 登记本次修改。')
  ensure(s.modules.includes('review'),'请在最后一次修改后运行 add review 复核。')
  for(const k of s.output==='document'?['structure']:['structure','render']){
    ensure(s.proofs[k]?.rev===s.rev,'缺少本版 '+k+' 证据。可补证或如实记录未验证。')
    if(s.requireReads)ensure(s.observed?.[k]?.rev===s.rev&&s.proofs[k].call,'缺少本版 '+k+' 工具回执。')
  }
}
function info(args){return args.filter(Boolean).join(' ').trim()}

function switching(s){
  return s.active&&s.route&&s.route.mode!==domain(s)
}
function checkMode(s,mode){
  ensure(['design','prd'].includes(mode),'请先判断交付物，用 route prd 或 route design 选择。')
  ensure(!s.active||domain(s)===mode,'请先结束上一模式的任务，禁止混用两库。')
  ensure(!s.route||s.route.mode===mode,'本轮分流与操作不符。先核对 route，禁止跨库读取。')
}
function addPrd(s,[action,file,...sections]){
  ensure(action==='doc'||action==='review','PRD 仅支持 add doc 相对路径 [章节号...] 或 add review [相对路径]。')
  if(action==='review'){
    ensure(s.rev&&!s.pending,'修改结果确认后再验收。')
    if(!s.modules.includes('review'))s.modules.push('review')
    if(!file&&!plan(s.root).packs.review.length)file='SKILL.md'
  }
  if(file){
    ensure(safePath(file).endsWith('.md'),'仅可选择当前 PRD 库的 Markdown。')
    const full=path.join(s.root,file)
    ensure(fs.existsSync(full)&&fs.lstatSync(full).isFile()&&fs.realpathSync(full).startsWith(fs.realpathSync(s.root)+path.sep),'PRD 文档不存在或路径越界。')
    ensure(sections.every(x=>/^[1-9]\d*$/.test(x)),'章节编号从 1 开始。')
    const entry=sections.length?[file,sections.map(Number)]:file
    if(action==='review')s.reviewFile=file
    if(!s.docs.some(d=>JSON.stringify(d)===JSON.stringify(entry)))s.docs.push(entry)
  }else ensure(action==='review','请指定 PRD 库内的相对路径。')
  return read(s)
}

export function cli(args,env=process.env,cwd=process.cwd(),resolve=resolveSource){
  const result=execute(args,env,cwd,resolve)
  if(!args.length||['sync','help','route','source','memory','material','transfer'].includes(args[0]))return result
  const warning=flush(env)
  return warning?result+'\n'+warning:result
}
function execute(args,env,cwd,resolve){
  const merge=args.find(x=>x.startsWith('--resolve='))?.slice(10)
  const from=args.find(x=>x.startsWith('--from='))?.slice(7)
  const pin=args.find(x=>x.startsWith('--pin='))?.slice(6)
  const session=args.find(x=>x.startsWith('--session='))?.slice(10)
  const [cmd,...params]=args.filter(x=>!/^--(pin|session|from|resolve)=/.test(x)),[a,b,c,...more]=params
  const sid=session || env.SLD_SESSION_ID || env.CODEX_THREAD_ID || 'manual'
  const loc=pathsFor(cwd,sid,env)
  if((!cmd||cmd==='help'))return 'SLD · route [prd|design] · memory design|prd configure OWNER/REPO · material design|prd 文件路径 · source [prd|design] · start prd|concept|extend|asset 产品名 fileKey|new|local [参数] --pin=版本 · status · memory · handoff · checkpoint · relay standard|full - · receive · sync · resume · decision · decisions · wait · continue · engineer · read [尾码] · add · plan · bind · change · reconcile · evidence · sample · expand · finish · cancel。详见 prd.md 或 workflow.md。'
  if(cmd==='sync'){
    const state=fs.existsSync(loc.file)?JSON.parse(utf(loc.file)):{}
    if(a==='show'&&state.active)ensure(domain(state)===b,'只查看当前模式的断点。')
    return sync(env,params,state)
  }
  if(cmd==='resume'||cmd==='receive'){
    const local=resume(loc,params)
    return [local,!a&&discover(env)].filter(Boolean).join('\n')
  }
  if(cmd==='transfer'){
    ensure(['prd','design'].includes(a)&&b&&['show','pull','push','remote','merge'].includes(c),'transfer prd|design 产品名 show|pull|push|remote|merge')
    const active=fs.existsSync(loc.file)?JSON.parse(utf(loc.file)):{}
    ensure(!active.active||domain(active)===a,'只访问当前模式的存档。')
    return memory(env,b,c,more,undefined,'checkpoint-'+a).message
  }
  if(cmd==='memory'||cmd==='material'){
    const active=fs.existsSync(loc.file)?JSON.parse(utf(loc.file)):{}
    const explicit=['prd','design'].includes(a)
    const mode=explicit?a:'design'
    const current=active.active?domain(active):active.route?.mode
    ensure(!current||current==='ask'||current===mode,'设计和 PRD 私有资料分开访问。')
    if(cmd==='material'){
      ensure(explicit&&params.length===2,'material design|prd 文件路径')
      return material(env,mode,b)
    }
    const [op,name,...rest]=explicit?params.slice(1):params
    if(op==='configure')return configureMemory(env,name,undefined,mode)
    ensure(['show','pull','remote','merge','push','list','review'].includes(op),'memory design|prd show|list|review|pull|remote|merge|push 产品名 [参数]')
    return memory(env,name,op,rest,undefined,mode==='prd'?'prd':'').message
  }
  if(cmd==='configure'){
    if(params.length===2&&['prd','design'].includes(a))return configure(env,b,a)
    ensure(params.length===1,'请指定一个 OWNER/REPO。')
    return configure(env,a)
  }
  if(cmd==='source'){
    const current=fs.existsSync(loc.file)?JSON.parse(utf(loc.file)):{}
    const mode=a||current.route?.mode||(current.active?domain(current):'design')
    checkMode(current,mode)
    if(current.active)return '继续当前任务，沿用启动时版本。\n'+describe({...current.source,mode:'pinned'})
    return describe(resolve(env,pin,mode))
  }
  if(cmd==='status'&&!fs.existsSync(loc.file))return 'SLD 当前无进行中的任务。'
  ensure(!merge||from,'冲突处理必须指定选择的断点')
  const incoming=cmd==='start'&&from?lookup(env,a==='prd'?'prd':'design',from,merge||true):null
  return transaction(loc,s=>{
    if(cmd==='route'){
      if(!a)return hint(s.route||(s.active?{mode:domain(s)}:null))
      ensure(['prd','design'].includes(a),'请选择 prd 或 design。')
      ensure(!s.route?.forced||s.route.mode===a,'用户已指定另一模式，请沿用指定模式。')
      if(s.route?.mode!==a)s.route={mode:a}
      return switching(s)?'请先结束旧任务，禁止混用两库。':hint(s.route)
    }
    if(cmd==='status') return summary(s)+'\n'+loc.file
    if(cmd==='start'){
      ensure(!s.active,'有未结束的任务。先用 status 恢复，完成后 finish，用户取消时 cancel。')
      ensure(['prd','extend','concept','asset'].includes(a)&&b?.trim()&&c?.trim(),'start prd|concept|extend|asset 产品名 fileKey|new|local [参数]')
      const prd=a==='prd',mode=prd?'prd':'design'
      checkMode(s,mode)
      const output=prd?more[0]||'board':undefined
      if(prd){
        ensure(/^prd:[a-f0-9]{40}$/.test(pin||''),'先用 source prd 核实 --pin=prd:版本。')
        ensure(more.length<=1&&(output==='board'||output==='document'&&c==='local'),'需求文档使用 local document，原型使用 board。')
      }
      const source=resolve(env,pin,mode)
      ensure(Boolean(source.prd)===prd,'知识库与工作模式不符。')
      const root=source.root
      const notes=prd?[]:productFiles(root,b).notes
      const matches=notes.filter(file=>related(file,more))
      const modules=prd?[output]:a==='asset'?['assets']:[a,'ui']
      if(!prd&&c!=='local')modules.push('figma')
      const route=s.route||{mode}
      for(const k of Object.keys(s))delete s[k]
      Object.assign(s,{id:randomUUID(),active:true,root,source:{...source,mode:'pinned'},product:b,mode:a,file:c,stage:'draft',modules,route,output,docs:[],
        notes:matches,receipts:{},rev:0,proofs:{},dirty:false,pending:null,plan:null})
      let handoff=''
      if(incoming){
        ensure(incoming.kind===a&&incoming.product===b&&incoming.file===c&&incoming.output===(output||'')&&incoming.source===source.id,
          '请核对模式、产品、目标、产物和原规则版本。')
        Object.assign(s,{lineage:incoming.task,portable:{id:incoming.id,parents:incoming.parents},
          relay:incoming.relay,checkpoint:incoming.checkpoint,previousPlan:incoming.plan,decisions:incoming.decisions,recovering:true,
          rev:incoming.rev,
          pending:incoming.pending?'unverified':null})
        handoff=relayText(s.relay)+'\n异地接管，先核对实物、未决项和写入结果，再 recovered。\n'
      }
      {
        const ns=prd?'prd':''
        const local=memory(env,b,'show',[],undefined,ns)
        let current=local
        try{current=memory(env,b,'start',[],undefined,ns)}
        catch(err){handoff+='未核实远端交接，以下仅为本地记录。'+err.message+'\n'}
        s.memoryStamp=current.stamp
        handoff+=current.message+'\n'
      }
      return setupHint(env)+handoff+summary(s)+'\n'+read(s)
    }
    const followup=cmd==='handoff'&&s.report&&s.product&&(!s.route?.mode||s.route.mode===domain(s))
    ensure(cmd==='relay'||s.active||followup,'没有活动的 SLD 任务。请先按 workflow.md 启动。')
    if(cmd==='cancel'){
      ensure(info(params),'请说明用户取消或切换任务的依据。')
      s.active=false;s.cancelled=info(params)
      return '已停止跟踪。画布未回退，本次未验收。'
    }
    if(cmd==='relay'){
      ensure(!c&&b,'relay standard|full -，从标准输入读取 JSON')
      let data
      try{data=JSON.parse(b==='-'?fs.readFileSync(0,'utf8'):b)}
      catch{throw Error('交接摘要需要有效 JSON')}
      const pack=relay(a,data)
      if(!s.active)return generalRelay(env,pack)
      s.relay=pack
      s.checkpoint=data.next
      if(s.portable)delete s.portable.tag
      const dir=snapshot(env,s)
      return '已生成本机交接 '+path.join(dir,'handoff.md')+'\n版本 '+s.portable.id+'。请核对接收端，原任务保留。'
    }
    if(cmd==='checkpoint'){
      if(!a)return recovery(s)
      const summaryText=note(a)
      ensure(!b||b==='portable','使用 checkpoint "进度" [portable]。')
      if(b==='portable'){
        const ns='checkpoint-'+domain(s)
        const old=memory(env,s.product,'show',[],undefined,ns)
        ensure(!s.transferStamp||s.transferStamp===old.stamp,'本地可携带摘要已变化，先核对。')
        const record=[domain(s),s.product,s.source.id,'v'+s.rev,s.pending?'有未核写入':'',summaryText].filter(Boolean).join('\n')
        const result=memory(env,s.product,'save',[old.stamp,record,'-'],undefined,ns)
        s.transferStamp=result.stamp
      }
      s.checkpoint=summaryText
      if(s.portable)delete s.portable.tag
      return b==='portable'?'已另存本机 transfer 摘要。自动同步状态见 sync status。':'已更新本机断点。'
    }
    if(cmd==='recovered'){
      ensure(s.recovering&&!s.pending,'仅在接管并核实待定操作后使用。')
      s.recoveryCheck=note(a);s.recovering=false
      return summary(s)
    }
    if(cmd==='wait'||cmd==='continue'){
      if(cmd==='wait'){
        ensure(['user','approval'].includes(a)&&!s.pending,'wait user|approval')
        s.waiting=a
      }else{
        ensure(s.waiting,'当前没有等待项。')
        s.continued=note(a);s.waiting=null
      }
      return summary(s)
    }
    if(cmd==='decisions'||cmd==='decision'){
      ensure(s.mode==='prd','只在 PRD 任务登记 Q 决策。')
      if(cmd==='decisions')return JSON.stringify(s.decisions||{})
      ensure(/^Q[0-9]+$/.test(a)&&['open','confirmed','rejected','deferred'].includes(b),'decision Q编号 open|confirmed|rejected|deferred "内容、来源与影响"')
      const detail=note(c)
      s.decisions??={}
      const old=s.decisions[a]
      if(old?.detail===detail&&old.status===b)return '已记录，无变化。'
      if(s.rev){
        s.proofs={};s.observed={};s.reads={};s.sample=null
        if(s.stage==='sample')s.stage='draft'
        s.modules=s.modules.filter(x=>x!=='review')
      }
      if(old)(s.history??=[]).push({key:a,...old})
      s.decisions[a]={status:b,detail}
      return a+' '+b
    }
    if(cmd==='engineer'){
      ensure(s.mode!=='prd'&&s.modules.includes('component'),'先 add component，PRD 不使用设计资产授权。')
      ensure(s.stage==='batch'||(a==='only'&&s.mode==='extend'&&!s.rev),'先确认代表稿并 expand。独立资产维护用 engineer only。')
      ready(s)
      const scopes=(a==='only'?b:a)?.split(',')||[]
      ensure(scopes.length&&scopes.every(v=>['component','style','variable','master'].includes(v)),'按授权列出 component,style,variable,master。')
      s.engineering={scopes,reason:note(a==='only'?c:b),only:a==='only'}
      return '已登记授权范围 '+scopes.join(',')
    }
    if(cmd==='handoff'){
      const ns=s.mode==='prd'?'prd':''
      if(!s.active)ensure(a==='refresh'||s.refreshed,'已结束的任务先用 handoff refresh 核对上次交接。')
      if(a==='refresh'){
        const current=memory(env,s.product,'show',[],undefined,ns)
        s.memoryStamp=current.stamp
        delete s.handoff
        s.refreshed=true
        return '产品 '+s.product+'\n'+current.message+'\n合并仍有效的决定和未完成事项后再保存。'
      }
      if(a==='skip'){
        ensure(b?.trim(),'请说明小改或无法保存的原因。')
        s.handoff={rev:s.rev,type:'未保存',why:b}
        return '交接未保存。'+b
      }
      ensure(!s.pending,'写入结果待核实，先查实物。')
      ensure(a?.trim()&&b?.trim()&&params.length===2,'handoff "交接摘要" "复盘或入口，无新增填 -"')
      const result=memory(env,s.product,'save',[s.memoryStamp,a,b],undefined,ns)
      delete s.refreshed
      s.memoryStamp=result.stamp
      s.handoff={rev:s.rev,type:b==='-'?'已保存，无新增经验':'已保存，含复盘',stamp:result.stamp}
      return result.message
    }
    if(cmd==='read')return read(s,a)
    if(cmd==='add'){
      if(s.mode==='prd')return addPrd(s,params)
      ensure(a,'add review|assets|component|platform|interaction|复盘编号')
      const notes=productFiles(s.root,s.product).notes
      for(const item of params){
        if(/^\d+$/.test(item)){
          const file=notes[Number(item)-1]
          ensure(file,'复盘编号不存在，请看 status。')
          if(!s.notes.includes(file))s.notes.push(file)
        } else {
          ensure(Object.hasOwn(plan(s.root).packs,item),'未知阅读模块 '+item)
          if(!s.modules.includes(item))s.modules.push(item)
        }
      }
      return read(s)
    }
    if(cmd==='bind'){
      ensure(s.file==='new'&&a&&!['new','local'].includes(a),'只有新建任务可绑定返回的 fileKey。')
      s.file=a
    }else if(cmd==='plan'){
      ensure(!missing(s).length,'还未读完。请运行 read。')
      ensure(a?.trim()&&b?.trim()&&c?.trim(),s.mode==='prd'?'plan "需求来源" "范围与约束" "验收方法"':
        'plan "版本与实物来源" "本次范围与约束" "代表状态、极值及验证方法"')
      s.plan=params
    }else if(cmd==='change'){
      ensure(info(params)&&!s.pending,'请说明改动，写入结果不明先用 reconcile。')
      ensure(!s.recovering&&!s.waiting,'先恢复或处理等待项。')
      if(s.mode==='prd')ready(s)
      mark(s,info(params),'manual')
    }else if(cmd==='reconcile'){
      ensure(s.pending&&info(params),'仅用于待核实的写入，需提供核对现状的依据。')
      s.pending=null;s.reconciled=info(params)
    }else if(cmd==='evidence'){
      ensure(s.rev&&!s.pending,'请先确认写入后的当前版本。')
      remember(s,a,info(params.slice(1)),'manual')
    }else if(cmd==='sample'){
      ensure(s.mode!=='prd'||s.output==='board'&&a==='flow'&&b?.trim(),'PRD 代表流程使用 sample flow 及核验结果。')
      verified(s)
      ensure(info(params),'请给出代表态和极值态的结论及证据。')
      s.sample={rev:s.rev,result:info(params)}
      s.stage='sample';s.dirty=false
    }else if(cmd==='expand'){
      ensure(s.mode!=='prd'||s.output==='board','PRD 文档无批量铺板。')
      verified(s)
      ensure(s.stage==='sample'&&s.sample?.rev===s.rev,'先验收当前版代表稿。')
      ensure(info(params)&&!(s.mode==='concept'&&a==='inherit'),'记录本次用户授权依据。沿用已确认版本时可用 inherit 并注明依据。')
      ensure(a!=='inherit'||(['extend','prd'].includes(s.mode)&&b?.trim()),'仅已确认延展可沿用，并需说明来源。')
      if(s.mode==='prd')ensure(!Object.values(s.decisions||{}).some(d=>d.status==='open'),'关键决策尚未解决，先核对范围。')
      s.approval=info(params);s.stage='batch'
    }else if(cmd==='finish'){
      ensure(['通过','不通过','未验证','不适用'].includes(a)&&b?.trim(),'finish 通过|不通过|未验证|不适用 "逐项证据或缺口"')
      if(a==='通过')verified(s,true)
      if(a==='不适用')ensure(!s.rev,'已有修改，缺证据请写未验证。')
      if(s.pending)ensure(a==='未验证','写入结果仍不确定，只能标记未验证。')
      if(s.mode==='prd'&&a==='通过')ensure(!Object.values(s.decisions||{}).some(d=>d.status==='open'),'关键决策尚未解决。待定稿可记录未验证。')
      if(s.mode!=='prd'&&s.rev&&!s.handoff)
        throw new Error('请先 handoff "当前交接" "复盘或 -"，小改或无法保存时 handoff skip "原因"。')
      s.report={rev:s.rev,status:a,detail:info(params.slice(1))}
      s.active=false;s.dirty=false
      if(s.route?.next&&s.route.mode===domain(s))s.route={mode:s.route.next}
      else if(s.route?.mode===domain(s))s.route={mode:domain(s)}
      return '本次记录为'+a+'。'+s.report.detail+'。已停止跟踪，工作记录保存在 '+loc.file+(s.handoff?'。交接 '+s.handoff.type+'，同步状态另查 memory show。':'')
    }else throw new Error('未知操作。请运行 help。')
    return summary(s)
  })
}

const deny = message=>({hookSpecificOutput:{hookEventName:'PreToolUse',permissionDecision:'deny',permissionDecisionReason:'SLD · '+message}})
const context = (hookEventName,additionalContext)=>({hookSpecificOutput:{hookEventName,additionalContext}})
function object(value){
  if(typeof value==='string'){
    try{value=JSON.parse(value)}catch{return {}}
  }
  return value&&typeof value==='object'&&!Array.isArray(value)?value:{}
}
// Normalize direct and delegated MCP calls, without persisting the tool payload.
export function designCall(name,input){
  let args=object(input)
  if(/^(call_?mcp_?tool|mcp_call|mcp__call_tool|mcp)$/i.test(name)){
    const server=args.ServerName??args.serverName??args.server_name??args.server??''
    const method=args.ToolName??args.toolName??args.tool_name??args.tool??args.name??''
    name='mcp_'+server+'_'+method
    args=object(args.Arguments??args.arguments??args.args??args.input??args.tool_input??args)
  }
  if(typeof name!=='string')return null
  if(/(^|[_.:/-])(generate_?image|image_generation|image_?gen|create_?image)$/i.test(name)&&!/figma/i.test(name))name='image_gen'
  if(/^(figjam_)?generate_diagram$/i.test(name))name='figma_generate_diagram'
  if(!/figma|figjam|image_gen|imagegen/i.test(name))return null
  if(args.file_key&&!args.fileKey)args={...args,fileKey:args.file_key}
  return {tool_name:name,tool_input:args}
}
function kindOf(e){
  const name=(e.tool_name||'').toLowerCase()
  const input=e.tool_input||{}
  if(!/figma|figjam|image_gen|imagegen/.test(name))return 'other'
  if(/generate_diagram$/.test(name))return input.fileKey?'write':'new'
  if(/get_screenshot$/.test(name))return 'render'
  if(/get_(metadata|design_context|variable_defs|figjam)$/.test(name))return 'structure'
  if(/create_new_file$/.test(name))return 'new'
  if(/(generate_image|generate_vector_illustration|upload_assets|imagegen|image_gen)/.test(name))return 'assets'
  if(/use_figma$/.test(name)){
    const code=input.code||''
    if(/^\[SLD:read\]/i.test(input.description||'')){
      const likelyWrite=/\b(?:Object\s*\.\s*(?:assign|definePropert\w*)|Reflect\s*\.\s*(?:set|deleteProperty))\s*\(|\.(?:create\w*|set[A-Z]\w*|appendChild|insertChild|resize\w*|rescale|setPluginData|remove\w*|clone|swapComponent|combineAsVariants|detachInstance|import\w*|group|ungroup)\s*\(|\.\w+\s*(?:[+*/-]?=(?!=|>)|\+\+|--)/
      return likelyWrite.test(code)?'ambiguous':'inspect'
    }
    return 'write'
  }
  return /generate_figma_design|send_code_to_figma|create_branch|save_file_version/.test(name)?'write':'other'
}
function authorise(s,e,kind){
  if(kind==='ambiguous')return '只读声明中发现可能修改画布的操作，请拆开查询和修改。'
  if(['other','inspect','render','structure'].includes(kind))return ''
  const input=e.tool_input||{}, code=input.code||''
  try {
    ready(s)
    ensure(s.stage!=='sample'||kind!=='assets','代表稿待确认，先核实修改范围。')
    if(s.mode==='prd'){
      ensure(s.output==='board','需求文档任务不允许画布或生图写入。')
      if(kind==='assets'&&!/figma/i.test(e.tool_name))return ''
      if(kind==='new')ensure(s.file==='new'&&!s.created,'只允许创建一次目标文件。')
      else ensure(!['new','local'].includes(s.file)&&input.fileKey===s.file,'目标文件不符或尚未 bind。')
      if(s.stage==='sample')ensure(/^\[SLD:prd-fix\]/i.test(input.description||''),'代表流程待确认，调整使用 [SLD:prd-fix]。')
      if(/use_figma$/i.test(e.tool_name)){
        const tag=/^\[SLD:prd(-batch|-fix)?\]/i.exec(input.description||'')
        ensure(tag,'需求板写入请使用 [SLD:prd] 标记。')
        if(tag[1]?.toLowerCase()==='-batch')ensure(s.stage==='batch','先核验代表流程并 expand。')
      }
      return ''
    }
    if(kind==='new')ensure(s.file==='new'&&!s.created,'只允许为尚未绑定的新文件任务创建一次文件。')
    else if(kind!=='assets'||/figma/i.test(e.tool_name)){
      ensure(s.file!=='local'&&s.file!=='new'&&input.fileKey===s.file,'目标文件不符或尚未 bind。')
    }
    if(kind==='assets'||/createImage|createNodeFromSvg/.test(code))ensure(s.modules.includes('assets'),'先用 add assets 检查复用与素材规范。')
    const scopes=[]
    if(/createComponent|combineAsVariants/.test(code))scopes.push('component')
    if(/createVariable|setValueForMode|addMode|renameMode|removeMode/.test(code))scopes.push('variable')
    if(/create(?:Paint|Text|Effect|Grid)?Style/.test(code))scopes.push('style')
    if(/editComponentProperty|deleteComponentProperty|addComponentProperty/.test(code))scopes.push('master')
    const component=scopes.length>0
    if(component)ensure(s.modules.includes('component'),'先用 add component 核对组件和变量规范。')
    if(kind==='write'&&/use_figma$/i.test(e.tool_name)){
      const tag=/^\[SLD:(draft|batch|component|fix)\]/i.exec(input.description||'')?.[1]?.toLowerCase()
      ensure(tag,'请在 description 开头声明 [SLD:read]、[SLD:draft]、[SLD:fix]、[SLD:component] 或 [SLD:batch]。')
      if(tag==='batch')ensure(s.stage==='batch','尚未验收代表稿并解锁批量延展。')
      if(s.stage==='sample')ensure(tag==='fix','代表稿已送审。确认后 expand，需调稿时使用 [SLD:fix]，随后重新验收。')
      if(component||tag==='component'){
        ensure(s.modules.includes('component')&&s.engineering,'组件、变量、样式和母件操作需独立 engineer 授权。')
        ensure(tag==='component'&&scopes.every(scope=>s.engineering.scopes.includes(scope)),'超出 engineer 授权范围或缺少 component 标记。')
      }
    }
    return ''
  }catch(err){return err.message}
}
function successful(r){
  if(r==null||r===false||r===''||r.isError||r.error||r.success===false||r.structuredContent?.isError)return false
  if(Array.isArray(r.content)&&!r.content.length&&!r.structuredContent)return false
  const t=(typeof r==='string'?r:r.content?.find?.(x=>x.type==='text')?.text)||''
  return !/^\s*(error\b|tool call failed|failed\b|错误|失败)/i.test(t)
}

// Store one prompt marker per thread, never its text. A different turn cannot inherit it.
function promptGuard(e,env,explicit,latestPrompt){
  const dir=path.join(home(env),'turns')
  const file=path.join(dir,hash(e.session_id)+'.txt')
  // Some clients only identify the session. In that case the next prompt
  // replaces the old marker, even when the user didn't mention SLD.
  const turn=e.turn_id||(latestPrompt?'latest':null)
  if(!turn)return false
  if(e.hook_event_name==='UserPromptSubmit'){
    if(explicit){
      fs.mkdirSync(dir,{recursive:true})
      fs.writeFileSync(file,hash(turn),{mode:0o600})
    }else if(latestPrompt&&fs.existsSync(file))fs.rmSync(file,{force:true})
    return false
  }
  if(e.hook_event_name!=='PreToolUse'||!fs.existsSync(file))return false
  const marker=utf(file)
  return marker===hash(turn)||(latestPrompt&&marker===hash('latest'))
}

export function hook(e,env=process.env,options={}){
  const {hook_event_name:event,session_id:sid,cwd,turn_id:turn,tool_use_id:call}=e
  if(!sid||!cwd)return {}
  const loc=pathsFor(cwd,sid,env)
  const explicit=selected(e.prompt||'')
  const blind=/盲评|blind[ -]?review/i.test(e.prompt||'')
  const current=fs.existsSync(loc.file)?JSON.parse(utf(loc.file)):{}
  const followup=!explicit&&event==='UserPromptSubmit'&&current.id&&!current.active&&!current.cancelled&&
    /^(?:继续|再改|刚才|上面|这个配色|这版|调整一下|continue\b)/i.test((e.prompt||'').trim())&&
    classify(e.prompt,current.route?.mode).inherited
  const guarded=promptGuard(e,env,explicit||followup,options.latestPrompt)
  if(event==='UserPromptSubmit'&&blind)return {}
  const session=/^[A-Za-z0-9_-]{1,128}$/.test(sid)?'本轮 SLD 命令在任务原目录执行，均附加 --session='+sid+'。':''
  if(event==='UserPromptSubmit'&&explicit&&/\bsld\s*(?:resume\b|receive\b|接棒)/i.test(e.prompt||'')){
    return context(event,'先用 resume 查看本目录活动任务和已配置的异地摘要，按 runtime.md 核实旧会话与写入结果。接管前不选新库。'+session)
  }
  if(event==='UserPromptSubmit'&&(explicit||current.active||followup)){
    return transaction(loc,s=>{
      const last=s.active?domain(s):s.route?.mode
      // A client may emit a second event when it opens the skill. Keep the original request.
      if(!options.viaSkill||!s.route){
        const choice=classify(e.prompt||'',last)
        if(choice.mode!=='ask'||!s.active)s.route=choice
        else if(!s.route)s.route={mode:domain(s)}
      }
      if(switching(s))return context(event,'SLD 模式切换。先结束 '+domain(s)+' 任务，再按 '+s.route.mode+' 重新核实来源和读取。禁止沿用旧任务的规则或写入。'+session)
      if(s.active)return context(event,summary(s)+'\n仅适用于当前任务。切换产品先结束旧任务。'+session)
      return context(event,'请用 sld 技能。'+hint(s.route)+session)
    })
  }
  if(!current.active){
    const direct=event==='PreToolUse'&&explicit
    if((guarded||direct||current.moved&&event==='PreToolUse')&&!['inspect','structure','render','other'].includes(kindOf(e))){
      return deny('本轮已选择 SLD。请先执行 route 核对模式、start、必读章节和 plan。只读查询请标 [SLD:read]。'+session)
    }
    return {}
  }
  const kind=kindOf(e)
  return transaction(loc,s=>{
    if(!s.active)return event==='PreToolUse'&&s.moved?deny('已接管，禁止旧会话写入。'):{}
    if(event==='SessionStart'){
      if(switching(s))return context(event,'SLD 正在切换模式。先结束旧任务，再核实新来源。'+session)
      return context(event,summary(s)+'\n仅适用于当前 SLD 任务。若已切换产品先结束旧任务。'+session)
    }
    if(event==='Stop'){
      if(s.waiting||!s.dirty||!s.rev||e.stop_hook_active||s.stoppedAt===s.rev)return {}
      s.stoppedAt=s.rev
      if(s.mode==='prd')return {decision:'block',reason:'SLD 需求任务尚未验收。按 PRD 库要求 add review，核对实际产物后 finish，证据不足请标未验证。'}
      return {decision:'block',reason:'SLD 记录到第 '+s.rev+' 版写入尚未验收。先检查实际结果，用 add review 及最新结构、截图完成 sample 或 finish。工具受限时如实列未验证项，等待确认或已取消时可以停下。'}
    }
    if(kind==='other')return {}
    if(event==='PreToolUse'){
      const reason=authorise(s,e,kind)
      if(reason)return deny(reason)
      if(['inspect','structure','render'].includes(kind)){
        if(call&&e.tool_input?.fileKey===s.file&&s.rev&&!s.pending){
          s.reads??={}
          s.reads[hash(call)]=s.rev
        }
        return {}
      }
      if(s.pending)return deny('已有写入正在进行。请先核对结果。')
      mark(s,e.tool_name,turn)
      s.reads={}
      if(/figma/i.test(e.tool_name)&&s.file!=='local')s.requireReads=true
      s.pending=call||'unknown'
      return context(event,'SLD '+s.stage+' · '+s.plan.join(' / ').slice(0,600)+'。本次写入使旧证据失效。')
    }
    if(event!=='PostToolUse')return {}
    const ok=successful(e.tool_response)
    if(s.pending&&s.pending===call){
      if(ok){
        s.pending=null
        if(kind==='new')s.created=true
      }
      return context(event,ok?'SLD v'+s.rev+' 已记录。改完请重新核对结构和截图。':'SLD 写入结果不明。先只读核实目标，再 reconcile，避免重复创建。')
    }
    // Only record tool references. A returned structure or thumbnail is no proof of visual quality.
    const input=e.tool_input||{}
    if(!s.pending&&ok&&s.rev&&input.fileKey===s.file&&call&&s.reads?.[hash(call)]===s.rev&&['inspect','structure','render'].includes(kind)){
      delete s.reads[hash(call)]
      s.observed??={}
      const type=kind==='inspect'?'structure':kind
      s.observed[type]={rev:s.rev,tool:e.tool_name,call,node:input.nodeId||null}
      return context(event,'SLD 取得 '+type+' 工具结果。检查实际内容后用 evidence '+type+' 登记范围与结论。')
    }
    return {}
  })
}

if(process.argv[1]&&fs.realpathSync(process.argv[1])===fileURLToPath(import.meta.url)){
  try{ console.log(cli(process.argv.slice(2))) }
  catch(e){console.error('SLD · '+e.message);process.exitCode=1}
}
