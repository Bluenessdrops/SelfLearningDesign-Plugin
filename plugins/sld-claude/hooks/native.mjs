// A stateless translator. The same script runs from each installed client's package.
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {client,clientEnv,designCall,hook} from '../skills/sld/scripts/sld.mjs'

const events={
  claude:{SessionStart:'SessionStart',UserPromptSubmit:'UserPromptSubmit',
    PreToolUse:'PreToolUse',PostToolUse:'PostToolUse',PostToolUseFailure:'PostToolUse',Stop:'Stop'},
  cursor:{sessionStart:'SessionStart',beforeSubmitPrompt:'UserPromptSubmit',
    preToolUse:'PreToolUse',postToolUse:'PostToolUse',postToolUseFailure:'PostToolUse',stop:'Stop'},
  gemini:{SessionStart:'SessionStart',BeforeAgent:'UserPromptSubmit',
    BeforeTool:'PreToolUse',AfterTool:'PostToolUse',AfterAgent:'Stop'}
}
const hash=x=>createHash('sha256').update(String(x)).digest('hex').slice(0,32)
function parse(value){
  if(typeof value!=='string')return value
  try{return JSON.parse(value)}catch{return value}
}
function tool(e){
  const mcp=e.mcp_context
  const method=mcp?.tool_name||mcp?.toolName||e.tool_name
  const server=mcp?.server_name||mcp?.serverName
  return designCall(server?'mcp__'+server+'__'+method:method,e.tool_input)
}
function response(e){
  if(/failure$/i.test(e.hook_event_name)||e.error)return {isError:true}
  const value=parse(e.tool_response??e.tool_output)
  if(value?.error||value?.isError||value?.success===false)return {isError:true}
  if(value&&typeof value==='object'&&!Object.keys(value).length)return undefined
  if(client==='gemini'&&value&&typeof value==='object'){
    const result=value.llmContent??value.returnDisplay
    return Array.isArray(result)?{content:result}:result
  }
  return value
}
function denied(reason){
  if(client==='cursor')return {permission:'deny',agent_message:reason,user_message:reason}
  if(client==='gemini')return {decision:'deny',reason}
  return {hookSpecificOutput:{hookEventName:'PreToolUse',permissionDecision:'deny',permissionDecisionReason:reason}}
}
function output(event,kind,result,session){
  const detail=result.hookSpecificOutput||{}
  if(detail.permissionDecision==='deny')return denied(detail.permissionDecisionReason)
  if(result.decision==='block'){
    if(client==='cursor')return {followup_message:result.reason}
    if(client==='gemini')return {decision:'deny',reason:result.reason}
    return result
  }
  const msg=detail.additionalContext
  if(client==='cursor'){
    if(kind==='UserPromptSubmit')return {continue:true}
    if(kind==='SessionStart'&&session)return {additional_context:msg||'仅使用 SLD 时，所有命令附加 --session='+session}
    // Cursor's permission hook validates output even when a tool is unrelated.
    if(kind==='PreToolUse')return {permission:'allow'}
    return kind==='PostToolUse'&&msg?{additional_context:msg}:{}
  }
  // Leave permissions to the host. A pre-check cannot grant approval.
  if(!msg||client==='gemini'&&kind==='PreToolUse')return {}
  return {hookSpecificOutput:{hookEventName:event,additionalContext:msg}}
}

export function dispatch(e,env=process.env){
  const event=e.hook_event_name
  const kind=events[client]?.[event]
  const id=client==='cursor'?e.conversation_id||e.session_id:e.session_id
  const cwd=(client==='cursor'&&e.workspace_roots?.[0])||e.cwd
  const pre=kind==='PreToolUse'
  if(!kind)return {}
  const item=pre||kind==='PostToolUse'?tool(e):null
  const selection=kind==='PostToolUse'&&/^(skill|activate_skill)$/i.test(e.tool_name)&&
    /^(sld:)?sld$/i.test(e.tool_input?.skill||e.tool_input?.name)
  const receipt=kind==='PostToolUse'&&(selection||item)?response(e):null
  if(!id||!cwd||!path.isAbsolute(cwd)){
    if(item&&pre)return denied('SLD 无法确定会话或工作区。请在已打开的项目中重试。')
    return output(event,kind,{},'')
  }
  const session=client+'-'+hash(id)
  const turn_id=client==='cursor'?e.generation_id:e.prompt_id||e.turn_id
  const fields={session_id:session,cwd,turn_id}
  const run=(hook_event_name,extra={})=>hook({...fields,hook_event_name,...extra},clientEnv(env),
    {deferSource:true,latestPrompt:true,viaSkill:selection})
  let result={}
  if(selection&&receipt&&!receipt.isError){
    result=run('UserPromptSubmit',{prompt:'/sld'})
  }else if(pre||kind==='PostToolUse'){
    if(item){
      // Gemini does not report a tool call ID. Its before/after pair carries
      // the original arguments. Correlate only their digest, never the payload.
      const tool_use_id=e.tool_use_id||e.tool_call_id||hash(JSON.stringify(item))
      result=run(kind,{...item,tool_use_id,tool_response:receipt})
    }
  }else if(kind==='Stop'){
    if(e.status&&e.status!=='completed')return {}
    result=run(kind,{stop_hook_active:e.stop_hook_active||e.loop_count>0})
  }else{
    const selected=client==='cursor'&&e.attachments?.some(a=>/(^|[\\/])skills[\\/]sld[\\/]SKILL\.md$/i.test(a.file_path))
    result=run(kind,{prompt:(selected?'/sld ':'')+(e.prompt||'')})
  }
  return output(event,kind,result,session)
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  let input
  try{
    input=JSON.parse(fs.readFileSync(0,'utf8').replace(/^\uFEFF/,''))
    console.log(JSON.stringify(dispatch(input)))
  }catch{
    const reason='SLD 无法核对设计任务。请检查工作区、权限及 SLD_HOME。'
    if(!input){console.error(reason);process.exitCode=2}
    else if(events[client]?.[input.hook_event_name]==='PreToolUse')console.log(JSON.stringify(denied(reason)))
    else console.log(JSON.stringify({systemMessage:reason}))
  }
}
