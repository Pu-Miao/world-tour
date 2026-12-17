'use strict'

const endpoint = 'https://api.deepseek.com/chat/completions'
const systemPrompt = `
你是「摸鱼游戏厅」里的大富翁事件卡文案编辑。根据服务器提供的原事件、类别和金额方向，生成三条简短的原创简体中文事件文案。
机会卡优先使用城市见闻、工作、旅行或交易题材。命运卡优先使用生活中的意外和巧合。保留原事件的核心含义，三条写法要有区别。
奖励要有获得金币的合理缘由，扣款要有需要支付的合理缘由。文案不可出现具体金额、数字、玩家昵称、地名、链接或 HTML。
不要写任何新规则、额外奖励、移动、入狱、资产交易或对其他玩家的指令。不要解释你的输出。
只返回 json 对象，格式示例：{"lines":["合作商提前结清货款","市集的摊位分红到账","一笔旧订单终于结算"]}
每条文案最多二十六个字符。
`.trim()

function createEventWriter({key, model='deepseek-flash', fetcher=fetch, now=Date.now}={}){
 const variants=new Map()
 let inFlight=false, retryAfter=0
 async function load(cacheKey,category,title,amount){
  inFlight=true
  try{
   const response=await fetcher(endpoint,{
    method:'POST',
    headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
    signal:AbortSignal.timeout(8000),
    body:JSON.stringify({
     model,thinking:{type:'disabled'},response_format:{type:'json_object'},max_tokens:256,
     messages:[
      {role:'system',content:systemPrompt},
      {role:'user',content:JSON.stringify({category,event:title,direction:amount>0?'奖励':'扣款'})}
     ]
    })
   })
   if(!response.ok)throw Error('DeepSeek HTTP '+response.status)
   const data=await response.json()
   const {lines}=JSON.parse(data.choices?.[0]?.message?.content)
   const clean=Array.isArray(lines)
    ? [...new Set(lines.filter(s=>typeof s==='string').map(s=>s.trim()).filter(s=>
     /^[\p{Script=Han}，。！？、；：“”‘’（）·\s]{2,26}$/u.test(s)&&!/https?|[\r\n\t]/i.test(s)))]
    : []
   if(!clean.length)throw Error('DeepSeek returned no valid card copy')
   variants.set(cacheKey,{lines:clean,index:0})
  }catch{
   retryAfter=now()+60000
   console.warn('[DeepSeek] 事件文案暂不可用，继续使用内置牌库')
  }finally{
   inFlight=false
  }
 }
 return function eventTitle(category,title,amount){
  const cacheKey=JSON.stringify([category,title,amount])
  const cached=variants.get(cacheKey)
  if(cached){
   const line=cached.lines[cached.index]
   cached.index=(cached.index+1)%cached.lines.length
   return line
  }
  if(key&&!inFlight&&now()>=retryAfter)void load(cacheKey,category,title,amount)
  return title
 }
}

const eventTitle=createEventWriter({
 key:process.env.DEEPSEEK_API_KEY?.trim(),
 model:process.env.DEEPSEEK_MODEL?.trim()||undefined
})
module.exports={eventTitle,createEventWriter,systemPrompt}
