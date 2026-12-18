'use strict'

// A level-two can waters a strip. The final upgrade adds both adjacent rows.
function wateringArea(tile,level,columns,rows){
 const x=tile%columns,y=Math.floor(tile/columns)
 const width=level>=1?1:0,height=level>=2?1:0
 const result=[]
 for(let row=Math.max(0,y-height);row<=Math.min(rows-1,y+height);row++){
  for(let col=Math.max(0,x-width);col<=Math.min(columns-1,x+width);col++){
   result.push(row*columns+col)
  }
 }
 return result
}
if(typeof module!=='undefined')module.exports=wateringArea
