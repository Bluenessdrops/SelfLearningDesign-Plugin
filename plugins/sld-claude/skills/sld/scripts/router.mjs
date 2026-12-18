// Keep only the decision in session state. Never send a prompt to Git or a classifier.
const command=/(?:^|[\s[(])(?:[/@$](?:sld:)?sld|selflearningdesign|sld)(?=$|[\s\]，。:：,.])|(?:使用|调用|用)\s*sld(?=$|[\s，。:：]|[\u4e00-\u9fff])|<skill_content\b[^>]*\bname=["']sld["']/im
export const selected=prompt=>command.test(prompt)
export const domain=s=>s.mode==='prd'?'prd':'design'

export function classify(prompt,previous){
  const match=command.exec(prompt)
  const tail=match?prompt.slice(match.index+match[0].length):prompt
  const forced=match&&/^\s+(prd|design)(?=\s|$|[，。:：,.])/i.exec(tail)
  if(forced)return {mode:forced[1].toLowerCase(),forced:true}
  const area=match&&/^\s+(?:memory|material|transfer|handoff|learn)(?:\s+(prd|design)\b)?(?=\s|$)/i.exec(tail)
  if(area)return {mode:area[1]?.toLowerCase()||(previous==='prd'?'prd':'design')}
  if(match&&/^\s+review\s*$/i.test(tail)&&previous!=='prd')return {mode:'design'}
  if(match&&/^\s+(?:grill[ -]?me|需求深度问询)(?:\s|$)/i.test(tail))return {mode:'prd'}
  // Remove excluded deliverables from the classification signals.
  const text=prompt.replace(/(?:不要|不用|无需|别再?|不必|不做|do not|don't|without)\s*(?:再|重新)?(?:制作|整理|设计|画|做|生成|改|出|create|make|draw|write)?\s*(?:一版|新的|the |a )?(?:正式|高保真)?\s*(?:需求板|需求文档|原型图?|需求|设计稿|ui|prd|prototype|wireframe)/gi,'')
  const prd=/需求(?:板|图|文档|说明|原型|设计|评审|逻辑|分析|细化|补全)|图文连线|原型|线框|埋点|业务逻辑|需求|prd\b|prototype|wireframe|requirements?\b/i
  const design=/正式\s*(?:UI|界面|设计)|高保真(?:设计|界面|稿|UI)|UI\s*(?:设计|稿|界面)|设计稿|视觉稿|产品视觉|(?:做|出|转成)(?:一版)?设计(?:$|[，。！？\s])|生图|素材|定调|美感|图标|海报|(?:^|[^a-z])ui\b|visual design|mockup|image generation/i
  const hasP=prd.test(text),hasD=design.test(text)
  if(hasP&&hasD){
    const clauses=text.split(/(?:然后|随后|接着|之后再|再(?:去)?|and then|\bthen\b)/i)
    if(clauses.length>1&&prd.test(clauses[0])!==design.test(clauses[0])){
      const first=prd.test(clauses[0])?'prd':'design'
      const rest=clauses.slice(1).join(' ')
      if((first==='prd'?design:prd).test(rest))return {mode:first,next:first==='prd'?'design':'prd'}
    }
    // Direction matters. The supplied artifact can belong to the opposite workflow.
    const target=text.split(/\b(?:based on|using|from)\b/i)
    if(target.length>1&&prd.test(target[0])!==design.test(target[0]))return {mode:prd.test(target[0])?'prd':'design'}
    const result=text.split(/反推|反写|写|转成|转为|生成|输出|交付|制作|做成?|画成?|改成|整理成?|补全|补充|完善|出一版|直接出|给出|优化|评审|检查|→|\b(?:into|to|create|produce|generate|write|review)\b/i).pop()
    if(result!==text&&prd.test(result)!==design.test(result))return {mode:prd.test(result)?'prd':'design'}
    if(/(?:基于|根据|参考|按照?|从|把).*(?:原型|需求|PRD).*?(?:出|做|转成|绘制|设计).*?(?:UI|设计)/i.test(text))return {mode:'design'}
    if(/(?:需求板|原型图?|线框).{0,10}(?:配色|排版|标注|连线)/i.test(text))return {mode:'prd'}
    return {mode:'ask'}
  }
  if(hasP)return {mode:'prd'}
  if(hasD)return {mode:'design'}
  if(/(?:继续|刚才|上面|上次|这[个版里]|再改|配色|排版|对齐|间距|continue|same|spacing|colou?rs?)/i.test(text)&&['prd','design'].includes(previous))
    return {mode:previous,inherited:true}
  if(/设计(?:一下|一版|一个|设置|新|登录|规范|延展)|优化.*视觉|视觉效果|延续.*风格|连接检查|check the connection|review this screen/i.test(text))return {mode:'design'}
  return {mode:'ask'}
}

export function hint(route){
  if(!route||route.mode==='ask')return '按最终交付物判断。明确后运行 route prd 或 route design，仍不清楚时问用户要需求原型还是正式 UI。判断前不连接资料库。'
  const prd=route.mode==='prd'
  return (route.forced?'指定':route.inherited?'沿用':'建议')+' '+route.mode+' 模式。'+
    (route.next?'分两阶段，当前阶段结束后再运行 route '+route.next+'。':'')+
    '仅执行 source '+route.mode+' 并读取该库 '+(prd?'SKILL.md':'AGENTS.md')+'。制作前按 '+(prd?'prd.md':'workflow.md')+' 用完整 --pin 启动。'
}
