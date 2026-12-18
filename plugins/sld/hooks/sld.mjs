import fs from 'node:fs'
import {observe} from './monitor.mjs'
import {hook} from '../skills/sld/scripts/sld.mjs'
let e
try{
  e=JSON.parse(fs.readFileSync(0,'utf8').replace(/^\uFEFF/,''))
  const diagnostic=['PreModelRequest','PostModelRequest','Interrupt'].includes(e.hook_event_name)
  if(diagnostic||e.hook_event_name==='Stop'){
    try{observe(e)}catch{/* Monitoring must never block the task. */}
  }
  console.log(JSON.stringify(diagnostic?{}:hook(e)))
}catch(error){
  const msg='SLD 无法读取当前任务，请核实状态。'+error.message
  const out=e?.hook_event_name==='PreToolUse'?
    {hookSpecificOutput:{hookEventName:'PreToolUse',permissionDecision:'deny',permissionDecisionReason:msg}}:
    {systemMessage:msg}
  console.log(JSON.stringify(out))
}
