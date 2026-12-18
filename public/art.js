const svg=(s,box='0 0 64 54')=>'<svg viewBox="'+box+'" aria-hidden="true">'+s+'</svg>'
const palette=['#f47659','#2798ee','#ae70e2','#14ba90','#ffac26','#ed669a','#2961a8','#298a93']
const die=n=>svg('<rect x="5" y="1" rx="12" width="54" height="52" fill="#d93c28"/><rect x="5" y="0" rx="12" width="54" height="48" fill="#ff6747"/>'+[[32,24],[18,11],[46,37],[46,11],[18,37],[18,24],[46,24]].map(([x,y],i)=>[[],[0],[1,2],[0,1,2],[1,2,3,4],[0,1,2,3,4],[1,2,3,4,5,6]][n].includes(i)?'<circle cx="'+x+'" cy="'+y+'" r="5" fill="#fff"/>':'').join(''))
const avatar=i=>svg('<circle cx="32" cy="32" r="32" fill="'+['#ffe3a4','#bbeaff','#ffd0e3','#c2f2cd','#ffefa5','#ffcae1','#c9ccff','#baefeb'][i]+'"/><g transform="translate(0 4)">'+[
'<path d="M8 31L11 5 29 18H36L53 5 56 31" fill="#f39131"/><path d="M14 21l1-10 9 9M40 20l9-9 1 10" fill="#ffccc0"/>',
'<circle cx="16" cy="15" r="11" fill="#456599"/><circle cx="48" cy="15" r="11" fill="#456599"/>',
'<path d="M15 26Q5-4 18-3T28 28M36 28Q34-4 46-3T49 27" fill="#fff8ea"/>',
'<circle cx="17" cy="18" r="11" fill="#227a68"/><circle cx="47" cy="18" r="11" fill="#227a68"/>',
'<circle cx="32" cy="29" r="29" fill="#c97c18"/><circle cx="13" cy="14" r="9" fill="#ffd65a"/><circle cx="51" cy="14" r="9" fill="#ffd65a"/>',
'<path d="M14 22Q-2 0 27 11L26 26M50 22Q66 0 37 11L38 26" fill="#dc5189"/>',
'<path d="M9 34L5 4 29 16 37 16 59 4 54 35" fill="#6754a6"/><path d="M12 13l2 10 8-6m30-4-2 10-8-6" fill="#dfc2fc"/>',
'<ellipse cx="9" cy="22" rx="8" ry="16" fill="#26777f"/><ellipse cx="55" cy="22" rx="8" ry="16" fill="#26777f"/><path d="M29 16Q13-9 32 7Q51-9 35 16" fill="#44b06f"/>'][i]+'<rect x="8" y="15" width="48" height="39" rx="19" fill="'+['#ffab41','#739bd0','#fff8ea','#47bd85','#ffce47','#ef94b6','#b69af3','#68c9c8'][i]+'"/><ellipse cx="32" cy="42" rx="15" ry="11" fill="#fff6da"/><path d="M21 30v3m22-3v3M30 37h4l-2 2z" stroke="#303344" stroke-width="4" stroke-linecap="round"/><path d="M26 42q3 4 6 0 3 4 6 0" stroke="#493733" stroke-width="1.8" fill="none"/><path d="M14 38h4m28 0h4" stroke="#ff8d85" stroke-width="4" stroke-linecap="round"/></g>','0 0 64 64')
function tax(color){
 return '<path fill="'+color+'" d="M11 2H53V52L46 48 39 52 32 48 25 52 18 48 11 52Z"/><text x="32" y="37" text-anchor="middle" fill="white" font-size="32" font-family="Arial" font-weight="bold">%</text>'
}
function art(t,i){
let k=t.type
let pic={
go:'<path fill="#fff" d="M12 50V5h5v45"/><path d="M17 6Q27 0 38 6T57 6V32Q47 38 37 32T17 32" fill="white"/><path d="M17 7l10-3v10l-10 2zm10 7 10 1v9l-10-1zm10-9 10 3v10l-10-3zm10 13 10-2v9l-10 2zm-30 6 10-1v9H17zm20 0 10 3v8l-10-3z" fill="#275573"/>',
luck:'<circle cx="32" cy="27" r="24" fill="#8c5ed8"/><circle cx="32" cy="24" r="22" fill="#b078ff"/><text x="32" y="38" text-anchor="middle" font-size="38" font-family="Arial" font-weight="900" fill="white">?</text>',
market:'<path d="M9 39l13-13 9 7L53 12m-14 0h14v14" fill="none" stroke="#ffd884" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>',
fate:'<rect transform="rotate(-15 28 27)" x="10" y="6" width="31" height="43" rx="5" fill="#408bdf"/><g transform="rotate(13 36 28)"><rect x="21" y="6" width="32" height="42" rx="5" stroke="white" stroke-width="3" fill="#ff8257"/><path fill="#fff4a1" d="M37 13l4 9 9 2-7 7 2 9-8-5-9 5 2-10-6-6 9-2Z"/></g>',
airport:'<g transform="rotate(40 32 27)"><path d="M29 4Q32-3 35 4L37 19 60 32V38L37 31 36 44 44 49V53L32 51 20 53V49L28 44 27 31 4 38V32L27 19Z" fill="#2267a9"/></g>',
utility:t.name==='电力公司'?'<circle cx="32" cy="27" r="25" fill="#ffc13c"/><path fill="#ff6719" d="M34 4 15 31H29L25 50 50 21H35L40 4Z"/>':'<path fill="#188ce2" d="M32 0Q-9 49 32 53Q72 49 32 0"/><path stroke="white" stroke-width="5" stroke-linecap="round" fill="none" d="M21 32q-3 8 6 12"/>',
parking:'<rect x="7" y="2" width="50" height="50" rx="10" fill="#087cc3"/><text x="32" y="43" fill="white" text-anchor="middle" font-size="43" font-family="Arial" font-weight="bold">P</text>',
jail:'<rect x="5" y="5" width="54" height="45" rx="5" fill="#415673"/><path stroke="#c8d8e6" stroke-width="6" d="M15 5v45M26 5v45M38 5v45M49 5v45"/><rect x="23" y="22" width="18" height="14" rx="3" fill="#ffc341"/>',
arrest:'<g stroke="#353b52" stroke-width="6" fill="none"><circle cx="16" cy="35" r="12"/><circle cx="48" cy="17" r="12"/><path d="M27 31l10-9"/></g>',
income:tax('#199b79'),property:tax('#d1623b')
}[k]
if(t.iso)return '<img class="flag" src="/flags/'+t.iso+'.svg" alt="">'
if(k==='land')return flag(t.name)
return svg(pic)
}
const house=svg('<path fill="currentColor" d="M2 26 32 0l30 26h-8v27H10V26Z"/><path fill="white" d="M26 54V35h12v19"/>')
function flag(name){
 const red='#e92632',gold='#ffdc32',blue='#16438e',green='#009c62',w='white',black='#182134'
 const rect=(c,x=0,y=0,width=60,h=40)=>'<rect fill="'+c+'" x="'+x+'" y="'+y+'" width="'+width+'" height="'+h+'"/>'
 const circ=(x,y,r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>'
 const star=(x,y,r,c=gold)=>'<path transform="translate('+x+' '+y+') scale('+r/10+')" fill="'+c+'" d="M0-10 2-3 10-3 4 1 6 8 0 4-6 8-4 1-10-3-2-3Z"/>'
 const bands=(colors,v=false)=>colors.map((c,j)=>v?rect(c,j*60/colors.length,0,60/colors.length+.1):rect(c,0,j*40/colors.length,60,40/colors.length+.1)).join('')
 const union=rect(blue)+'<path stroke="white" stroke-width="9" d="M0 0 60 40M60 0 0 40"/><path stroke="'+red+'" stroke-width="4" d="M0 0 60 40M60 0 0 40"/>'+rect(w,0,13,60,14)+rect(w,23,0,14,40)+rect(red,0,16,60,8)+rect(red,26,0,8,40)
 let flag={
 英国:union,
 澳大利亚:rect(blue)+'<g transform="scale(.5)">'+union+'</g>'+star(15,30,6,w)+[[45,6],[37,17],[53,14],[45,33],[49,23]].map(([x,y])=>star(x,y,3,w)).join(''),
 埃及:bands([red,w,black])+rect('#c39b34',26,15,8,10),
 南非:bands([red,blue])+'<path stroke="white" stroke-width="17" fill="none" d="M0 0 30 20 0 40M30 20H60"/><path stroke="#008555" stroke-width="11" fill="none" d="M0 0 30 20 0 40M30 20H60"/><path fill="#ffc728" d="M0 5 22 20 0 35Z"/><path d="M0 9 16 20 0 31Z"/>',
 西班牙:bands([red,gold,gold,red])+rect(red,15,16,7,10)+circ(18,15,3,'#c14022'),
 俄罗斯:bands([w,blue,red]),
 瑞士:rect(red)+rect(w,26,6,8,28)+rect(w,16,16,28,8),
 中国:rect('#ed2126')+star(10,10,6)+[[20,4],[24,8],[24,14],[20,18]].map(([x,y])=>star(x,y,2)).join(''),
 日本:rect(w)+circ(30,20,12,'#c81037'),
 韩国:rect(w)+circ(30,20,10,red)+'<path d="M20 20a5 5 0 0 0 10 0 5 5 0 0 1 10 0 10 10 0 0 1-20 0" fill="'+blue+'"/>'+[[-1,-1],[-1,1],[1,1],[1,-1]].map(([x,y])=>'<path transform="translate('+(30+16*x)+' '+(20+11*y)+') rotate('+(-x*y*54)+')" stroke="#222" stroke-width="1.6" d="M-6-3H6M-6 0H6M-6 3H6"/>').join(''),
 泰国:bands([red,w,blue,blue,w,red]),
 越南:rect(red)+star(30,20,12),
 新加坡:bands([red,w])+circ(12,10,8,w)+circ(15,10,7,red)+[[17,5],[13,9],[21,9],[15,14],[19,14]].map(([x,y])=>star(x,y,1.9,w)).join(''),
 加纳:bands([red,gold,green])+star(30,20,7,black),
 尼日利亚:bands([green,w,green],true),
 喀麦隆:bands([green,red,gold],true)+star(30,20,7),
 巴西:rect(green)+'<path fill="'+gold+'" d="M4 20 30 3 56 20 30 37Z"/>'+circ(30,20,10,blue)+'<path fill="none" stroke="white" stroke-width="2" d="M20 17q12-1 19 8"/>',
 阿根廷:bands(['#70baf4',w,'#70baf4'])+circ(30,20,5,'#ffb51e'),
 秘鲁:bands([red,w,red],true),
 古巴:bands([blue,w,blue,w,blue])+'<path fill="'+red+'" d="M0 0 32 20 0 40Z"/>'+star(11,20,6,w),
 美国:bands(Array.from({length:13},(_,j)=>j%2?w:'#ca243e'))+rect(blue,0,0,27,22)+Array.from({length:50},(_,i)=>circ(2+i%10*2.5,3+4*Math.floor(i/10),.8,w)).join(''),
 加拿大:bands([red,w,w,red],true)+'<path fill="'+red+'" d="M30 4l3 8 4-2-2 10 7-5-1 5 3 1-9 7 2 2-6-1v7h-2v-7l-6 1 2-2-9-7 3-1-1-5 7 5-2-10 4 2Z"/>',
 意大利:bands([green,w,red],true),
 法国:bands([blue,w,red],true),
 德国:bands([black,red,gold])
 }[name]
 return '<svg class="flag" viewBox="0 0 60 40">'+flag+'</svg>'
}

// Opposite faces sum to seven. Orientations match the landing rotations in startThrow.
function cubeArt(index){
 const normals=['rotateX(0deg)','rotateX(90deg)','rotateY(90deg)','rotateY(-90deg)','rotateX(-90deg)','rotateY(180deg)']
 const dots=[[5],[1,9],[1,5,9],[1,3,7,9],[1,3,5,7,9],[1,3,4,6,7,9]]
 const faces=normals.map((rotation,i)=>'<i class="cubeFace" data-face="'+(i+1)+'" style="transform:'+rotation+' translateZ(calc(var(--edge) / 2))">'+dots[i].map(n=>'<em style="grid-area:'+Math.ceil(n/3)+'/'+((n-1)%3+1)+'"></em>').join('')+'</i>').join('')
 const core=normals.map(rotation=>'<i class="cubeCore" style="transform:'+rotation+' translateZ(calc(var(--edge) * .455))"></i>').join('')
 return '<div class="dieSpace"><div class="dieBounce"><div class="cube" data-die="'+index+'">'+faces+core+'</div></div></div>'
}
