'use strict'
// One ruleset for the server, equipment previews and inventory hit testing.
const FishingRules=(()=>{
 const names='雾隐湖 青石溪 落日湾'.split(' '), levels=['普通','中级','高级'], times=['早上','中午','黄昏','夜晚']
 const sites=[
  ['浅水栈桥',0,0,0],['湖心小岛',0,1,200],['龙隐深潭',0,2,800],
  ['清溪浅滩',1,0,0],['激流峡谷',1,1,300],['飞瀑龙渊',1,2,1200],
  ['近海渔港',2,1,500],['远洋深海',2,2,2000]
 ].map(([name,area,tier,fee],id)=>({id,name,area,tier,fee}))
 const colors=['#f2f2eb','#7be09b','#79cfff','#d6a0ff','#ffce59','#ff8278']
 const rods='新手竹竿 轻便碳素竿 精工竞技竿 追风路亚竿 破浪路亚竿 海神路亚竿'.split(' ')
 const bags='新手鱼篓 便携鱼篓 专业鱼箱 大型保鲜箱 深海储存箱 海神储存箱'.split(' ')
 const sizes=[4,5,6,7,8,10], pages=[0,5000,15000,30000,60000,100000]
 const baits='蚯蚓 玉米饵 鲜虾饵 秘制鱼饵 黄金鱼饵 深海精华'.split(' '), costs=[0,3,8,16,30,55]
 const odds=[[74,20,5,1,0,0],[50,32,14,3.5,.5,0],[30,35,25,8,1.9,.1],[15,26,35,19,4.5,.5],[6,16,32,32,12,2],[2,8,20,39,25,6]]
 const weights=[
  [[75,25,0],[65,35,0],[55,45,0]],[[65,35,0],[55,45,0],[45,55,0]],[[55,45,0],[45,55,0],[35,65,0]],
  [[12,56,32],[9,51,40],[6,44,50]],[[9,51,40],[6,46,48],[4,38,58]],[[6,46,48],[4,40,56],[2,32,66]]
 ]
 const fish=[
  ['麦穗鱼',5,15],['鲫鱼',10,35],['草鱼',25,65],['鲤鱼',20,80],['黑鱼',30,85],['鳜鱼',25,65],['锦鲤',20,65],['银龙鱼',45,110],['黄金鲫',15,35],['白金龙鱼',60,130],['赤焰锦鲤',25,65],['黄金龙鲤',90,150],
  ['白条鱼',6,20],['溪哥鱼',8,25],['鲮鱼',15,45],['黄颡鱼',10,40],['虹鳟鱼',25,75],['河鲈',20,55],['红尾鱼',25,60],['巨型鲶鱼',75,160],['黄金鳟鱼',25,65],['银鳞鲟',90,180],['赤鳞龙鱼',30,65],['苍龙巨鲟',130,250],
  ['沙丁鱼',10,25],['凤尾鱼',8,20],['鲭鱼',20,50],['海鲈鱼',30,85],['红鲷鱼',25,75],['鳕鱼',35,110],['幽光鳗鱼',30,65],['旗鱼',100,220],['黄金石斑鱼',35,65],['蓝鳍金枪鱼',100,280],['深海灯笼鱼',15,50],['深海巨鲨',180,350]
 ].map(([name,min,max],id)=>({id,name,min,max,area:Math.floor(id/12),grade:Math.floor(id%12/2),king:id%12===11}))
 const recipes={
  rod:[[500,[[1,15,30,2],[0,8,15]]],[2000,[[3,35,55],[2,40,60]]],[6000,[[4,50,65],[6,40,65]]],[18000,[[19,100,140],[20,45,65]]],[50000,[[11,120,150],[23,180,230],[35,220,300]],true]],
  bag:[[800,[[12,10,20,2],[1,15,30,2]]],[3000,[[14,20,40,2],[26,25,45]]],[8000,[[5,40,60],[16,45,65]]],[25000,[[7,80,105],[32,45,65]]],[60000,[[10,45,65],[22,40,65],[34,30,50]],true]]
 }
 function requirements(p,type) {
  const recipe=recipes[type][p[type]]
  if(!recipe)return null
  const [cost,list,any]=recipe
  const rows=list.map(([id,min,max,n=1])=>{
   const matches=p.items.filter(it=>!it.lock&&it.f===id&&it.cm>=min&&it.cm<=max).sort((a,b)=>a.value-b.value)
   return {id,min,max,n,matches}
  })
  const selected=rows.flatMap(r=>r.matches.slice(0,r.n))
  if(any)selected.sort((a,b)=>a.value-b.value).splice(1)
  return {rows,any,cost,selected,enough:any?!!selected.length:rows.every(r=>r.matches.length>=r.n)}
 }
 function protectedIds(p){
  return new Set(['rod','bag'].flatMap(k=>requirements(p,k)?.selected.map(i=>i.id)||[]))
 }
 const period=t=>Math.floor(t/300000)%4
 const kingTimes=[[0,2],[2,3],[3]]
 const body=cm=>cm<30?0:cm<70?1:2
 const price=(id,cm)=>Math.round((5+cm/2)*[1,1.6,2.6,4.5,8,16][fish[id].grade]+1e-8)
 function shape(i){
  const n=i.cm||0
  const [x,y]=n<15?[1,1]:n<30?[2,1]:n<50?[3,1]:n<70?[3,2]:n<100?[4,2]:n<150?[4,3]:n<200?[5,3]:n<300?[6,3]:[6,4]
  return i.rot?[y,x]:[x,y]
 }
 function space(p,page){return page===0?sizes[p.bag]:Number.isInteger(page)&&page>0&&page<=p.pages?12:0}
 function used(p,page){return p.items.filter(i=>i.page===page).reduce((sum,i)=>{const [w,h]=shape(i);return sum+w*h},0)}
 function fits(p,item,page,x,y){
  const [w,h]=shape(item),s=space(p,page)
  return Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&y>=0&&x+w<=s&&y+h<=s&&p.items.every(i=>{
   if(i.page!==page||item.id===i.id)return true
   const [a,b]=shape(i)
   return i.x+a<=x||i.y+b<=y||x+w<=i.x||y+h<=i.y
  })
 }
 function spot(p,item,page){
  const s=space(p,page)
  for(const rot of [!!item.rot,!item.rot]){
   for(let y=0;y<s;y++)for(let x=0;x<s;x++)if(fits(p,{...item,rot},page,x,y))return {x,y,page,rot}
  }
 }
 function pointer(q,t){
  const pos=Math.max(0,t-q.start)/q.duration
  return 100*(1-Math.abs(1-((pos+q.swing*Math.sin(pos*Math.PI*2))%2)))
 }
 return {names,levels,times,sites,colors,rods,bags,sizes,pages,baits,costs,odds,weights,fish,recipes,requirements,protectedIds,period,kingTimes,body,price,shape,space,used,fits,spot,pointer}
})()
if(typeof module!=='undefined')module.exports=FishingRules
