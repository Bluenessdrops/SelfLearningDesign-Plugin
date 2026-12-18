// Optional Codex Windows watcher. No prompt, tool arguments, errors or network traffic.
import fs from 'node:fs'
import path from 'node:path'
import {spawn,spawnSync} from 'node:child_process'
import {randomUUID,createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {home} from '../skills/sld/scripts/source.mjs'
import {pathsFor} from '../skills/sld/scripts/sld.mjs'

const script=fileURLToPath(import.meta.url)
const root=env=>path.join(home(env),'monitor')
const setting=env=>path.join(root(env),'enabled.json')
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'))
function write(f,state){
  const tmp=f+'.'+randomUUID()
  fs.writeFileSync(tmp,JSON.stringify(state),{flag:'wx',mode:0o600})
  fs.renameSync(tmp,f)
}
export function update(old,event,now){
  const turn=event.turn_id||''
  const state=old?.turn===turn?{...old}:{turn}
  const name=event.hook_event_name
  if(name==='PreModelRequest')return {...state,pending:now}
  if(name==='PostModelRequest'&&event.status==='failed'){
    return {turn,since:state.since??now,failures:(state.failures||0)+1}
  }
  return {turn}
}
export function alertLevel(state,now,delay=180000){
  if(state.failures>=2&&now-state.since>=delay)
    return now-state.since>=Math.max(600000,delay*2)?'persistent':'retry'
  if(state.pending!=null&&now-state.pending>=Math.max(600000,delay*2))return 'slow'
  return ''
}
export function observe(e,env=process.env,now=Date.now()){
  if(!e.session_id||!e.cwd||!fs.existsSync(setting(env)))return
  const {file}=pathsFor(e.cwd,e.session_id,env)
  const name=createHash('sha256').update(file).digest('hex')
  const status=path.join(root(env),name+'.json')
  const old=fs.existsSync(status)?read(status):null
  const task=fs.existsSync(file)?read(file):null
  if(!task?.active||task.waiting||task.stage==='sample'||e.agent_type==='subagent'){
    if(old)fs.unlinkSync(status)
    return
  }
  const cfg=read(setting(env))
  const previous=old?.id===task.id&&old.token===cfg.token?old:null
  const event=update(previous,e,now)
  if(event.pending==null&&!event.failures){
    if(old)fs.unlinkSync(status)
    return
  }
  write(status,{...event,id:task.id,file,token:cfg.token})
}
function notify(level){
  const msg=({test:'Notification test.',retry:'Repeated model failures. Check the connection.',
    persistent:'Failures persist. Inspect the task before resuming.',slow:'Long model request. Check progress. It may still be running.'})[level]
  if(!msg)throw new Error('Unknown event')
  const cmd="$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Windows.Forms; Add-Type -AssemblyName System.Drawing; "+
    '$n=New-Object System.Windows.Forms.NotifyIcon; try { $n.Icon=[System.Drawing.SystemIcons]::Warning; $n.Visible=$true; '+
    "[System.Media.SystemSounds]::Exclamation.Play(); $n.ShowBalloonTip(8000,'SLD · Codex','"+msg+"',[System.Windows.Forms.ToolTipIcon]::Warning); Start-Sleep -Seconds 9 } finally { $n.Dispose() }"
  const r=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-WindowStyle','Hidden','-EncodedCommand',Buffer.from(cmd,'utf16le').toString('base64')],{windowsHide:true,timeout:18000})
  if(r.status!==0)throw new Error('Windows 通知失败，请检查桌面会话及系统权限。')
}
export function scan(env,token,sent,now=Date.now(),emit=notify){
  if(!fs.existsSync(setting(env)))return false
  const cfg=read(setting(env))
  if(cfg.token!==token)return false
  const folder=root(env)
  for(const f of fs.readdirSync(folder)){
    if(!/^[a-f0-9]{64}\.json$/.test(f))continue
    try{
      const item=read(path.join(folder,f))
      if(item.token!==token||!path.resolve(item.file).startsWith(path.join(home(env),'sessions')+path.sep))continue
      const task=read(item.file)
      if(!task.active||task.id!==item.id||task.waiting||task.stage==='sample')continue
      const level=alertLevel(item,now,cfg.delay)
      const key=[item.id,item.turn,item.since??item.pending,level].join(':')
      if(!level||sent.has(key))continue
      sent.add(key)
      if(sent.size>500)sent.delete(sent.values().next().value)
      try{emit(level);write(path.join(folder,'last.json'),{at:now,level})}
      catch{write(path.join(folder,'last.json'),{at:now,level,error:true})}
    }catch{/* A concurrent state transition is retried on the next scan. */}
  }
  return true
}
function main([action,arg],env){
  const cfg=setting(env)
  if(action==='status'||!action){
    if(!fs.existsSync(cfg))return '监控关闭'
    const beat=path.join(root(env),'heartbeat.json')
    const last=path.join(root(env),'last.json')
    const heartbeat=fs.existsSync(beat)&&read(beat)
    const live=heartbeat&&heartbeat.token===read(cfg).token&&Date.now()-heartbeat.at<60000
    return (live?'监控运行中':'未发现近期心跳，运行 on 重启')+(fs.existsSync(last)?' · 最近通知 '+JSON.stringify(read(last)):'')
  }
  if(action==='off'){
    fs.rmSync(cfg,{force:true})
    return '已关闭，监控进程会在下一次轮询退出。'
  }
  if(process.platform!=='win32')throw new Error('系统通知仅适配 Windows。')
  if(action==='test'){notify('test');return '已调用 Windows 通知，请核对实际显示和声音。'}
  if(action==='watch'){
    const sent=new Set()
    function tick(){
      if(!scan(env,arg,sent))return
      write(path.join(root(env),'heartbeat.json'),{token:arg,at:Date.now()})
      setTimeout(tick,10000)
    }
    tick()
    return
  }
  if(action!=='on')throw new Error('on [秒数] | test | status | off')
  const seconds=Number(arg??180)
  if(!Number.isInteger(seconds)||seconds<30||seconds>3600)throw new Error('提醒间隔须为 30–3600 秒。')
  fs.mkdirSync(root(env),{recursive:true,mode:0o700})
  const token=randomUUID()
  write(cfg,{token,delay:seconds*1000})
  const child=spawn(process.execPath,[script,'watch',token],{detached:true,windowsHide:true,stdio:'ignore',env})
  child.unref()
  return '已请求启动监控。请稍后用 status 核实心跳，重启系统后需重新开启。'
}
if(process.argv[1]&&path.resolve(process.argv[1])===script){
  try{const result=main(process.argv.slice(2),process.env);if(result)console.log(result)}
  catch(err){console.error(err.message);process.exitCode=1}
}
