import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash, randomBytes, randomUUID} from 'node:crypto'
import {resolveSource,describe,home,configure,plan} from './source.mjs'

const hash = text => createHash('sha256').update(text).digest('hex')
const utf = file => fs.readFileSync(file,'utf8').replace(/\r\n?/g,'\n')
const ensure = (ok,why) => { if(!ok) throw new Error(why) }
const list = dir => fs.existsSync(dir)&&fs.statSync(dir).isDirectory() ? fs.readdirSync(dir).sort() : []
function pathsFor(cwd,id,env){
  const dir=path.join(home(env),'sessions',hash(path.resolve(cwd)).slice(0,24),hash(id).slice(0,24))
  return {dir,file:path.join(dir,'state.json'),lock:path.join(dir,'write.lock')}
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
    const before=JSON.stringify(s)
    const result=run(s)
    if(JSON.stringify(s)!==before){
      const temp=loc.file+'.'+randomUUID()
      fs.writeFileSync(temp,JSON.stringify(s,null,2)+'\n',{mode:0o600})
      fs.renameSync(temp,loc.file)
    }
    return result
  } finally { fs.closeSync(handle); fs.unlinkSync(loc.lock) }
}
function productFiles(root,name){
  const {products,notes:history,records}=plan(root)
  const byName=list(path.join(root,products)).find(n=>n.toLowerCase()===name.toLowerCase())
  const dir=byName ? products+'/'+byName : ''
  const candidates=dir?records.map(n=>dir+'/'+n).filter(p=>fs.existsSync(path.join(root,p))):[]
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
  const {packs}=plan(s.root)
  const out=[]
  for(const entry of sources(s)){
    const [file,keep]=Array.isArray(entry)?entry:[entry]
    const raw=utf(path.join(s.root,file))
    const sections=('\n'+raw).split(/(?=^## )/m)
    sections[0]=sections[0].slice(1)
    ensure(raw.trim()&&(!keep||Math.max(...keep)<sections.length),'缺少文档或所需章节，请核实 '+file)
    const selected=keep?sections.filter((_,i)=>i===0||keep.includes(i)).join(''):raw
    const digest=hash(raw)
    const epoch=packs.review.some(x=>(Array.isArray(x)?x[0]:x)===file)?s.rev:'base'
    const group=hash(JSON.stringify([file,keep,digest,epoch]))
    const parts=splitText(selected)
    parts.forEach((text,i)=>out.push({file,digest,id:group+'-'+i,no:i+1,total:parts.length,text}))
  }
  return out
}
function missing(s){
  return blocks(s).filter(b=>!s.receipts[b.id])
}
function summary(s){
  if(!s.id || !s.active)return 'SLD 当前无进行中的任务。'
  const all=blocks(s),left=all.filter(b=>!s.receipts[b.id])
  const p=productFiles(s.root,s.product)
  const extras=p.notes.map((n,i)=>s.notes.includes(n)?'':(i+1)+' '+path.basename(n)).filter(Boolean)
  return ['SLD '+s.product+' · '+s.mode+' · '+s.stage+' · '+s.file+' · v'+s.rev,
    describe(s.source),
    '已返回并确认 '+(all.length-left.length)+'/'+all.length+' 段。'+(left.length?'下一篇 '+left[0].file+'，运行 read。':''),
    s.notes.length?'已选复盘 '+s.notes.map(n=>path.basename(n)).join(' / '):'',
    s.plan?'依据与检查 '+s.plan.join(' / ').slice(0,900):'待记录依据与检查。',
    s.pending?'写入结果待核实，先只读检查。':'',
    s.sample?'代表稿已核对。'+(s.stage==='sample'?'等待授权时可正常停下。':''):'',
    '本版证据 '+(Object.keys(s.proofs).join('、')||'尚无'),
    !p.candidates.length?'未命中同名产品档案，请查别名、实物与候选记录。':'',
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
function ready(s){
  const left=missing(s)
  ensure(!left.length,'尚缺 '+left.length+' 段，包括 '+left[0]?.file+'。运行 read 补齐。')
  ensure(s.plan,'先用 plan 记录实际依据、约束和验证方法。')
  ensure(!s.pending,'上次写入结果待核对。先查现状，再用 reconcile 登记。')
}
function mark(s,msg,turn){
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
function verified(s){
  ready(s)
  ensure(s.rev>0,'尚未记录制作。未接入钩子时运行 change 登记本次修改。')
  ensure(s.modules.includes('review'),'请在最后一次修改后运行 add review 复核。')
  for(const k of ['structure','render']){
    ensure(s.proofs[k]?.rev===s.rev,'缺少本版 '+k+' 证据。可补证或如实记录未验证。')
    if(s.requireReads)ensure(s.observed?.[k]?.rev===s.rev&&s.proofs[k].call,'缺少本版 '+k+' 工具回执。')
  }
}
function info(args){return args.filter(Boolean).join(' ').trim()}

export function cli(args,env=process.env,cwd=process.cwd(),resolve=resolveSource){
  const pin=args.find(x=>x.startsWith('--pin='))?.slice(6)
  const session=args.find(x=>x.startsWith('--session='))?.slice(10)
  const [cmd,...params]=args.filter(x=>!/^--(pin|session)=/.test(x)),[a,b,c,...more]=params
  const sid=session || env.SLD_SESSION_ID || env.CODEX_THREAD_ID || 'manual'
  const loc=pathsFor(cwd,sid,env)
  if((!cmd||cmd==='help'))return 'SLD · configure OWNER/REPO · source · start concept|extend|asset 产品名 fileKey|new|local [复盘关键词] [--pin=版本] · status · read [尾码] · add · plan · bind · change · reconcile · evidence · sample · expand · finish · cancel。详见 workflow.md。'
  if(cmd==='configure'){
    ensure(params.length===1,'请指定一个 OWNER/REPO。')
    return configure(env,a)
  }
  if(cmd==='source'){
    const current=fs.existsSync(loc.file)?JSON.parse(utf(loc.file)):{}
    if(current.active)return '继续当前任务，沿用启动时版本。\n'+describe({...current.source,mode:'pinned'})
    return describe(resolve(env,pin))
  }
  if(cmd==='status'&&!fs.existsSync(loc.file))return 'SLD 当前无进行中的任务。'
  return transaction(loc,s=>{
    if(cmd==='status') return summary(s)+'\n'+loc.file
    if(cmd==='start'){
      ensure(!s.active,'有未结束的任务。先用 status 恢复，完成后 finish，用户取消时 cancel。')
      ensure(['extend','concept','asset'].includes(a)&&b?.trim()&&c?.trim(),'start concept|extend|asset 产品名 fileKey|new|local [复盘关键词]')
      const source=resolve(env,pin)
      const root=source.root
      const {notes}=productFiles(root,b)
      const matches=notes.filter(file=>related(file,more))
      const modules=a==='asset'?['assets']:[a,'ui']
      if(c!=='local')modules.push('figma')
      for(const k of Object.keys(s))delete s[k]
      Object.assign(s,{id:randomUUID(),active:true,root,source:{...source,mode:'pinned'},product:b,mode:a,file:c,stage:'draft',modules,
        notes:matches,receipts:{},rev:0,proofs:{},dirty:false,pending:null,plan:null})
      return summary(s)+'\n'+read(s)
    }
    ensure(s.active,'没有活动的 SLD 任务。请先按 workflow.md 启动。')
    if(cmd==='cancel'){
      ensure(info(params),'请说明用户取消或切换任务的依据。')
      s.active=false;s.cancelled=info(params)
      return '已停止跟踪。画布未回退，本次未验收。'
    }
    if(cmd==='read')return read(s,a)
    if(cmd==='add'){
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
      ensure(a?.trim()&&b?.trim()&&c?.trim(),'plan "版本与实物来源" "本次范围与约束" "代表状态、极值及验证方法"')
      s.plan=params
    }else if(cmd==='change'){
      ensure(info(params)&&!s.pending,'请说明改动，写入结果不明先用 reconcile。')
      mark(s,info(params),'manual')
    }else if(cmd==='reconcile'){
      ensure(s.pending&&info(params),'仅用于待核实的写入，需提供核对现状的依据。')
      s.pending=null;s.reconciled=info(params)
    }else if(cmd==='evidence'){
      ensure(s.rev&&!s.pending,'请先确认写入后的当前版本。')
      remember(s,a,info(params.slice(1)),'manual')
    }else if(cmd==='sample'){
      verified(s)
      ensure(info(params),'请给出代表态和极值态的结论及证据。')
      s.sample={rev:s.rev,result:info(params)}
      s.stage='sample';s.dirty=false
    }else if(cmd==='expand'){
      verified(s)
      ensure(s.stage==='sample'&&s.sample?.rev===s.rev,'先验收当前版代表稿。')
      ensure(info(params)&&!(s.mode==='concept'&&a==='inherit'),'记录本次用户授权依据。沿用已确认版本时可用 inherit 并注明依据。')
      ensure(a!=='inherit'||(s.mode==='extend'&&b?.trim()),'仅已确认延展可沿用，并需说明来源。')
      s.approval=info(params);s.stage='batch'
    }else if(cmd==='finish'){
      ensure(['通过','不通过','未验证','不适用'].includes(a)&&b?.trim(),'finish 通过|不通过|未验证|不适用 "逐项证据或缺口"')
      if(a==='通过')verified(s)
      if(a==='不适用')ensure(!s.rev,'已有修改，缺证据请写未验证。')
      if(s.pending)ensure(a==='未验证','写入结果仍不确定，只能标记未验证。')
      s.report={rev:s.rev,status:a,detail:info(params.slice(1))}
      s.active=false;s.dirty=false
      return '本次记录为'+a+'。'+s.report.detail+'。已停止跟踪，工作记录保存在 '+loc.file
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
    if(kind==='new')ensure(s.file==='new'&&!s.created,'只允许为尚未绑定的新文件任务创建一次文件。')
    else if(kind!=='assets'||/figma/i.test(e.tool_name)){
      ensure(s.file!=='local'&&s.file!=='new'&&input.fileKey===s.file,'目标文件不符或尚未 bind。')
    }
    if(kind==='assets'||/createImage|createNodeFromSvg/.test(code))ensure(s.modules.includes('assets'),'先用 add assets 检查复用与素材规范。')
    const component=/createComponent|combineAsVariants|createVariable|createStyle|setValueForMode|addComponentProperty|editComponentProperty|setBoundVariable/.test(code)
    if(component)ensure(s.modules.includes('component'),'先用 add component 核对组件和变量规范。')
    if(kind==='write'&&/use_figma$/i.test(e.tool_name)){
      const tag=/^\[SLD:(draft|batch|component|fix)\]/i.exec(input.description||'')?.[1]?.toLowerCase()
      ensure(tag,'请在 description 开头声明 [SLD:read]、[SLD:draft]、[SLD:fix]、[SLD:component] 或 [SLD:batch]。')
      if(tag==='batch')ensure(s.stage==='batch','尚未验收代表稿并解锁批量延展。')
      if(s.stage==='sample')ensure(tag==='fix','代表稿已送审。确认后 expand，需调稿时使用 [SLD:fix]，随后重新验收。')
      if(tag==='component')ensure(s.modules.includes('component'),'组件操作前请先 add component。')
      if((component||tag==='component')&&s.mode==='concept')ensure(s.stage==='batch','定调任务先验收代表稿并确认方向。')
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
  const explicit=/(?:^|\s|\[)(?:[/@$](?:sld:)?sld|selflearningdesign|sld)(?=$|[\s\]\u3000，。:：])|(?:使用|调用|用)\s*sld(?=$|[\s，。:：]|[\u4e00-\u9fff])|<skill_content\b[^>]*\bname=["']sld["']/im.test(e.prompt||'')
  const blind=/盲评|blind[ -]?review/i.test(e.prompt||'')
  const guarded=promptGuard(e,env,explicit,options.latestPrompt)
  if(event==='UserPromptSubmit'&&blind)return {}
  const session=/^[A-Za-z0-9_-]{1,128}$/.test(sid)?'本轮 SLD 命令在任务原目录执行，均附加 --session='+sid+'。':''
  if(!fs.existsSync(loc.file)||!JSON.parse(utf(loc.file)).active){
    const direct=event==='PreToolUse'&&explicit
    if((guarded||direct)&&!['inspect','structure','render','other'].includes(kindOf(e))){
      return deny('本轮已选择 SLD。请先按 workflow.md 执行 start，并完成必读章节和 plan。只读查询请标 [SLD:read]。'+session)
    }
    if(event!=='UserPromptSubmit'||!explicit)return {}
    if(options.viaSkill)return context(event,'已加载 SLD。盲评先独立判断，其他任务按技能说明核对资料。'+session)
    if(options.deferSource)return context(event,'请使用 sld 技能，先执行 source 核对知识库，按返回的完整 --pin 启动任务。'+session)
    let src
    try{src=resolveSource(env)}
    catch(error){return context(event,'SLD · '+error.message+' 连接前只可处理配置问题，停止设计流程。'+session)}
    return context(event,'请用 sld 技能按任务分流。读取以下资料根的 AGENTS.md，制作时 start 传入本轮 --pin 参数。'+session+'\n'+describe(src))
  }
  const kind=kindOf(e)
  return transaction(loc,s=>{
    if(!s.active)return {}
    if(event==='SessionStart'||event==='UserPromptSubmit'){
      if(event==='UserPromptSubmit'&&/严格盲评|独立盲评/.test(e.prompt||''))return {}
      return context(event,summary(s)+'\n仅适用于当前 SLD 设计任务。若已切换产品先结束旧任务。'+session)
    }
    if(event==='Stop'){
      if(!s.dirty||!s.rev||e.stop_hook_active||s.stoppedAt===s.rev)return {}
      s.stoppedAt=s.rev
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

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{ console.log(cli(process.argv.slice(2))) }
  catch(e){console.error('SLD · '+e.message);process.exitCode=1}
}
