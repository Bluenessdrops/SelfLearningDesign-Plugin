import {readFileSync} from 'node:fs'
import {classify} from './router.mjs'

try{
  const {prompt,previous}=JSON.parse(readFileSync(0,'utf8'))
  if(typeof prompt!=='string'||!prompt.trim()||prompt.length>8000||
    (previous!==undefined&&!['prd','design'].includes(previous)))throw new Error()
  console.log(JSON.stringify(classify(prompt,previous)))
}catch{
  console.error('请从标准输入提供 JSON，包含 prompt 和可选的 previous (prd/design)。')
  process.exitCode=1
}
