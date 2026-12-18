'use strict'

const endpoint='https://api.deepseek.com/chat/completions'
const systemPrompt = `
你是「摸鱼游戏厅」环球大富翁的机会与命运事件裁决员。服务器会提供本回合地图、轮数、抽卡玩家的匿名经营状态，以及若干可以真实执行的候选事件。
你必须从候选事件中选择一项最切合当前经营情况的事件。机会可以是经营补贴、地产收益、交通奖励，也可以是投资费用或临时损失。命运可以是税费、物业维修、经营风险，也可以是保险赔付或分红。
每个候选都有已确定的结算金额和规则。选择时考虑已持有的国家地产、房屋和升级数量、机场及水电资产。只选择一次，不修改金额、角色、规则或资产。禁止出现奇幻故事、角色扮演、问答选项、现实人生建议、链接或 HTML。
只返回 JSON 对象，格式为 {"id":"候选事件编号","reason":"一句简短且与该候选业务直接相关的中文原因"}。
reason 不可包含具体金额、数字、玩家身份或新的游戏规则，最多三十个汉字。服务器将展示事件名称、原因和准确的金币变动。
`.trim()
const hasEventAI=()=>!!process.env.DEEPSEEK_API_KEY?.trim()
async function chooseEvent(event,{key=process.env.DEEPSEEK_API_KEY?.trim(),model=process.env.DEEPSEEK_MODEL?.trim()||'deepseek-flash',fetcher=fetch}={}){
 if(!key)throw Error('DeepSeek API Key 未配置')
 const response=await fetcher(endpoint,{
  method:'POST',
  headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
  signal:AbortSignal.timeout(7500),
  body:JSON.stringify({model,thinking:{type:'disabled'},response_format:{type:'json_object'},max_tokens:192,
   messages:[{role:'system',content:systemPrompt},{role:'user',content:JSON.stringify({
    category:event.category,context:event.context,
    candidates:event.options.map(({id,title,amount,rule,description})=>({id,title,amount,rule,description}))
   })}]})
 })
 if(!response.ok)throw Error('DeepSeek HTTP '+response.status)
 const data=await response.json(),answer=JSON.parse(data.choices?.[0]?.message?.content)
 const card=event.options.find(option=>option.id===answer?.id)
 if(!card)throw Error('DeepSeek 选择了无效候选')
 const reason=typeof answer.reason==='string'?answer.reason.trim():''
 const cues=card.amount>0?['补贴','奖励','返还','补偿','赔偿','赔付','分红','收益','返款','获得']:['缴纳','支付','罚款','手续费','维修','费用','罚金','补缴','亏损','损失']
 const valid=/^[\p{Script=Han}，。！？、；：“”‘’（）·\s]{2,30}$/u.test(reason)&&!/[\r\n\t]/.test(reason)&&card.keywords.some(word=>reason.includes(word))&&cues.some(word=>reason.includes(word))
 return {id:card.id,reason:valid?reason:card.description}
}
module.exports={hasEventAI,chooseEvent,systemPrompt}

// 使用容器的真实 API Key 验证实际游戏事件决策与结算，仅操作示例对局。
if(require.main===module){
 async function test(){
  const {maps,player,prepareEvent,resolveEvent}=require('./game')
  const tiles=maps.classic.tiles,p=player(1,'测试玩家',0)
  const g={map:'classic',round:6,seq:1,turn:0,players:[p,player(2,'对手',1)],plots:Array(tiles.length).fill(null),phase:'event',history:[]}
  for(const [name,level] of [['中国',3],['韩国',1],['夏威夷机场',1],['电力公司',1]]){
   const i=tiles.findIndex(tile=>tile.name===name)
   g.plots[i]={owner:1,level,invested:tiles[i].price}
  }
  const type=process.argv[2]==='fate'?'fate':'luck'
  g[type+'Pile']=type==='luck'?[0,1,2]:[0,1,5]
  const event=prepareEvent(g,p,{type,name:type==='luck'?'机会':'命运'})
  g.pendingEvent=event
  console.log('匿名经营状态',event.context)
  console.log('候选事件',event.options.map(({id,title,amount,rule})=>({id,title,amount,rule})))
  const answer=await chooseEvent(event)
  const before=p.money
  resolveEvent(g,answer)
  console.log('DeepSeek 真实选择',g.lastEvent)
  console.log('示例结算前',before,'结算后',p.money,'实际变动',p.money-before)
 }
 test().catch(error=>{console.error('DeepSeek 验证失败',error.message);process.exitCode=1})
}
