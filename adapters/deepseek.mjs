// A local DeepSeek Harness bundle. Keep the actual tool arguments for file and evidence checks.
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {randomUUID,createHash} from 'node:crypto'
import {hook,designCall} from '../plugins/sld/skills/sld/scripts/sld.mjs'

export const name='selflearning-design'
export const inject=['skills','agents','workingDirectory']
const dir=fileURLToPath(new URL('../plugins/sld/skills/sld/',import.meta.url))
const file=path.join(dir,'SKILL.md')
const raw=fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n')
const text=msg=>Array.isArray(msg.content)?msg.content.filter(x=>x.type==='text').map(x=>x.text).join('\n'):''
const notice=value=>Object.freeze({
  id:randomUUID(),role:'user',source:{kind:'sld-hook'},content:[{type:'text',text:value}]
})
const key=value=>'dsh-'+createHash('sha256').update(String(value)).digest('hex').slice(0,32)

export function apply(ctx){
  ctx.skills.register({
    name:'sld',description:raw.match(/^description: (.+)$/m)[1],
    source:'runtime',path:file,resourceBase:{kind:'directory',path:dir},
    content:raw.replace(/^---\n[\s\S]*?\n---\n/,'')
  })
  // Do not run Git synchronously inside the Harness host. The skill checks its source in the shell.
  const turns=new WeakMap()
  async function dispatch(agent,event,fields={},signal){
    const id=agent?.session?.header?.id
    if(!id)return {}
    const session_id=key(id)
    let turn=turns.get(agent)
    if(!turn&&event==='SessionStart')turn='resume'
    const cwd=await ctx.workingDirectory.ensure(agent,signal)
    return hook({session_id,cwd,hook_event_name:event,turn_id:turn,...fields},process.env,{viaSkill:fields.viaSkill})
  }
  function contextOf(result){
    const detail=result.hookSpecificOutput?.additionalContext
    return detail?notice(detail):null
  }
  ctx.on('agent/created',async ({agent,signal})=>{
    const context=contextOf(await dispatch(agent,'SessionStart',{},signal))
    if(context)agent.inject(context)
  })
  ctx.on('agent/pre-step',async ({agent,messages,turn,signal},next)=>{
    const incoming=messages.filter(m=>m.source?.kind!=='sld-hook')
    if(!incoming.length)return next()
    const downstream=await next()
    if(downstream.kind!=='enter')return downstream
    turns.set(agent,String(turn??randomUUID()))
    const prompt=incoming.map(text).join('\n')
    const event=await dispatch(agent,'UserPromptSubmit',{prompt},signal)
    const context=contextOf(event)
    return context?{...downstream,messages:[...downstream.messages,context]}:downstream
  })
  function tool(exec){
    if(!exec.agent)return null
    const item=designCall(exec.name,exec.arguments)
    return item?{...item,tool_use_id:exec.callId}:null
  }
  ctx.on('tools/pre-execute',async (exec,next)=>{
    const data=tool(exec)
    if(!data)return next()
    const downstream=await next()
    if(downstream.kind==='deny'||downstream.kind==='cancel')return downstream
    let reason
    try{
      const res=await dispatch(exec.agent,'PreToolUse',data,exec.signal)
      reason=res.hookSpecificOutput?.permissionDecisionReason
    }catch{reason='SLD 无法检查设计任务状态。请核对当前工作目录与权限。'}
    return reason?{kind:'deny',reason,info:{name:'SldCheck',code:'SLD_DENIED'}}:downstream
  })
  ctx.on('tools/post-execute',async (exec,result,next)=>{
    const data=tool(exec)
    const downstream=await next()
    if(exec.agent&&exec.name==='skill'&&exec.arguments?.name==='sld'&&!result?.isError&&downstream.kind==='accept'){
      if(!turns.has(exec.agent))turns.set(exec.agent,randomUUID())
      const entry=await dispatch(exec.agent,'UserPromptSubmit',{prompt:'/sld',viaSkill:true},exec.signal)
      const extra=contextOf(entry)
      return extra?{...downstream,additionalContexts:[...(downstream.additionalContexts||[]),extra]}:downstream
    }
    if(!data)return downstream
    const response=downstream.kind==='block'?{isError:true}:result
    const context=contextOf(await dispatch(exec.agent,'PostToolUse',{...data,tool_response:response},exec.signal))
    return context?{...downstream,additionalContexts:[...(downstream.additionalContexts||[]),context]}:downstream
  })
  ctx.on('agent/turn-stopping',async ({agent,signal})=>{
    const res=await dispatch(agent,'Stop',{},signal)
    if(res.decision==='block')agent.steer(notice(res.reason))
  })
}
