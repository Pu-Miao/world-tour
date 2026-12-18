'use strict'

const FarmCharacter=(()=>{
 const options={
  face:{label:'肤色',values:[['暖瓷','#f8c69c'],['蜜杏','#dc9c6f'],['棕栗','#ae7152']]},
  hair:{label:'发型',values:[['短发','#593834'],['高束发','#a45333'],['卷发','#3d334c']]},
  outfit:{label:'衣服',values:[['靛蓝','#4883ac'],['苔绿','#649052'],['赤陶','#b66554'],['丁香','#9078a9']]},
  hat:{label:'配饰',values:[['小麦草帽','#e6ad5d'],['旅行帽','#69988a'],['无帽',null]]}
 }
 const defaultLook={face:0,hair:0,outfit:0,hat:0}
 const vectors={south:[0,1],north:[0,-1],east:[1,0],west:[-1,0]}
 const validLook=look=>!!look&&Object.entries(options).every(([id,option])=>
  Number.isInteger(look[id])&&look[id]>=0&&look[id]<option.values.length)
 const shade=(hex,ratio)=>{
  const n=parseInt(hex.slice(1),16)
  const channel=shift=>Math.min(255,Math.round(((n>>shift)&255)*ratio))
  return 'rgb('+[channel(16),channel(8),channel(0)].join(',')+')'
 }
 function draw(ctx,x,y,{look=defaultLook,facing='south',step=0,swing=null,scale=1}={}){
  const back=facing==='north',side=facing==='east'||facing==='west'
  const skin=options.face.values[look.face][1],hair=options.hair.values[look.hair][1]
  const cloth=options.outfit.values[look.outfit][1],hat=options.hat.values[look.hat][1]
  const ink='#342d36',denim='#333e57',boot='#52413c',lightBoot='#8f6550'
  const clothShadow=shade(cloth,.63),clothLight=shade(cloth,1.26)
  const skinShadow=shade(skin,.74),skinLight=shade(skin,1.15)
  const bob=Math.abs(step)===1?1:0
  const raising=swing&&swing.progress<.48,lean=swing&&!raising?1:0
  const r=(a,b,w,h,color)=>{
   ctx.fillStyle=color
   ctx.fillRect(a,b,w,h)
  }
  ctx.save()
  ctx.translate(Math.round(x),Math.round(y))
  ctx.scale(facing==='west'?-scale:scale,scale)
  r(-9,-2,18,3,'#242b32aa');r(-6,1,12,1,'#242b3266')
  const stride=step*2
  for(const [leg,delta] of [[-5,-stride],[1,stride]]){
   const offset=side?delta:0,up=side?0:delta
   r(leg+offset,-9+up,5,8,ink);r(leg+offset+1,-9+up,3,5,denim)
   r(leg+offset,-4+up,side?6:5,4,boot);r(leg+offset+1,-4+up,3,1,lightBoot)
  }
  ctx.translate(side?lean:0,-bob)
  // Jacket, straps and a field satchel that follows the facing direction.
  r(-7,-18,14,11,ink);r(-6,-18,12,9,clothShadow)
  r(-5,-17,10,7,cloth);r(-5,-17,10,2,clothLight)
  r(-6,-10,12,3,denim)
  if(back){
   r(-5,-17,10,10,ink);r(-4,-16,8,8,'#99704d')
   r(-4,-15,8,4,'#bf9059');r(-3,-12,6,4,'#a97950')
   r(-1,-12,2,2,'#f1cb82')
  }else{
   r(-4,-16,2,7,'#d6ac68');r(2,-16,2,7,'#d6ac68')
   r(-3,-12,6,3,denim);r(-2,-11,4,1,'#657594')
   r(-4,-13,1,1,'#ffda8a');r(3,-13,1,1,'#ffda8a')
   if(side){r(-6,-12,5,5,'#754c39');r(-5,-12,4,3,'#bd875b')}
  }
  // Hair silhouette, face and independently drawn back and profile.
  const head=side?1:0
  r(-6+head,-29,12,13,ink);r(-7+head,-26,14,8,ink)
  r(-5+head,-29,10,4,hair);r(-6+head,-26,12,8,hair)
  r(-4+head,-28,6,1,shade(hair,1.38))
  if(look.hair===1){
   r(-7,-29,5,5,hair);r(-8,-26,4,7,hair);r(-7,-28,3,2,shade(hair,1.3));r(-8,-22,3,2,'#ddad73')
  }else if(look.hair===2){
   r(-6,-30,4,3,hair);r(1,-30,4,3,hair);r(-8,-24,4,5,hair);r(4,-25,4,5,hair)
   r(-5,-28,2,2,shade(hair,1.35));r(2,-28,2,2,shade(hair,1.35))
  }
  if(!back){
   r(-5+head,-24,10,6,skinShadow);r(-4+head,-24,9,5,skin);r(-3+head,-24,6,2,skinLight)
   if(side){
    r(5+head,-22,2,2,skin);r(3+head,-23,1,2,ink);r(-4+head,-22,2,2,skinShadow)
   }else{
    r(-3,-23,1,2,ink);r(3,-23,1,2,ink);r(-4,-21,2,1,skinShadow);r(3,-21,2,1,skinShadow)
   }
   r(-2+head,-18,4,2,skinShadow)
  }else{
   r(-5,-20,10,2,shade(hair,.76));r(-2,-18,4,2,skinShadow)
  }
  if(hat){
   const straw=look.hat===0
   r(-6,-31,12,7,ink);r(-5,-31,10,6,hat)
   r(-4,-32,8,3,shade(hat,1.2));r(-5,-27,10,2,straw?'#9d563d':'#3c5d59')
   const brim=side?(straw?16:13):(straw?18:14)
   const left=side?-6:-brim/2
   r(left,-26,brim,3,shade(hat,.67));r(left+1,-26,brim-2,1,shade(hat,1.21))
   if(straw){r(-3,-30,2,1,shade(hat,1.33));r(3,-29,1,1,shade(hat,1.28))}
  }
  const arm=raising?-22:swing?-13:-16+(side?step:0)
  const handX=side?8:6
  r(-8,-16,3,6,clothShadow);r(-8,-12,3,3,skinShadow)
  if(swing){
   const p=swing.progress
   drawTool(ctx,handX,arm+5,swing.tool,(p<.45?-1.28+p*1.3:.87+(p-.45)*.35)*(back?-1:1))
  }
  r(handX-2,arm,4,5,clothShadow);r(handX-1,arm,2,3,clothLight)
  r(handX-1,arm+4,3,3,skin);r(handX+1,arm+5,1,2,skinShadow)
  ctx.restore()
 }
 function drawTool(ctx,x,y,tool,angle){
  ctx.save()
  ctx.translate(x,y);ctx.rotate(angle)
  const r=(a,b,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(a,b,w,h)}
  if(tool==='water'){
   r(1,-1,8,6,'#3a6678');r(2,0,6,4,'#78baca');r(2,0,5,1,'#c7e4da')
   r(8,1,4,2,'#78baca');r(11,0,2,2,'#abd4d7')
  }else if(tool==='plant'||tool==='harvest'){
   r(1,-2,8,7,'#674a3e');r(2,-1,6,5,'#ca945b');r(3,-1,4,1,'#ffe1a1')
   r(4,-3,2,2,tool==='plant'?'#9abf68':'#e8a06d')
  }else{
   r(0,0,13,2,'#ae774b');r(3,0,9,1,'#e5b77d')
   r(9,-3,5,strokes[tool]||5,'#6d8491');r(10,-3,5,2,'#d0ddd6')
   if(tool==='pick')r(14,-2,2,5,'#a0babd')
  }
  ctx.restore()
 }
 const strokes={axe:7,pick:4,hoe:4,clear:3}
 return {options,defaultLook,validLook,draw,vectors}
})()

if(typeof module!=='undefined')module.exports=FarmCharacter
