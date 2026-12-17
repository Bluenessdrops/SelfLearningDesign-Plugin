import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {hook,designCall} from '../skills/sld/scripts/sld.mjs'

const key=x=>createHash('sha256').update(String(x)).digest('hex').slice(0,32)
function inject(result){
  const message=result.hookSpecificOutput?.additionalContext
  return message?{injectSteps:[{systemMessage:{systemMessage:message}}]}:{}
}

// Native hooks run from the plugin root. Use the event's workspace for task state.
export function antigravity(event,env=process.env){
  const {conversationId,cwd,hookEventName:kind,lastUserInput:prompt=''}=event
  if(!conversationId||!cwd)return {}
  const fields={session_id:'agy-'+key(conversationId),cwd,turn_id:key(prompt),prompt}
  const run=(hook_event_name,other={})=>hook({...fields,hook_event_name,...other},env,{deferSource:true})
  if(kind==='SessionStart')return inject(run('SessionStart'))
  if(kind==='PreInvocation'){
    if(event.invocationNum>0)return {}
    return inject(run('UserPromptSubmit'))
  }
  if(kind==='Stop'){
    if(event.error||event.continuationActive||event.fullyIdle===false)return {}
    const result=run('Stop')
    return result.decision==='block'?{decision:'continue',reason:result.reason}:{}
  }
  if(kind!=='PreToolUse'&&kind!=='PostToolUse')return {}
  const {name,args,id}=event.toolCall||{}
  const call=designCall(name,args)
  if(!call)return {}
  const tool_response=event.error?{isError:true}:event.result
  const outcome=run(kind,{...call,tool_use_id:id,tool_response})
  const response=outcome.hookSpecificOutput
  if(response?.permissionDecision==='deny')return {decision:'deny',reason:response.permissionDecisionReason}
  return {}
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  let input
  try{
    input=JSON.parse(fs.readFileSync(0,'utf8').replace(/^\uFEFF/,''))
    console.log(JSON.stringify(antigravity(input)))
  }catch{
    const deny={decision:'deny',reason:'SLD 无法确认任务状态。请核对工作目录与读取权限。'}
    console.log(JSON.stringify(input?.hookEventName==='PreToolUse'?deny:{}))
  }
}
